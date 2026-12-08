import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BRIDGE_FILE, CHECKPOINTS_FILE, STATE_DIR, THEME_FILE } from '../bridge';
import { HTTP_PREFIX, TOKEN_HEADER, type MockupCheckpoint, type MockupMethod } from '../protocol';
import { applyDelta, themeChanges, themeDelta } from './diff';
import type { McpTool } from './rpc';

const PROPOSAL_FILE = 'proposal.json';
/** The dev server waits 5 s for the page; a server that says nothing for longer is not it. */
const TIMEOUT = 8000;

interface Announced { url: string; token: string; name: string; css: string; pid?: number }
/** What the page answers to a change, and to `getState`. */
interface PageTheme { theme: unknown; saved: boolean; problem: string | null; presentation?: unknown }

/** How the tools reach the dev server; replaced in tests. */
export type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) =>
  Promise<{ status: number; json(): Promise<unknown> }>;

/** Why a call failed: `down` no dev server, `closed` no page open, `refused` the page said no, `failed` anything else. */
type Reason = 'down' | 'closed' | 'refused' | 'failed';
class MockupToolError extends Error {
  constructor(readonly reason: Reason, message: string) {
    super(message);
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function running(pid: unknown): boolean {
  if (typeof pid !== 'number') return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // Not allowed to signal it: it is there.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * The tools of a mockup, for the folder that holds its `theme.json`. Reading the saved theme
 * works from the files; everything that shows or changes something needs the dev server
 * running and the page open, and says so when it is not.
 */
export function mockupTools(dir: string, fetcher: Fetch = fetch as unknown as Fetch): McpTool[] {
  const statePath = (file: string) => path.join(dir, STATE_DIR, file);
  const start = 'Start it in that folder (pnpm dev) and open its page in a browser.';

  function announced(): Announced {
    let bridge: unknown;
    try {
      bridge = JSON.parse(readFileSync(statePath(BRIDGE_FILE), 'utf8'));
    } catch {
      throw new MockupToolError('down', `The dev server of the mockup is not running (no ${STATE_DIR}/${BRIDGE_FILE} in ${dir}). ${start}`);
    }
    if (!isObject(bridge) || typeof bridge.url !== 'string' || typeof bridge.token !== 'string') {
      throw new MockupToolError('failed', `${STATE_DIR}/${BRIDGE_FILE} is not what the dev server writes. Restart the dev server.`);
    }
    // A server that was killed leaves its file behind; whoever listens on its port now is not it.
    if (!running(bridge.pid)) {
      throw new MockupToolError('down', `The dev server of the mockup was stopped (${STATE_DIR}/${BRIDGE_FILE} is left over from it). ${start}`);
    }
    return bridge as unknown as Announced;
  }

  async function call(method: MockupMethod, args: unknown[] = []): Promise<unknown> {
    const { url, token } = announced();
    let response: Awaited<ReturnType<Fetch>>;
    try {
      response = await fetcher(`${url}${HTTP_PREFIX}/call`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [TOKEN_HEADER]: token },
        body: JSON.stringify({ method, args }),
        signal: AbortSignal.timeout(TIMEOUT),
      });
    } catch {
      throw new MockupToolError('down', `The dev server of the mockup does not answer at ${url}. It was probably stopped: start it again (pnpm dev) and open its page.`);
    }
    const body = await response.json().catch(() => null);
    if (isObject(body) && body.ok === true) return body.value;
    const error = isObject(body) && isObject(body.error) ? body.error : null;
    if (!error || typeof error.message !== 'string') {
      throw new MockupToolError('failed', `What answers at ${url} is not the dev server of this mockup (status ${response.status}). Restart the dev server of the mockup.`);
    }
    if (response.status === 401) {
      throw new MockupToolError('failed', `The dev server at ${url} does not accept the token of ${STATE_DIR}/${BRIDGE_FILE}: another mockup runs there now. Restart the dev server of this mockup.`);
    }
    const issues = Array.isArray(error.issues)
      ? `\n${error.issues.map((issue: { path: string; message: string }) => `- ${issue.path}: ${issue.message}`).join('\n')}`
      : '';
    throw new MockupToolError(response.status === 409 ? 'closed' : response.status === 422 ? 'refused' : 'failed', `${error.message}${issues}`);
  }

  const readJson = (file: string): unknown => {
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      return null;
    }
  };
  /** Whether nobody can be asked: no dev server, or no page open. */
  const offline = (error: unknown) => error instanceof MockupToolError && (error.reason === 'down' || error.reason === 'closed');

