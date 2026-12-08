import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  MOCKUP_EVENTS, MOCKUP_METHODS, type MockupCall, type MockupChanged, type MockupError, type MockupMethod,
  type MockupCheckpoint, type MockupCheckpointsFile, type MockupResult, type MockupSaved, type MockupThemeFile,
} from './protocol';

export interface MockupBridgeOptions {
  /** The folder of the mockup: where `theme.json` and the CSS file are kept. */
  dir: string;
  /** The name of the theme: its class is `coar-theme--<name>`, its file `coar-theme--<name>.css`. */
  name: string;
  /** How long a call waits for the page, in milliseconds. */
  timeout?: number;
}

/** An open page of the mockup. */
export interface MockupPage {
  send(event: string, data: unknown): void;
}

export interface MockupBridgeTransport {
  /** The open pages of the mockup, the one that opened last at the end. */
  pages(): MockupPage[];
}

/** A failed call, with the HTTP status that says why. */
export class MockupBridgeError extends Error {
  constructor(readonly status: number, message: string, readonly issues?: MockupError['issues']) {
    super(message);
    this.name = 'MockupBridgeError';
  }
}

export const THEME_FILE = 'theme.json';
export const CHECKPOINTS_FILE = 'checkpoints.json';
export const STATE_DIR = '.cocoar-mockup';
export const BRIDGE_FILE = 'bridge.json';
/** A theme is a few kilobytes and its CSS a few hundred: more than this is not one. */
const MAX_THEME = 256 * 1024;
const MAX_CSS = 4 * 1024 * 1024;
/** Every checkpoint holds a theme; a list of hundreds of them is still below this. */
const MAX_CHECKPOINTS = 8 * 1024 * 1024;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const AUTHORS = ['user', 'agent', 'auto'];
/** A list as the Theme Editor takes it: what it would drop must not count as saved. */
function isCheckpoints(list: unknown): list is MockupCheckpoint[] {
  return Array.isArray(list) && list.every((entry) => isObject(entry)
    && typeof entry.id === 'string' && entry.id !== ''
    && typeof entry.name === 'string' && entry.name.trim() !== '' && entry.name.length <= 80
    && typeof entry.createdAt === 'string' && !Number.isNaN(Date.parse(entry.createdAt))
    && AUTHORS.includes(entry.by as string) && isObject(entry.theme))
    && new Set(list.map((entry: MockupCheckpoint) => entry.id)).size === list.length;
}

/**
 * The server side of a mockup: keeps the theme of the page in files, and passes the calls
 * of a tool on to the page. It runs nothing itself; a call is the name of a method of the
 * list and its arguments as JSON, which the page checks again.
 */
export class MockupBridge {
  readonly token = randomBytes(24).toString('hex');
  readonly themePath: string;
  readonly cssPath: string;
  readonly checkpointsPath: string;
  private readonly bridgePath: string;
  private readonly timeout: number;
  /** The text of the theme file as this bridge wrote or passed it on last. */
  private known: string | null = null;
  /** The same for the file of the checkpoints. */
  private knownCheckpoints: string | null = null;
  private readonly waiting = new Map<string, {
    page: MockupPage; resolve(value: unknown): void; reject(error: Error): void; timer: NodeJS.Timeout;
  }>();

