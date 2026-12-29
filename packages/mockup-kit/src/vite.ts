import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import { MockupBridge, MockupBridgeError, STATE_DIR, type MockupPage } from './bridge';
import { HTTP_PREFIX, MOCKUP_EVENTS, TOKEN_HEADER, VIRTUAL_ID, type MockupChanged, type MockupMethod, type MockupResult } from './protocol';

export interface CocoarMockupOptions {
  /**
   * The name of the theme. The exported file is `coar-theme--<name>.css`, for the class of
   * the same name. Lower-case letters, digits and single hyphens. Default: `mockup`.
   */
  name?: string;
  /** Where `theme.json` and the CSS file are kept, relative to the Vite root. Default: the root. */
  dir?: string;
}

const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/** Whether a client of Vite's socket connected from this computer. Unknown counts as not. */
function isLocal(client: unknown): boolean {
  const socket = (client as { socket?: { _socket?: { remoteAddress?: string } } }).socket?._socket;
  return LOOPBACK.has(socket?.remoteAddress ?? '');
}
const MAX_BODY = 1024 * 1024;
/** How long a changed file is left alone before it is read. */
const SETTLE_MS = 50;

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new MockupBridgeError(413, 'The request is larger than 1 MB.'));
        request.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

function reply(response: ServerResponse, status: number, body: unknown) {
  response.statusCode = status;
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('cache-control', 'no-store');
  response.end(JSON.stringify(body));
}

/**
 * The server side of a Cocoar mockup. It gives the page its saved theme, writes the theme
 * back (`theme.json` and `coar-theme--<name>.css`) whenever somebody changes it in the Theme
 * Editor, and lets a tool on this computer drive the page: `POST /__cocoar-mockup/call` with
 * the token of `.cocoar-mockup/bridge.json`.
 */
