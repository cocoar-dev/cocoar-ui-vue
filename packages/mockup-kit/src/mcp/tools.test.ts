import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyDelta, themeChanges, themeDelta } from './diff';
import { mockupTools, type Fetch } from './tools';

interface Theme { preset: string | null; controls: Record<string, unknown>; roleValues: Record<string, unknown> }

let dir: string;
/** The page behind the dev server; null when none is open. */
let page: { theme: Theme; presentation: Record<string, string>; saved: boolean; problem: string | null; checkpoints: Checkpoint[]; checkpointsSaved: boolean } | null;
interface Checkpoint { id: string; name: string; createdAt: string; by: string; theme: Theme }
let calls: { method: string; args: unknown[]; token: string; timed: boolean }[];
/** What the dev server does instead of answering: nothing by default. */
let server: 'up' | 'down' | 'other-app' | 'other-mockup' | 'slow-page';

const answer = (status: number, body: unknown) => ({ status, json: async () => body });

const fetcher: Fetch = async (url, init) => {
  if (server === 'down') throw new Error('ECONNREFUSED');
  const { method, args } = JSON.parse(init.body!);
  calls.push({ method, args, token: init.headers['x-cocoar-mockup-token'], timed: init.signal instanceof AbortSignal });
  expect(url).toBe('http://localhost:5173/__cocoar-mockup/call');
  if (server === 'other-app') return { status: 404, json: async () => { throw new Error('not json'); } };
  if (server === 'other-mockup') return answer(401, { ok: false, error: { message: 'Send the token of .cocoar-mockup/bridge.json in the x-cocoar-mockup-token header.' } });
  if (server === 'slow-page') return answer(504, { ok: false, error: { message: 'The page did not answer "getState" within 5000 ms.' } });
  if (!page) return answer(409, { ok: false, error: { message: 'The mockup is not open in a browser: open its page, then call again.' } });
  const state = () => ({ theme: page!.theme, saved: page!.saved, problem: page!.problem });
  switch (method) {
    case 'getState': return answer(200, { ok: true, value: { ...state(), presentation: page.presentation } });
    case 'setState': {
      const patch = args[0] as Partial<Theme>;
      if (patch.controls && 'glow' in patch.controls) {
        return answer(422, { ok: false, error: { message: 'The patch was not applied', issues: [{ path: 'controls.glow', message: 'not a control' }] } });
      }
      page.theme = { ...page.theme, ...patch, controls: { ...page.theme.controls, ...patch.controls } };
      return answer(200, { ok: true, value: state() });
    }
    case 'applyPreset':
      page.theme = { preset: args[0] as string, controls: { accent: '#7C3AED', buttonRadius: 'var(--coar-radius-full)' }, roleValues: {} };
      return answer(200, { ok: true, value: state() });
    case 'reset':
      page.theme = { preset: null, controls: { accent: '#1183CD', buttonRadius: 'var(--coar-radius-xs)' }, roleValues: {} };
      return answer(200, { ok: true, value: state() });
    case 'open':
      if (args[0] === 'colors') return answer(422, { ok: false, error: { message: 'Unknown section; expected one of brand, buttons' } });
      return answer(200, { ok: true, value: null });
    case 'listCheckpoints': {
      const now = JSON.stringify(page.theme);
      return answer(200, { ok: true, value: { checkpoints: page.checkpoints, current: page.checkpoints.find((entry) => JSON.stringify(entry.theme) === now)?.id ?? null } });
    }
    case 'saveCheckpoint': {
      const checkpoint = { id: `c${page.checkpoints.length + 1}`, name: args[0] as string, createdAt: '2026-12-08T09:00:00.000Z', by: args[1] as string, theme: structuredClone(page.theme) };
      page.checkpoints = [checkpoint, ...page.checkpoints];
      return answer(200, { ok: true, value: { ...checkpoint, saved: page.checkpointsSaved } });
    }
    case 'restoreCheckpoint': {
      const checkpoint = page.checkpoints.find((entry) => entry.id === args[0]);
      if (!checkpoint) return answer(422, { ok: false, error: { message: `There is no checkpoint "${String(args[0])}"` } });
      page.theme = structuredClone(checkpoint.theme);
      return answer(200, { ok: true, value: state() });
    }
    default: return answer(200, { ok: true, value: null });
  }
};

