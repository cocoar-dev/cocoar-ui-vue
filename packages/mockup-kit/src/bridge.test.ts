import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockupBridge, MockupBridgeError, type MockupPage } from './bridge';
import { MOCKUP_EVENTS, type MockupCall } from './protocol';

interface TestPage extends MockupPage { sent: { event: string; data: unknown }[] }

let dir: string;
let pages: TestPage[];

function page(): TestPage {
  const sent: TestPage['sent'] = [];
  const opened = { sent, send: (event: string, data: unknown) => { sent.push({ event, data }); } };
  pages.push(opened);
  return opened;
}

function bridge(options: { name?: string; timeout?: number } = {}) {
  return new MockupBridge({ dir, name: options.name ?? 'acme', timeout: options.timeout }, { pages: () => pages });
}

const CSS = '.coar-theme--acme { --coar-theme-accent: #0f766e; }';
const themeFile = () => path.join(dir, 'theme.json');
const cssFile = () => path.join(dir, 'coar-theme--acme.css');

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'cocoar-mockup-'));
  pages = [];
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(dir, { recursive: true, force: true });
});

describe('the theme files', () => {
  it('keeps what a page reports, as the state and as the CSS of the theme', () => {
    const b = bridge();
    expect(b.readTheme()).toEqual({ theme: null, problem: null });
    expect(b.changed({ source: 'user', theme: { preset: 'saas', controls: { accent: '#0f766e' } }, css: CSS })).toBe(true);
    expect(b.readTheme()).toEqual({ theme: { preset: 'saas', controls: { accent: '#0f766e' } }, problem: null });
    expect(readFileSync(themeFile(), 'utf8')).toMatch(/^\{\n {2}"preset": "saas"/);
    expect(readFileSync(cssFile(), 'utf8')).toBe(CSS);
  });

  it('brings the CSS in step without touching the theme a page only loaded', () => {
    const b = bridge();
    const byHand = '{ "preset": "minimal" }';
    writeFileSync(themeFile(), byHand);
    expect(b.changed({ source: 'api', css: CSS })).toBe(true);
    expect(readFileSync(themeFile(), 'utf8')).toBe(byHand);
    expect(readFileSync(cssFile(), 'utf8')).toBe(CSS);
  });

  it('tells a file that cannot be used from no file at all', () => {
    const b = bridge();
    writeFileSync(themeFile(), '{ "preset": "saas", }');
    expect(b.readTheme()).toMatchObject({ theme: null, problem: expect.stringMatching(/^theme\.json is not valid JSON/) });
    writeFileSync(themeFile(), '[1, 2]');
    expect(b.readTheme()).toEqual({ theme: null, problem: 'theme.json must hold a JSON object' });
  });

  it('writes nothing for a report that is not a theme of this mockup', () => {
    const b = bridge();
    const reports = [
      { source: 'user', theme: null, css: CSS },
      { source: 'user', theme: [1], css: CSS },
      { source: 'user', theme: {}, css: 5 },
      { source: 'user', theme: {}, css: '.coar-theme--other {}' },
      { source: 'user', theme: {}, css: `${CSS}${' '.repeat(4 * 1024 * 1024)}` },
      { source: 'user', theme: { blob: 'x'.repeat(300 * 1024) }, css: CSS },
      undefined, 'theme', 7,
    ];
    for (const report of reports) expect(b.changed(report as never)).toBe(false);
    expect(existsSync(themeFile())).toBe(false);
    expect(existsSync(cssFile())).toBe(false);
  });

  it('tells the other open pages what one page changed, and not the page itself', () => {
    const b = bridge();
    const first = page();
    const second = page();
    b.changed({ source: 'user', theme: { preset: 'saas' }, css: CSS }, first);
    expect(first.sent).toEqual([]);
    expect(second.sent).toEqual([{ event: MOCKUP_EVENTS.themeFile, data: { theme: { preset: 'saas' }, problem: null, origin: 'page' } }]);
    // The same theme again is no news.
    b.changed({ source: 'user', theme: { preset: 'saas' }, css: CSS }, first);
    expect(second.sent).toHaveLength(1);
  });

  it('passes on an edit of the file by somebody else, and not its own writing', () => {
    const b = bridge();
    const open = page();
    b.changed({ source: 'api', theme: { preset: 'saas' }, css: CSS }, open);
    b.themeFileChanged();
    expect(open.sent).toEqual([]);

    writeFileSync(themeFile(), '{ "preset": "minimal" }');
    b.themeFileChanged();
    b.themeFileChanged();
    expect(open.sent).toEqual([{ event: MOCKUP_EVENTS.themeFile, data: { theme: { preset: 'minimal' }, problem: null, origin: 'file' } }]);
  });

  it('says so when the file somebody edited cannot be used', () => {
    const b = bridge();
    const open = page();
    writeFileSync(themeFile(), '{ "preset": ');
    b.themeFileChanged();
    expect(open.sent).toEqual([{
      event: MOCKUP_EVENTS.themeFile,
      data: { theme: null, problem: expect.stringMatching(/not valid JSON/), origin: 'file' },
    }]);
  });

  it('refuses a name that could not be a class or a file', () => {
    expect(() => bridge({ name: '../x' })).toThrow(/lower-case letters/);
    expect(() => bridge({ name: 'My Theme' })).toThrow(/lower-case letters/);
  });
});

describe('the checkpoints', () => {
  const file = () => path.join(dir, 'checkpoints.json');
  const checkpoint = (id: string) => ({ id, name: `Name ${id}`, createdAt: '2026-12-08T09:00:00.000Z', by: 'user', theme: { preset: 'saas' } });

  it('are kept as a file, and the other open pages are told', () => {
    const [first, second] = [page(), page()];
    const files = bridge();
    expect(files.readCheckpoints()).toEqual({ checkpoints: [], problem: null });
    // Nothing to keep: no file.
    expect(files.checkpointsChanged([], first)).toBe(true);
    expect(existsSync(file())).toBe(false);

    expect(files.checkpointsChanged([checkpoint('a')], first)).toBe(true);
    expect(JSON.parse(readFileSync(file(), 'utf8'))).toEqual([checkpoint('a')]);
    expect(files.readCheckpoints()).toEqual({ checkpoints: [checkpoint('a')], problem: null });
    expect(first.sent).toEqual([]);
    expect(second.sent).toEqual([{ event: MOCKUP_EVENTS.checkpoints, data: { checkpoints: [checkpoint('a')], problem: null } }]);

    // The page that is told sends the same list back: nobody is told again.
    expect(files.checkpointsChanged([checkpoint('a')], second)).toBe(true);
    expect(first.sent).toEqual([]);
    // The last one removed: the file says so.
    expect(files.checkpointsChanged([], first)).toBe(true);
    expect(files.readCheckpoints().checkpoints).toEqual([]);
  });

  it('takes nothing that is not a list of checkpoints, and writes over no file that is not one', () => {
    const files = bridge();
    for (const bad of [
      null, {}, [{ id: 'a' }], [{ ...checkpoint('a'), by: 'somebody' }], [{ ...checkpoint('a'), theme: [] }],
      // What the editor would drop when it reads the list: it must not count as saved.
      [{ ...checkpoint('a'), createdAt: 'yesterday' }], [{ ...checkpoint('a'), name: ' ' }], [{ ...checkpoint('a'), name: 'x'.repeat(81) }],
      [checkpoint('a'), checkpoint('a')],
    ]) {
      expect(files.checkpointsChanged(bad)).toBe(false);
    }
    expect(existsSync(file())).toBe(false);

    writeFileSync(file(), '{ "mine": true }');
    expect(files.readCheckpoints()).toEqual({ checkpoints: [], problem: expect.stringMatching(/not a list of checkpoints/) });
    expect(files.checkpointsChanged([checkpoint('a')])).toBe(false);
    expect(readFileSync(file(), 'utf8')).toBe('{ "mine": true }');
    // The page that wanted to save is told why it was not.
    const asked = page();
    files.greet(asked);
    expect(asked.sent).toEqual([{ event: MOCKUP_EVENTS.checkpoints, data: { checkpoints: [], problem: expect.stringMatching(/not a list/) } }]);
  });

  it('passes on an edit of the file by somebody else, and not its own writing', () => {
    const open = page();
    const files = bridge();
    files.checkpointsChanged([checkpoint('a')]);
    open.sent.length = 0;
    files.checkpointsFileChanged();
    expect(open.sent).toEqual([]);

    writeFileSync(file(), JSON.stringify([checkpoint('b')]));
    files.checkpointsFileChanged();
    expect(open.sent).toEqual([{ event: MOCKUP_EVENTS.checkpoints, data: { checkpoints: [checkpoint('b')], problem: null } }]);
    // A file that is no list: the pages are told that nothing is saved now.
    writeFileSync(file(), 'not json');
    files.checkpointsFileChanged();
    expect(open.sent.at(-1)!.data).toMatchObject({ checkpoints: [], problem: expect.stringMatching(/not a list/) });
    // Removed: there are none.
    rmSync(file());
    files.checkpointsFileChanged();
    expect(open.sent.at(-1)!.data).toEqual({ checkpoints: [], problem: null });
    expect(open.sent).toHaveLength(3);
  });
});

describe('calls to the page', () => {
  it('asks the page that opened last, and resolves with its answer only', async () => {
    const b = bridge();
    const older = page();
    const latest = page();
    const answer = b.call('applyPreset', ['playful']);
    expect(older.sent).toEqual([]);
    const call = latest.sent[0].data as MockupCall;
    expect(latest.sent[0].event).toBe(MOCKUP_EVENTS.call);
    expect(call).toMatchObject({ method: 'applyPreset', args: ['playful'] });
    expect(call.id).toMatch(/^[0-9a-f-]{36}$/);

    // Another page cannot answer for the one that was asked.
    b.result({ id: call.id, ok: true, value: 'forged' }, older);
    b.result({ id: call.id, ok: true, value: { preset: 'playful' } }, latest);
    b.result({ id: call.id, ok: false, error: { message: 'late' } }, latest);
    await expect(answer).resolves.toEqual({ preset: 'playful' });
  });

  it('rejects with what the page refused, faults included', async () => {
    const b = bridge();
    const open = page();
    const answer = b.call('setState', [{ controls: { radiusM: 99 } }]);
    b.result({
      id: (open.sent[0].data as MockupCall).id, ok: false,
      error: { message: 'The patch was not applied', issues: [{ path: 'controls.radiusM', message: 'expected a number from 0 to 32' }] },
    }, open);
    await expect(answer).rejects.toMatchObject({
      status: 422, message: 'The patch was not applied', issues: [{ path: 'controls.radiusM', message: 'expected a number from 0 to 32' }],
    });
  });

  it('runs nothing that is not on the list', async () => {
    const b = bridge();
    const open = page();
    await expect(b.call('eval' as never, ['1'])).rejects.toMatchObject({ status: 400 });
    await expect(b.call('constructor' as never)).rejects.toBeInstanceOf(MockupBridgeError);
    await expect(b.call('setState', 'x' as never)).rejects.toMatchObject({ status: 400 });
    expect(open.sent).toEqual([]);
  });

  it('says so when no page is open', async () => {
    await expect(bridge().call('getState')).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/not open in a browser/) });
  });

  it('gives up on a page that does not answer', async () => {
    vi.useFakeTimers();
    page();
    const answer = bridge({ timeout: 50 }).call('getState');
    const failed = expect(answer).rejects.toMatchObject({ status: 504 });
    await vi.advanceTimersByTimeAsync(60);
    await failed;
  });

  it('fails the calls that wait when the server stops', async () => {
    const b = bridge();
    page();
    const answer = b.call('getState');
    b.close();
    await expect(answer).rejects.toMatchObject({ status: 503 });
  });
});

describe('who may call', () => {
  it('accepts its own token only', () => {
    const b = bridge();
    expect(b.token).toMatch(/^[a-f0-9]{48}$/);
    expect(b.authorized(b.token)).toBe(true);
    expect(b.authorized(undefined)).toBe(false);
    expect(b.authorized('')).toBe(false);
    expect(b.authorized(`${b.token}0`)).toBe(false);
    expect(b.authorized(bridge().token)).toBe(false);
  });

  it('announces itself in a file only the user can read, and takes it back', () => {
    const b = bridge();
    const file = path.join(dir, '.cocoar-mockup', 'bridge.json');
    b.announce('http://localhost:5173');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
      url: 'http://localhost:5173', token: b.token, name: 'acme', theme: 'theme.json', css: 'coar-theme--acme.css',
    });
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o077).toBe(0);
    b.close();
    expect(existsSync(file)).toBe(false);
  });
});
