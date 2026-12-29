import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Plugin } from 'vite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MOCKUP_EVENTS } from './protocol';
import { cocoarMockup } from './vite';

let root: string;
beforeEach(() => { root = mkdtempSync(path.join(tmpdir(), 'mockup-vite-')); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); rmSync(root, { recursive: true, force: true }); });

/** The plugin on a dev server that has one page open. */
function serve() {
  const page = { send: vi.fn(), socket: { _socket: { remoteAddress: '127.0.0.1' } } };
  const watcher = Object.assign(new EventEmitter(), { add: vi.fn() });
  const ws = Object.assign(new EventEmitter(), { clients: new Set([page]) });
  const plugin = cocoarMockup() as Plugin & Record<'configResolved' | 'configureServer', (value: unknown) => void>;
  plugin.configResolved({ root, server: {}, logger: { warn: vi.fn() } });
  plugin.configureServer({
    watcher, ws, httpServer: new EventEmitter(), middlewares: { use: vi.fn() }, config: { server: {} },
    moduleGraph: { getModuleById: () => undefined, invalidateModule: vi.fn() },
  });
  ws.emit(MOCKUP_EVENTS.hello, undefined, page);
  return { page, watcher, theme: path.join(root, 'theme.json') };
}

it('passes on the last content of a theme file whose second change the watcher drops', () => {
  const { page, watcher, theme } = serve();
  writeFileSync(theme, '');
  watcher.emit('change', theme);
  writeFileSync(theme, '{ "preset": "saas" }');
  vi.runAllTimers();

  expect(page.send.mock.calls).toEqual([
    [MOCKUP_EVENTS.themeFile, { theme: { preset: 'saas' }, problem: null, origin: 'file' }],
  ]);
});