  /** The checkpoints of the Theme Editor, newest first: from the open page, or from the file when none can be asked. */
  async function checkpointsNow(): Promise<{ checkpoints: MockupCheckpoint[]; current: string | null; from: 'page' | 'file' }> {
    try {
      return { ...(await call('listCheckpoints') as { checkpoints: MockupCheckpoint[]; current: string | null }), from: 'page' };
    } catch (error) {
      if (!offline(error)) throw error;
      const kept = readJson(path.join(dir, CHECKPOINTS_FILE));
      return { checkpoints: Array.isArray(kept) ? kept as MockupCheckpoint[] : [], current: null, from: 'file' };
    }
  }
  /** What the page answers to `saveCheckpoint`. */
  type SavedCheckpoint = MockupCheckpoint & { saved?: boolean };
  /** A checkpoint that was set, and in plain words when it will not outlive the page. */
  const kept = (checkpoint: SavedCheckpoint) => ({
    checkpoint: brief(checkpoint),
    ...(checkpoint.saved === false
      ? { warning: 'The checkpoint is in the page, but it is NOT saved: checkpoints.json cannot be used. Tell the user; it is gone with the next reload.' }
      : {}),
  });
  /** A checkpoint without its theme, for a list an agent reads. */
  const brief = ({ id, name, by, createdAt }: MockupCheckpoint) => ({ id, name, by, createdAt });
  /**
   * The proposal: the checkpoint `mark_proposal` set, and the theme `get_user_changes` compares
   * with. The two are the same at first. The checkpoint stays as it was set, for the user to
   * return to; the theme follows what the agent changes afterwards.
   */
  interface Proposal { checkpoint: ReturnType<typeof brief> | null; theme: unknown }
  function proposal(): Proposal | null {
    const kept = readJson(statePath(PROPOSAL_FILE));
    if (!isObject(kept)) return null;
    // Before there were checkpoints the file held the theme alone.
    return isObject(kept.theme) && 'checkpoint' in kept ? kept as unknown as Proposal : { checkpoint: null, theme: kept };
  }
  function writeProposal(next: Proposal) {
    mkdirSync(path.join(dir, STATE_DIR), { recursive: true });
    writeFileSync(statePath(PROPOSAL_FILE), `${JSON.stringify(next, null, 2)}\n`);
  }

  /**
   * The theme now: from the open page. From the file only where no page can be asked at all
   * (no dev server, no page open); any other failure is one.
   */
  async function themeNow(): Promise<{ theme: unknown; presentation?: unknown; saved?: boolean; problem?: string | null; from: 'page' | 'file' }> {
    try {
      return { ...(await call('getState') as PageTheme), from: 'page' };
    } catch (error) {
      const theme = offline(error) ? readJson(path.join(dir, THEME_FILE)) : null;
      if (theme === null) throw error;
      return { theme, from: 'file' };
    }
  }

  /** What a change answers: the theme, and in plain words when it is not being saved. */
  function changed(page: PageTheme, more: Record<string, unknown> = {}) {
    return {
      theme: page.theme,
      saved: page.saved,
      ...(page.saved ? {} : { warning: `The page shows the change, but it is NOT saved. ${page.problem ?? ''}`.trim() }),
      ...more,
    };
  }

  /**
   * A change the agent makes. It belongs to the proposal: what the agent changes after
   * `mark_proposal` is carried over to it, so `get_user_changes` keeps telling what the user did.
   */
  async function change(method: MockupMethod, args: unknown[]): Promise<PageTheme> {
    const marked = proposal();
    const before = marked === null ? null : (await call('getState') as PageTheme).theme;
    const page = await call(method, args) as PageTheme;
    if (marked !== null) writeProposal({ ...marked, theme: applyDelta(marked.theme, themeDelta(before, page.theme)) });
    return page;
  }

  const noArguments = { type: 'object', properties: {}, additionalProperties: false };