  constructor(private readonly options: MockupBridgeOptions, private readonly transport: MockupBridgeTransport) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(options.name)) {
      throw new Error(`cocoarMockup: the name "${options.name}" must be lower-case letters, digits and single hyphens.`);
    }
    this.themePath = path.join(options.dir, THEME_FILE);
    this.cssPath = path.join(options.dir, `coar-theme--${options.name}.css`);
    this.checkpointsPath = path.join(options.dir, CHECKPOINTS_FILE);
    this.bridgePath = path.join(options.dir, STATE_DIR, BRIDGE_FILE);
    this.timeout = options.timeout ?? 5000;
  }

  /** The saved theme. A file that is there but cannot be used is a problem, not "nothing saved". */
  readTheme(): MockupSaved {
    let text: string;
    try {
      text = readFileSync(this.themePath, 'utf8');
    } catch {
      return { theme: null, problem: null };
    }
    try {
      const theme: unknown = JSON.parse(text);
      return isObject(theme)
        ? { theme, problem: null }
        : { theme: null, problem: `${THEME_FILE} must hold a JSON object` };
    } catch (error) {
      return { theme: null, problem: `${THEME_FILE} is not valid JSON (${error instanceof Error ? error.message : String(error)})` };
    }
  }

  /**
   * A page says its theme changed: keep it, as the state and as the CSS an app loads, and
   * tell the other open pages. Returns false for a report that is not a theme of this mockup.
   */
  changed(data: MockupChanged, from?: MockupPage): boolean {
    if (!isObject(data) || typeof data.css !== 'string' || data.css.length > MAX_CSS) return false;
    if (!data.css.includes(`.coar-theme--${this.options.name}`)) return false;
    let text: string | null = null;
    if (data.theme !== undefined) {
      if (!isObject(data.theme)) return false;
      text = `${JSON.stringify(data.theme, null, 2)}\n`;
      if (text.length > MAX_THEME) return false;
    }
    mkdirSync(this.options.dir, { recursive: true });
    if (text !== null && (text !== this.known || !existsSync(this.themePath))) {
      this.known = text;
      writeFileSync(this.themePath, text);
      const message: MockupThemeFile = { theme: data.theme!, problem: null, origin: 'page' };
      for (const page of this.transport.pages()) if (page !== from) page.send(MOCKUP_EVENTS.themeFile, message);
    }
    writeFileSync(this.cssPath, data.css);
    return true;
  }

  /** The saved checkpoints. A file that is there but is not a list of them is a problem, not "none". */
  readCheckpoints(): MockupCheckpointsFile {
    let text: string;
    try {
      text = readFileSync(this.checkpointsPath, 'utf8');
    } catch {
      return { checkpoints: [], problem: null };
    }
    let list: unknown = null;
    try {
      list = JSON.parse(text);
    } catch {
      // Not JSON: not a list either.
    }
    return isCheckpoints(list)
      ? { checkpoints: list, problem: null }
      : { checkpoints: [], problem: `${CHECKPOINTS_FILE} is not a list of checkpoints (each with id, name, createdAt, by and theme, no id twice)` };
  }

  /**
   * A page says its checkpoints changed: keep the list and tell the other open pages. Returns
   * false for what is not a list of checkpoints, and where the file on disk is not one either:
   * what somebody left there is not written over.
   */
  checkpointsChanged(list: unknown, from?: MockupPage): boolean {
    if (!isCheckpoints(list)) return false;
    const text = `${JSON.stringify(list, null, 2)}\n`;
    if (text.length > MAX_CHECKPOINTS || this.readCheckpoints().problem !== null) return false;
    if (text === this.knownCheckpoints && existsSync(this.checkpointsPath)) return true;
    // Nothing to keep and nothing kept: no file for an empty list.
    if (list.length === 0 && !existsSync(this.checkpointsPath)) return true;
    this.knownCheckpoints = text;
    mkdirSync(this.options.dir, { recursive: true });
    writeFileSync(this.checkpointsPath, text);
    const message: MockupCheckpointsFile = { checkpoints: list, problem: null };
    for (const page of this.transport.pages()) if (page !== from) page.send(MOCKUP_EVENTS.checkpoints, message);
    return true;
  }

  /** Tells one page what is saved, and why nothing can be when the file cannot be used. */
  greet(page: MockupPage) {
    page.send(MOCKUP_EVENTS.checkpoints, this.readCheckpoints());
  }

  /**
   * The file of the checkpoints changed on disk, or is gone: somebody else's edit is passed on
   * to the pages, a file that cannot be used with the reason.
   */
  checkpointsFileChanged() {
    let text: string | null = null;
    try {
      text = readFileSync(this.checkpointsPath, 'utf8');
    } catch {
      // Removed: there are no checkpoints.
    }
    if (text === this.knownCheckpoints) return;
    this.knownCheckpoints = text;
    const message = this.readCheckpoints();
    for (const page of this.transport.pages()) page.send(MOCKUP_EVENTS.checkpoints, message);
  }

  /** The theme file changed on disk. Somebody else's edit is passed on to the pages; our own is not. */
  themeFileChanged() {
    let text: string;
    try {
      text = readFileSync(this.themePath, 'utf8');
    } catch {
      return;
    }
    if (text === this.known) return;
    this.known = text;
    const message: MockupThemeFile = { ...this.readTheme(), origin: 'file' };
    for (const page of this.transport.pages()) page.send(MOCKUP_EVENTS.themeFile, message);
  }

  /** Asks the page that opened last to run a method, and waits for its answer. */
  call(method: MockupMethod, args: unknown[] = []): Promise<unknown> {
    if (!MOCKUP_METHODS.includes(method)) {
      return Promise.reject(new MockupBridgeError(400, `Unknown method "${String(method)}"; expected one of ${MOCKUP_METHODS.join(', ')}.`));
    }
    if (!Array.isArray(args)) return Promise.reject(new MockupBridgeError(400, 'args must be an array.'));
    const page = this.transport.pages().at(-1);
    if (!page) {
      return Promise.reject(new MockupBridgeError(409, 'The mockup is not open in a browser: open its page, then call again.'));
    }
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new MockupBridgeError(504, `The page did not answer "${method}" within ${this.timeout} ms.`));
      }, this.timeout);
      this.waiting.set(id, { page, resolve, reject, timer });
      page.send(MOCKUP_EVENTS.call, { id, method, args } satisfies MockupCall);
    });
  }

  /** The answer to a call. Only the page that was asked can give it. */
  result(data: MockupResult, from: MockupPage) {
    const call = isObject(data) ? this.waiting.get(data.id) : undefined;
    if (!call || call.page !== from) return;
    this.waiting.delete(data.id);
    clearTimeout(call.timer);
    if (data.ok) call.resolve(data.value);
    else call.reject(new MockupBridgeError(422, data.error?.message ?? 'The page refused the call.', data.error?.issues));
  }

  /** Whether a request carries the token of this server. */
  authorized(token: string | undefined): boolean {
    const given = Buffer.from(token ?? '');
    const expected = Buffer.from(this.token);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  /** Says where the server listens, for a tool on this computer. */
  announce(url: string) {
    mkdirSync(path.dirname(this.bridgePath), { recursive: true });
    writeFileSync(this.bridgePath, `${JSON.stringify({
      url, token: this.token, name: this.options.name, pid: process.pid,
      theme: path.basename(this.themePath), css: path.basename(this.cssPath),
      checkpoints: path.basename(this.checkpointsPath),
    }, null, 2)}\n`, { mode: 0o600 });
  }

  close() {
    rmSync(this.bridgePath, { force: true });
    for (const call of this.waiting.values()) {
      clearTimeout(call.timer);
      call.reject(new MockupBridgeError(503, 'The dev server of the mockup stopped.'));
    }
    this.waiting.clear();
  }
}