const run = (name: string, args: Record<string, unknown> = {}) =>
  Promise.resolve(mockupTools(dir, fetcher).find((entry) => entry.name === name)!.run(args)) as Promise<Record<string, unknown>>;
const sent = () => calls.map((call) => [call.method, call.args]);

function serverRuns(pid: number = process.pid) {
  mkdirSync(path.join(dir, '.cocoar-mockup'), { recursive: true });
  writeFileSync(path.join(dir, '.cocoar-mockup/bridge.json'), JSON.stringify({
    url: 'http://localhost:5173', token: 'secret', name: 'acme', pid, theme: 'theme.json', css: 'coar-theme--acme.css',
  }));
}

const proposalFile = () => path.join(dir, '.cocoar-mockup/proposal.json');

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'cocoar-mockup-mcp-'));
  page = {
    theme: { preset: 'saas', controls: { accent: '#1183CD', buttonRadius: 'var(--coar-radius-m)' }, roleValues: {} },
    presentation: { screen: 'Orders', device: 'desktop', scheme: 'light' }, saved: true, problem: null, checkpoints: [], checkpointsSaved: true,
  };
  calls = [];
  server = 'up';
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the tools', () => {
  it('have a name, a description and a schema each', () => {
    const tools = mockupTools(dir, fetcher);
    expect(tools.map((entry) => entry.name)).toEqual([
      'mockup_status', 'describe_theme_controls', 'get_theme', 'set_theme', 'apply_preset', 'reset_theme', 'show',
      'open_editor', 'list_checkpoints', 'save_checkpoint', 'restore_checkpoint', 'mark_proposal', 'get_user_changes', 'export_css',
    ]);
    for (const entry of tools) {
      expect(entry.description.length, entry.name).toBeGreaterThan(40);
      expect(entry.inputSchema, entry.name).toMatchObject({ type: 'object' });
    }
  });

  it('say what is missing: no server, a stopped one, a killed one, no page', async () => {
    expect(await run('mockup_status')).toMatchObject({ ready: false, why: expect.stringMatching(/not running.*pnpm dev/s), hasTheme: false });
    await expect(run('set_theme', { patch: { preset: 'saas' } })).rejects.toThrow(/not running/);

    serverRuns();
    server = 'down';
    expect(await run('mockup_status')).toMatchObject({ ready: false, why: expect.stringMatching(/does not answer at http:\/\/localhost:5173/) });

    // A killed server leaves its file behind: nothing is sent to whoever has its port now.
    server = 'up';
    calls = [];
    serverRuns(2 ** 22 + 12345);
    expect(await run('mockup_status')).toMatchObject({ ready: false, why: expect.stringMatching(/was stopped.*left over/s) });
    expect(calls).toEqual([]);

    serverRuns();
    page = null;
    expect(await run('mockup_status')).toMatchObject({ ready: false, why: expect.stringMatching(/not open in a browser/), name: 'acme' });
  });

  it('tell another program on the port from the dev server of this mockup', async () => {
    serverRuns();
    server = 'other-app';
    await expect(run('get_theme')).rejects.toThrow(/is not the dev server of this mockup \(status 404\)/);
    server = 'other-mockup';
    await expect(run('get_theme')).rejects.toThrow(/another mockup runs there now/);
  });

  it('report a mockup that is ready; every call carries the token and a time limit', async () => {
    serverRuns();
    const status = await run('mockup_status');
    expect(status).toMatchObject({
      ready: true, saving: true, name: 'acme', url: 'http://localhost:5173', presentation: { screen: 'Orders' },
      css: path.join(dir, 'coar-theme--acme.css'),
    });
    expect(JSON.stringify(status)).not.toContain('secret');
    expect(calls.every((call) => call.token === 'secret' && call.timed)).toBe(true);
  });

  it('change the theme, show where, and pass on why a patch was refused', async () => {
    serverRuns();
    expect(await run('set_theme', { patch: { controls: { accent: '#0f766e' } }, show: 'brand' }))
      .toEqual({ theme: expect.objectContaining({ controls: expect.objectContaining({ accent: '#0f766e' }) }), saved: true });
    expect(sent()).toEqual([['setState', [{ controls: { accent: '#0f766e' } }]], ['open', ['brand']]]);
    await expect(run('set_theme', { patch: { controls: { glow: 1 } } })).rejects.toThrow('The patch was not applied\n- controls.glow: not a control');
    await expect(run('set_theme', { patch: 'saas' })).rejects.toThrow(/patch must be an object/);
  });

  it('do not call a patch failed because the panel could not be opened', async () => {
    serverRuns();
    const result = await run('set_theme', { patch: { controls: { accent: '#0f766e' } }, show: 'colors' });
    expect(result).toMatchObject({ saved: true, theme: { controls: { accent: '#0f766e' } } });
    expect(result.warning).toMatch(/^The patch WAS applied; the editor was not opened: Unknown section/);
  });

  it('say so when a change is shown but not saved', async () => {
    serverRuns();
    page!.saved = false;
    page!.problem = 'The saved theme was not loaded, and changes are not saved until theme.json is fixed or removed: theme.json is not valid JSON';
    expect(await run('mockup_status')).toMatchObject({ ready: true, saving: false, warning: expect.stringMatching(/NOT saved.*not valid JSON/) });
    for (const result of [
      await run('set_theme', { patch: { controls: { accent: '#0f766e' } } }),
      await run('apply_preset', { preset: 'playful' }),
      await run('reset_theme'),
    ]) expect(result).toMatchObject({ saved: false, warning: expect.stringMatching(/NOT saved.*not valid JSON/) });
  });

  it('pass the simple calls through', async () => {
    serverRuns();
    await run('show', { device: 'phone', scheme: 'dark' });
    await run('open_editor', { section: 'cards' });
    await run('open_editor');
    await run('open_editor', { close: true });
    await run('describe_theme_controls');
    expect(sent()).toEqual([
      ['setPresentation', [{ device: 'phone', scheme: 'dark' }]], ['open', ['cards']], ['open', []], ['close', []], ['describe', []],
    ]);
  });

  it('read the theme from the file only when no page can be asked at all', async () => {
    await expect(run('get_theme')).rejects.toThrow(/not running/);
    writeFileSync(path.join(dir, 'theme.json'), '{ "preset": "minimal" }');
    expect(await run('get_theme')).toEqual({ theme: { preset: 'minimal' }, from: 'file' });

    serverRuns();
    expect(await run('get_theme')).toMatchObject({ theme: { preset: 'saas' }, presentation: { screen: 'Orders' }, from: 'page' });
    page = null;
    expect(await run('get_theme')).toEqual({ theme: { preset: 'minimal' }, from: 'file' });

    // A page that is there but does not answer is a failure, not a reason to read old news.
    server = 'slow-page';
    await expect(run('get_theme')).rejects.toThrow(/did not answer/);
    await expect(run('mark_proposal')).rejects.toThrow(/did not answer/);
    expect(existsSync(proposalFile())).toBe(false);
  });

  it('set, list and show checkpoints, and read the list from the file when no page is open', async () => {
    serverRuns();
    page!.checkpoints = [{ id: 'open', name: 'On opening', createdAt: '2026-12-08T08:00:00.000Z', by: 'auto', theme: structuredClone(page!.theme) }];
    expect(await run('list_checkpoints')).toMatchObject({ checkpoints: [{ id: 'open', name: 'On opening', by: 'auto' }], current: 'open', proposal: null, from: 'page' });

    await run('set_theme', { patch: { controls: { accent: '#0f766e' } } });
    const { checkpoint } = await run('save_checkpoint', { name: 'Teal' }) as { checkpoint: Checkpoint };
    expect(checkpoint).toEqual({ id: 'c2', name: 'Teal', by: 'agent', createdAt: '2026-12-08T09:00:00.000Z' });
    const listed = await run('list_checkpoints');
    // A checkpoint is not the proposal: that is what mark_proposal sets.
    expect(listed).toMatchObject({ current: 'c2', proposal: null });
    // A list to read: the themes are not in it.
    expect(JSON.stringify(listed)).not.toContain('#0f766e');

    expect(await run('restore_checkpoint', { id: 'open' })).toMatchObject({ saved: true, theme: { controls: { accent: '#1183CD' } } });
    await expect(run('restore_checkpoint', { id: 'nothing' })).rejects.toThrow(/no checkpoint "nothing"/);

    // What the user did since a checkpoint that is not the proposal.
    page!.theme = { ...page!.theme, controls: { ...page!.theme.controls, accent: '#b91c1c' } };
    expect(await run('get_user_changes', { checkpoint: 'open' })).toMatchObject({
      since: { id: 'open', name: 'On opening' }, changes: [{ path: 'controls.accent', proposed: '#1183CD', now: '#b91c1c' }],
    });
    await expect(run('get_user_changes', { checkpoint: 'nothing' })).rejects.toThrow(/no checkpoint "nothing"/);

    writeFileSync(path.join(dir, 'checkpoints.json'), JSON.stringify(page!.checkpoints));
    writeFileSync(path.join(dir, 'theme.json'), JSON.stringify(page!.theme));
    page = null;
    expect(await run('list_checkpoints')).toMatchObject({ checkpoints: [{ id: 'c2' }, { id: 'open' }], current: null, proposal: null, from: 'file' });
    expect(await run('get_user_changes', { checkpoint: 'c2' })).toMatchObject({ since: { id: 'c2' }, from: 'file', changed: true });
    await expect(run('save_checkpoint', { name: 'Later' })).rejects.toThrow(/not open in a browser/);
  });

  it('say so when a checkpoint is in the page but not saved', async () => {
    serverRuns();
    page!.checkpointsSaved = false;
    expect(await run('save_checkpoint', { name: 'Teal' })).toMatchObject({ checkpoint: { name: 'Teal' }, warning: expect.stringMatching(/NOT saved/) });
    expect(await run('mark_proposal', { name: 'For the board' })).toMatchObject({ marked: true, warning: expect.stringMatching(/NOT saved/) });
  });

  it('mark again without a second checkpoint, and number the ones that differ', async () => {
    serverRuns();
    await run('mark_proposal');
    expect(await run('mark_proposal')).toEqual({ marked: true, checkpoint: expect.objectContaining({ id: 'c1', name: 'Proposal' }) });
    expect(page!.checkpoints).toHaveLength(1);

    await run('set_theme', { patch: { controls: { accent: '#0f766e' } } });
    expect(await run('mark_proposal')).toMatchObject({ checkpoint: { id: 'c2', name: 'Proposal 2' } });
    expect(JSON.parse(readFileSync(proposalFile(), 'utf8'))).toMatchObject({ checkpoint: { id: 'c2' }, theme: { controls: { accent: '#0f766e' } } });
    // A name of its own is a checkpoint of its own.
    expect(await run('mark_proposal', { name: 'For the board' })).toMatchObject({ checkpoint: { id: 'c3', name: 'For the board' } });
  });

  it('read a proposal that was marked before there were checkpoints', async () => {
    serverRuns();
    mkdirSync(path.dirname(proposalFile()), { recursive: true });
    writeFileSync(proposalFile(), JSON.stringify({ preset: 'saas', controls: { accent: '#000000', buttonRadius: 'var(--coar-radius-m)' }, roleValues: {} }));
    expect(await run('get_user_changes')).toEqual({
      changed: true, since: null, from: 'page', changes: [{ path: 'controls.accent', proposed: '#000000', now: '#1183CD' }],
    });
  });

  it('tell what the user changed since the proposal, and not what the agent changed itself', async () => {
    serverRuns();
    await expect(run('get_user_changes')).rejects.toThrow(/no proposal yet/);
    expect(await run('mark_proposal')).toEqual({ marked: true, checkpoint: { id: 'c1', name: 'Proposal', by: 'agent', createdAt: '2026-12-08T09:00:00.000Z' } });
    expect(page!.checkpoints[0].theme).toEqual(page!.theme);
    const since = { id: 'c1', name: 'Proposal', by: 'agent', createdAt: '2026-12-08T09:00:00.000Z' };
    expect(await run('get_user_changes')).toEqual({ changed: false, since, changes: [], from: 'page' });

    // The user turns a control and sets one value of the theme.
    page!.theme = { ...page!.theme, controls: { ...page!.theme.controls, buttonRadius: 'var(--coar-radius-full)' }, roleValues: { '--coar-ui-font-size': '15px' } };
    const users = [
      { path: 'controls.buttonRadius', proposed: 'var(--coar-radius-m)', now: 'var(--coar-radius-full)' },
      { path: 'roleValues.--coar-ui-font-size', now: '15px' },
    ];
    expect(await run('get_user_changes')).toEqual({ changed: true, since, from: 'page', changes: users });

    // The agent then changes the accent itself: that is its proposal, not the user's wish.
    await run('set_theme', { patch: { controls: { accent: '#0f766e' } } });
    expect(await run('get_user_changes')).toEqual({ changed: true, since, from: 'page', changes: users });
    // The checkpoint the user returns to stays as it was set.
    expect(page!.checkpoints[0].theme.controls).toEqual({ accent: '#1183CD', buttonRadius: 'var(--coar-radius-m)' });
    expect(await run('list_checkpoints')).toMatchObject({ proposal: 'c1' });

    // The same for a preset, which replaces everything: nothing of it is the user's.
    await run('mark_proposal', { name: 'Second' });
    await run('apply_preset', { preset: 'playful' });
    expect(await run('get_user_changes')).toMatchObject({ changed: false, since: { id: 'c2', name: 'Second' }, changes: [] });
  });

  it('say where the CSS of the theme is, once there is one', async () => {
    serverRuns();
    await expect(run('export_css')).rejects.toThrow(/does not exist yet/);
    writeFileSync(path.join(dir, 'coar-theme--acme.css'), '.coar-theme--acme {}');
    expect(await run('export_css')).toMatchObject({
      file: path.join(dir, 'coar-theme--acme.css'), bytes: 20, className: 'coar-theme--acme',
      use: expect.stringContaining('class="coar-theme--acme"'),
    });
    expect(existsSync(path.join(dir, 'theme.json'))).toBe(false);
  });
});