export function cocoarMockup(options: CocoarMockupOptions = {}): Plugin {
  const name = options.name ?? 'mockup';
  let bridge: MockupBridge | undefined;
  let dir = '';

  return {
    name: 'cocoar:mockup',
    config() {
      // The shell imports the virtual module below: it must reach the plugin, not the optimizer.
      return { optimizeDeps: { exclude: ['@cocoar/vue-mockup-kit'] } };
    },
    configResolved(config) {
      dir = path.resolve(config.root, options.dir ?? '.');
      const host = config.server.host;
      if (host === true || (typeof host === 'string' && !LOOPBACK_HOSTS.has(host))) {
        config.logger.warn(
          '[cocoar-mockup] The dev server is open to the network (server.host). Anybody who reaches it can change the theme files of this mockup; tools still have to call from this computer.',
        );
      }
    },
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },
    load(id) {
      if (id !== RESOLVED_ID) return null;
      // A static build has no server: it shows the theme it was built with.
      const files = bridge ?? new MockupBridge({ dir, name }, { pages: () => [] });
      const saved = files.readTheme();
      return [
        `export const name = ${JSON.stringify(name)};`,
        `export const theme = ${JSON.stringify(saved.theme)};`,
        `export const problem = ${JSON.stringify(saved.problem)};`,
        `export const checkpoints = ${JSON.stringify(files.readCheckpoints())};`,
        // The socket of this module: the shell is a dependency and has none of its own.
        'export const hot = import.meta.hot;',
        'if (import.meta.hot) import.meta.hot.accept(() => {});',
      ].join('\n');
    },
    configureServer(server) {
      // The clients that said they are a page of the mockup, in the order they opened.
      const pages = new Set<MockupPage>();
      bridge = new MockupBridge({ dir, name }, {
        pages: () => {
          const open = server.ws.clients as ReadonlySet<unknown>;
          for (const page of pages) if (!open.has(page)) pages.delete(page);
          return [...pages];
        },
      });
      const current = bridge;
      // What a page reports is written to disk: only pages of this computer are heard.
      const heard = <T>(listener: (data: T, page: MockupPage) => void) => (data: T, client: MockupPage) => {
        if (isLocal(client)) listener(data, client);
      };

      // A page that is loaded again must get the theme of now, not the one of the first load.
      const forget = () => {
        const served = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (served) server.moduleGraph.invalidateModule(served);
      };
      server.ws.on(MOCKUP_EVENTS.hello, heard<unknown>((_data, page) => {
        pages.delete(page);
        pages.add(page);
      }));
      server.ws.on(MOCKUP_EVENTS.changed, heard<MockupChanged>((data, page) => {
        if (current.changed(data, page)) forget();
      }));
      server.ws.on(MOCKUP_EVENTS.checkpoints, heard<unknown>((data, page) => {
        if (current.checkpointsChanged(data, page)) forget();
        // Not saved: the page is told why, so it can say so.
        else current.greet(page);
      }));
      server.ws.on(MOCKUP_EVENTS.result, heard<MockupResult>((data, page) => current.result(data, page)));

      server.watcher.add([current.themePath, current.checkpointsPath]);
      // An editor empties a file before it fills it. The watcher reports the first and drops
      // the second when it follows at once, so the file is read when it had time to settle.
      const settling = new Map<string, ReturnType<typeof setTimeout>>();
      const onFile = (file: string) => {
        const changed = path.resolve(file);
        if (changed !== current.themePath && changed !== current.checkpointsPath) return;
        forget();
        clearTimeout(settling.get(changed));
        settling.set(changed, setTimeout(() => {
          settling.delete(changed);
          if (changed === current.themePath) current.themeFileChanged();
          else current.checkpointsFileChanged();
          forget();
        }, SETTLE_MS));
      };
      server.watcher.on('change', onFile);
      server.watcher.on('add', onFile);
      server.watcher.on('unlink', (file) => {
        const removed = path.resolve(file);
        if (removed === current.checkpointsPath) current.checkpointsFileChanged();
        if (removed === current.themePath || removed === current.checkpointsPath) forget();
      });

      server.httpServer?.once('listening', () => {
        const address = server.httpServer?.address();
        if (!address || typeof address !== 'object') return;
        // The address the server listens on, not a name: `localhost` can mean another address
        // family to the tool than to the server. A server open to every address is reached on
        // the loopback of its family.
        const local = address.address === '::' ? '::1' : address.address === '0.0.0.0' ? '127.0.0.1' : address.address;
        const host = local.includes(':') ? `[${local}]` : local;
        current.announce(`${server.config.server.https ? 'https' : 'http'}://${host}:${address.port}`);
      });
      server.httpServer?.once('close', () => {
        for (const timer of settling.values()) clearTimeout(timer);
        current.close();
      });

      server.middlewares.use(HTTP_PREFIX, (request, response) => {
        void handle(current, request, response);
      });
    },
  };

  async function handle(current: MockupBridge, request: IncomingMessage, response: ServerResponse) {
    try {
      // Only a tool on this computer that read the token from the folder of the mockup.
      if (!LOOPBACK.has(request.socket.remoteAddress ?? '')) throw new MockupBridgeError(403, 'Only from this computer.');
      const token = request.headers[TOKEN_HEADER];
      if (!current.authorized(Array.isArray(token) ? token[0] : token)) {
        throw new MockupBridgeError(401, `Send the token of ${STATE_DIR}/bridge.json in the ${TOKEN_HEADER} header.`);
      }
      const route = (request.url ?? '').split('?')[0];
      if (request.method === 'GET' && route === '/info') {
        return reply(response, 200, { name, ...current.readTheme() });
      }
      if (request.method === 'POST' && route === '/call') {
        let body: { method?: MockupMethod; args?: unknown[] };
        try {
          body = JSON.parse(await readBody(request));
        } catch (error) {
          if (error instanceof MockupBridgeError) throw error;
          throw new MockupBridgeError(400, 'The body must be JSON: { "method": "...", "args": [...] }.');
        }
        const value = await current.call(body?.method as MockupMethod, body?.args ?? []);
        return reply(response, 200, { ok: true, value: value ?? null });
      }
      throw new MockupBridgeError(404, 'GET /info or POST /call.');
    } catch (error) {
      const known = error instanceof MockupBridgeError;
      reply(response, known ? error.status : 500, {
        ok: false,
        error: { message: known ? error.message : 'The mockup bridge failed.', issues: known ? error.issues : undefined },
      });
    }
  }
}

export type { MockupBridgeOptions } from './bridge';
export type {
  MockupCall, MockupChanged, MockupCheckpoint, MockupCheckpointsFile, MockupDevice, MockupError, MockupMethod, MockupPresentation, MockupResult, MockupSaved,
  MockupTheme, MockupThemeFile,
} from './protocol';
export { HTTP_PREFIX, MOCKUP_METHODS, TOKEN_HEADER } from './protocol';