  return [
    {
      name: 'mockup_status',
      description: 'Whether the mockup can be driven: is its dev server running, is its page open, are changes of the theme being saved, which files hold the theme. Call this first.',
      inputSchema: noArguments,
      async run() {
        const files = { theme: path.join(dir, THEME_FILE), hasTheme: existsSync(path.join(dir, THEME_FILE)), checkpoints: path.join(dir, CHECKPOINTS_FILE), hasProposal: proposal() !== null };
        let bridge: Announced;
        try {
          bridge = announced();
        } catch (error) {
          return { ready: false, why: (error as Error).message, ...files };
        }
        const known = { name: bridge.name, url: bridge.url, ...files, css: path.join(dir, bridge.css) };
        try {
          const page = await call('getState') as PageTheme;
          return {
            ready: true, saving: page.saved,
            ...(page.saved ? {} : { warning: `Changes are shown in the page but NOT saved. ${page.problem ?? ''}`.trim() }),
            presentation: page.presentation, ...known,
          };
        } catch (error) {
          return { ready: false, why: (error as Error).message, ...known };
        }
      },
    },
    {
      name: 'describe_theme_controls',
      description: 'Everything that can be set: the presets, and under "inputs" everything of a theme that is set by name, as one list. Each input says its "source", the part of a set_theme patch that takes it (controls: { <id>: value }, roleValues: { <token>: "<css value>" }, semantic: { light|dark: { <token>: { palette, step } } }), its type with range, options or format, its default, the tokens it writes, the section of the panel that shows it, whether it is "basic" or "advanced", and keywords such as the components it changes. Also the screens and the devices of the mockup. Read it before proposing a theme.',
      inputSchema: noArguments,
      run: () => call('describe'),
    },
    {
      name: 'get_theme',
      description: 'The theme as it is now (preset, controls, palette, semantic, schemeColors, roleValues) and what the page shows (screen, device, scheme). "from" says where it was read: the open page, or theme.json when no page is open.',
      inputSchema: noArguments,
      run: () => themeNow(),
    },
    {
      name: 'set_theme',
      description: 'Changes the theme in the open page; the user sees it at once. The patch names only what changes: { preset?, controls?: { <id>: value }, palette?, semantic?, schemeColors?, roleValues? }. A preset in the patch is loaded first and the rest applied on top. The patch is applied as a whole or refused with the place of each fault. The answer says whether the change was saved ("saved"); a "warning" means something needs attention although the patch was applied.',
      inputSchema: {
        type: 'object',
        properties: {
          patch: { type: 'object', description: 'For example { "preset": "playful", "controls": { "accent": "#0f766e", "buttonRadius": "var(--coar-radius-full)" } }' },
          show: { type: 'string', description: 'A section of the editor to open so the user sees where the change is (a "section" of describe_theme_controls), for example "buttons".' },
        },
        required: ['patch'],
        additionalProperties: false,
      },
      async run({ patch, show }) {
        if (!isObject(patch)) throw new Error('patch must be an object.');
        const page = await change('setState', [patch]);
        if (show === undefined) return changed(page);
        try {
          await call('open', [show]);
          return changed(page);
        } catch (error) {
          // The patch is applied: only the panel did not open where it was asked to.
          const answer = changed(page);
          const note = `The patch WAS applied; the editor was not opened: ${(error as Error).message}`;
          return { ...answer, warning: 'warning' in answer ? `${answer.warning} ${note}` : note };
        }
      },
    },
    {
      name: 'apply_preset',
      description: 'Loads a preset (enterprise, saas, playful, minimal, compact) into the open page: every value of the theme is replaced. The answer says whether it was saved.',
      inputSchema: { type: 'object', properties: { preset: { type: 'string' } }, required: ['preset'], additionalProperties: false },
      run: async ({ preset }) => changed(await change('applyPreset', [preset])),
    },
    {
      name: 'reset_theme',
      description: 'Removes everything the Theme Editor changed: the look the app has without any theme shows again (the "Starting point" of the editor). In a mockup that is rarely what somebody wants back: to return to an earlier theme use restore_checkpoint. The answer says whether it was saved.',
      inputSchema: noArguments,
      run: async () => changed(await change('reset', [])),
    },
    {
      name: 'show',
      description: 'Chooses what the page shows: a screen of the mockup, a device (desktop, tablet, phone: phone is the coar-mobile presentation, 390 px wide) and light or dark. This is not part of the theme and is not saved.',
      inputSchema: {
        type: 'object',
        properties: {
          screen: { type: 'string' },
          device: { type: 'string', enum: ['desktop', 'tablet', 'phone'] },
          scheme: { type: 'string', enum: ['light', 'dark'] },
        },
        additionalProperties: false,
      },
      run: (presentation) => call('setPresentation', [presentation]),
    },
    {
      name: 'open_editor',
      description: 'Opens the panel of the Theme Editor in the page, at a section when one is named, so the user can adjust what you set. close: true closes it.',
      inputSchema: {
        type: 'object',
        properties: { section: { type: 'string' }, close: { type: 'boolean' } },
        additionalProperties: false,
      },
      run: ({ section, close }) => (close ? call('close') : call('open', section === undefined ? [] : [section])),
    },
    {
      name: 'list_checkpoints',
      description: 'The checkpoints of the Theme Editor, newest first: named themes to return to, which the user sees in the Checkpoints tab of the editor. "by" says who set one: user, agent (you), or auto (the kit sets "On opening" when the page opens with a saved theme). "current" is the checkpoint whose theme is shown now, "proposal" the one mark_proposal set last.',
      inputSchema: noArguments,
      async run() {
        const { checkpoints, current, from } = await checkpointsNow();
        return { checkpoints: checkpoints.map(brief), current, proposal: proposal()?.checkpoint?.id ?? null, from };
      },
    },
    {
      name: 'save_checkpoint',
      description: 'Sets a checkpoint of the theme as it is now, under a name the user will read in the editor ("Warmer, rounder"). Use it before you try something else, so both the user and you can return. It is marked as set by you. A checkpoint never changes afterwards. A "warning" in the answer means it was not saved.',
      inputSchema: { type: 'object', properties: { name: { type: 'string', description: 'At most 80 characters.' } }, required: ['name'], additionalProperties: false },
      run: async ({ name }) => kept(await call('saveCheckpoint', [name, 'agent']) as SavedCheckpoint),
    },
    {
      name: 'restore_checkpoint',
      description: 'Shows the theme of a checkpoint again (an "id" of list_checkpoints); the user sees it at once. The answer says whether it was saved.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
      run: async ({ id }) => changed(await change('restoreCheckpoint', [id])),
    },
    {
      name: 'mark_proposal',
      description: 'Remembers the theme as it is now as your proposal, and sets a checkpoint of it (named "Proposal" unless you name it) that the user can return to in the Checkpoints tab. Call it when you have set the theme and hand over to the user; get_user_changes then tells you what they changed. Marking again without a change in between sets no second checkpoint. What you change yourself afterwards (set_theme, apply_preset, reset_theme, restore_checkpoint) is added to what get_user_changes compares with; the checkpoint stays as it was set.',
      inputSchema: { type: 'object', properties: { name: { type: 'string' } }, additionalProperties: false },
      async run({ name }) {
        const { checkpoints, current } = await call('listCheckpoints') as { checkpoints: MockupCheckpoint[]; current: string | null };
        // Marked again without a change in between: the checkpoint that has this theme is the proposal.
        const same = checkpoints.find((entry) => entry.id === current && entry.by === 'agent');
        if (same && (typeof name !== 'string' || name.trim() === same.name)) {
          writeProposal({ checkpoint: brief(same), theme: same.theme });
          return { marked: true, checkpoint: brief(same) };
        }
        const proposals = checkpoints.filter((entry) => entry.by === 'agent' && /^Proposal( \d+)?$/.test(entry.name)).length;
        const wanted = typeof name === 'string' && name.trim() ? name : proposals ? `Proposal ${proposals + 1}` : 'Proposal';
        const checkpoint = await call('saveCheckpoint', [wanted, 'agent']) as SavedCheckpoint;
        writeProposal({ checkpoint: brief(checkpoint), theme: checkpoint.theme });
        return { marked: true, ...kept(checkpoint) };
      },
    },
    {
      name: 'get_user_changes',
      description: 'What the user changed since your proposal (mark_proposal): one entry per value with its place, the proposed value and the value now. Your own changes through these tools are not in it. With "checkpoint" it is instead the plain difference between that checkpoint and the theme now, whoever made it. Read the intent from it (rounder, denser, another hue) and carry it over to what they did not touch.',
      inputSchema: {
        type: 'object',
        properties: { checkpoint: { type: 'string', description: 'The id of a checkpoint of list_checkpoints to compare with instead of your proposal, for example the one "On opening".' } },
        additionalProperties: false,
      },
      async run({ checkpoint }) {
        let base: { theme: unknown; since: ReturnType<typeof brief> | null };
        if (checkpoint === undefined) {
          const marked = proposal();
          if (marked === null) throw new Error('There is no proposal yet. Set the theme, then call mark_proposal.');
          base = { theme: marked.theme, since: marked.checkpoint };
        } else {
          const named = (await checkpointsNow()).checkpoints.find((entry) => entry.id === checkpoint);
          if (!named) throw new Error(`There is no checkpoint "${String(checkpoint)}"; list_checkpoints names them.`);
          base = { theme: named.theme, since: brief(named) };
        }
        const { theme, from } = await themeNow();
        const changes = themeChanges(base.theme, theme);
        return { changed: changes.length > 0, since: base.since, changes, from };
      },
    },
    {
      name: 'export_css',
      description: 'The theme as the CSS file an app loads. The file is written by the dev server on every saved change; this says where it is and how an app uses it.',
      inputSchema: noArguments,
      async run() {
        const { name, css } = announced();
        const file = path.join(dir, css);
        if (!existsSync(file)) throw new Error(`${css} does not exist yet: it is written with the first change of the theme.`);
        return {
          file, bytes: statSync(file).size, className: `coar-theme--${name}`,
          use: `Copy the file into the app, import it after '@cocoar/vue-ui/styles', and put class="coar-theme--${name}" on <html>. Load the fonts its first comment names.`,
        };
      },
    },
  ];
}