describe('what differs between two themes', () => {
  const before = { preset: 'saas', controls: { accent: '#111111', radiusM: 4 }, palette: { light: {}, dark: {} }, roleValues: { a: '1px' } };
  const after = { preset: 'playful', controls: { accent: '#111111', radiusM: 8 }, palette: { light: { accent: { 300: { l: 0.5, c: 0.1 } } }, dark: {} }, roleValues: {} };

  it('is one entry per value, by its place', () => {
    expect(themeChanges(before, after)).toEqual([
      { path: 'controls.radiusM', proposed: 4, now: 8 },
      { path: 'palette.light.accent.300.c', now: 0.1 },
      { path: 'palette.light.accent.300.l', now: 0.5 },
      { path: 'preset', proposed: 'saas', now: 'playful' },
      { path: 'roleValues.a', proposed: '1px' },
    ]);
  });

  it('is nothing for the same theme, whatever the order of its keys and its empty groups', () => {
    expect(themeChanges({ a: 1, b: { c: null }, d: {} }, { b: { c: null }, a: 1 })).toEqual([]);
    expect(themeChanges({ controls: { fieldPaddingX: null } }, { controls: { fieldPaddingX: 12 } }))
      .toEqual([{ path: 'controls.fieldPaddingX', proposed: null, now: 12 }]);
  });

  it('keeps a value that took the place of a group', () => {
    expect(themeChanges({ a: { b: 1 } }, { a: 5 })).toEqual([{ path: 'a', now: 5 }, { path: 'a.b', proposed: 1 }]);
  });

  it('carried over to the first theme gives the second, also for keys with a dot', () => {
    expect(themeChanges(applyDelta(before, themeDelta(before, after)), after)).toEqual([]);
    const dotted = { roleValues: { 'a.b': '1px' } };
    expect(applyDelta({ roleValues: {} }, themeDelta({ roleValues: {} }, dotted))).toEqual(dotted);
    // Only what differs is carried over: what the other theme has besides stays.
    expect(applyDelta({ controls: { radiusM: 6, accent: '#222222' } }, themeDelta({ controls: { radiusM: 4 } }, { controls: { radiusM: 8 } })))
      .toEqual({ controls: { radiusM: 8, accent: '#222222' } });
  });
});
