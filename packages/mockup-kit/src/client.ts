import {
  CoarThemeEditorError, useThemeEditorController, type CoarThemeCheckpoint, type CoarThemeCheckpointAuthor,
  type CoarThemeEditorPatch, type CoarThemeEditorTheme,
} from '@cocoar/vue-ui/theme-editor';
import { checkpoints as savedCheckpoints, hot, name, problem as savedProblem, theme as savedTheme } from 'virtual:cocoar-mockup';
import {
  MOCKUP_EVENTS, MOCKUP_METHODS, type MockupCall, type MockupChanged, type MockupCheckpointsFile, type MockupPresentation, type MockupResult,
  type MockupTheme, type MockupThemeFile,
} from './protocol';

export interface MockupHost {
  /** The screens of the mockup, by name. */
  screens(): string[];
  presentation(): MockupPresentation;
  /** Changes what the shell shows; throws for a screen or a device it does not have. */
  present(change: Partial<MockupPresentation>): void;
  /** Something the person at the page has to know, or null when it is over. */
  notice(message: string | null): void;
}

const editor = useThemeEditorController();

/** The saved theme as the page knows it, kept across a remount of the shell (the editor forgets it then). */
let current: MockupTheme | null = savedTheme;
let problem: string | null = savedProblem;
/** The theme the page showed last, as text: only one that differs from it is sent. */
let shown = '';
/** The checkpoints as the files hold them, kept across a remount like the theme. */
let checkpoints = savedCheckpoints.checkpoints as unknown as CoarThemeCheckpoint[];
let checkpointsProblem = savedCheckpoints.problem;
/** The checkpoint the kit sets by itself when a page opens with a saved theme. There is one. */
const OPENED = 'On opening';
/** Set once per load of the page: a shell that mounts again opens nothing. */
let opened = false;

/** The state of the editor as the kit saves it: without the scheme it happens to show. */
const themeOf = (): MockupTheme => editor.getTheme() as unknown as MockupTheme;

/** Loads a saved theme as a whole: what it does not name returns to the preset. */
const load = (theme: MockupTheme) => editor.setTheme(theme as unknown as CoarThemeEditorTheme);

/**
 * The theme a page opens with can be returned to: the starting point of the editor is the look
 * without any theme, which in a mockup is not where somebody started.
 */
function markOpening() {
  if (opened) return;
  opened = true;
  const now = sameText(themeOf());
  const automatic = editor.checkpoints.list().filter((old) => old.by === 'auto' && old.name === OPENED);
  // An older one is of another opening; one that has this theme stays, whatever else has it too.
  for (const old of automatic) if (sameText(old.theme) !== now) editor.checkpoints.remove(old.id);
  if (!editor.checkpoints.current()) editor.checkpoints.add(OPENED, { by: 'auto' });
}

/** The same theme gives the same text, whatever the order of its keys. */
function sameText(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(sameText).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const group = value as Record<string, unknown>;
    return `{${Object.keys(group).sort().map((key) => `${JSON.stringify(key)}:${sameText(group[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function describe(host: MockupHost) {
  return {
    name,
    controls: editor.controls,
    presets: editor.presets,
    roleValues: editor.roleValues,
    sections: editor.sections,
    screens: host.screens(),
    devices: ['desktop', 'tablet', 'phone'],
    presentation: host.presentation(),
  };
}

/** Whether changes of the theme reach the files, and why not when they do not. */
interface Saving { saved: boolean; problem: string | null }

function run(host: MockupHost, { method, args }: MockupCall, saving: () => Saving): unknown {
  // A change is applied to the page in any case; whether it is saved is part of the answer.
  const changed = () => ({ theme: themeOf(), ...saving() });
  switch (method) {
    case 'describe': return describe(host);
    case 'getState': return { ...changed(), presentation: host.presentation() };
    case 'setState': editor.setState(args[0] as CoarThemeEditorPatch); return changed();
    case 'applyPreset': editor.applyPreset(args[0] as string); return changed();
    case 'reset': editor.reset(); return changed();
    case 'open': editor.open(args[0] as never); return null;
    case 'close': editor.close(); return null;
    case 'getPresentation': return host.presentation();
    case 'setPresentation': host.present((args[0] ?? {}) as Partial<MockupPresentation>); return host.presentation();
    case 'listCheckpoints': return { checkpoints: editor.checkpoints.list(), current: editor.checkpoints.current()?.id ?? null };
    case 'saveCheckpoint':
      return {
        ...editor.checkpoints.add((args[0] ?? undefined) as string | undefined, { by: (args[1] ?? 'agent') as CoarThemeCheckpointAuthor }),
        saved: checkpointsProblem === null,
      };
    case 'restoreCheckpoint': editor.checkpoints.restore(args[0] as string); return changed();
  }
}

async function editorMounted(): Promise<boolean> {
  for (let frame = 0; frame < 120 && !editor.isMounted(); frame++) {
    await new Promise((done) => requestAnimationFrame(done));
  }
  return editor.isMounted();
}

const reason = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

/**
 * Connects the Theme Editor of the page with the dev server: loads the saved theme, reports
 * every change somebody or a tool makes, and runs the calls of a tool. Returns what ends it.
 */
export async function connectMockup(host: MockupHost): Promise<{ stop(): void }> {
  if (!(await editorMounted())) {
    host.notice('No <CoarThemeEditor /> is mounted: the theme cannot be shown or changed.');
    return { stop() {} };
  }
  hot?.send(MOCKUP_EVENTS.hello, {});

  // A saved theme that cannot be used stays as it is on disk: nothing is written over it.
  let saving = true;
  let unsaved: string | null = null;
  /** The same for the checkpoints. */
  const unkept = () => (checkpointsProblem === null ? null
    : `Checkpoints are not saved until checkpoints.json is fixed or removed: ${checkpointsProblem}`);
  /** What the person at the page has to know: the theme first. */
  const tell = () => host.notice(unsaved ?? unkept());
  const refuse = (why: string) => {
    saving = false;
    unsaved = `The saved theme was not loaded, and changes are not saved until theme.json is fixed or removed: ${why}`;
    tell();
  };
  /** Brings the CSS file in step with a theme that was loaded, without touching theme.json. */
  const sendCss = () => hot?.send(MOCKUP_EVENTS.changed, { source: 'api', css: editor.toCss(name) } satisfies MockupChanged);
  /** Shows a saved theme; false when the editor refuses it. */
  const show = (theme: MockupTheme): boolean => {
    try {
      load(theme);
    } catch (cause) {
      refuse(reason(cause));
      return false;
    }
    current = theme;
    problem = null;
    shown = JSON.stringify(themeOf());
    saving = true;
    unsaved = null;
    tell();
    return true;
  };

  // The checkpoints of a mockup live in its folder, not in the browser: they belong to the design.
  // A static build has no folder to write to: there the editor keeps them as in any app.
  const store = {
    load: () => checkpoints,
    save: (list: CoarThemeCheckpoint[]) => {
      checkpoints = list;
      hot?.send(MOCKUP_EVENTS.checkpoints, list);
    },
  };
  if (hot) editor.checkpoints.use(store);
  tell();

  // The look without any theme: a page that opens with it came with nothing to return to.
  const bare = JSON.stringify(themeOf());
  if (problem) refuse(problem);
  else if (current && show(current)) {
    sendCss();
    if (hot && checkpointsProblem === null && shown !== bare) markOpening();
  }
  // Where nothing is saved yet, the look of the app is the start: it is not written until it changes.
  shown = JSON.stringify(themeOf());

  const stopChange = editor.onChange(({ source }) => {
    // The editor following the app, or leaving the page, is not a change of the theme.
    if (source === 'app' || !saving) return;
    const theme = themeOf();
    const text = JSON.stringify(theme);
    // Light or dark is what the page shows, not a part of the theme.
    if (text === shown) return;
    current = theme;
    shown = text;
    hot?.send(MOCKUP_EVENTS.changed, { source, theme, css: editor.toCss(name) } satisfies MockupChanged);
  });

  const onCall = (call: MockupCall) => {
    let result: MockupResult;
    try {
      if (!MOCKUP_METHODS.includes(call?.method)) throw new Error(`Unknown method "${String(call?.method)}".`);
      result = { id: call.id, ok: true, value: run(host, call, () => ({ saved: saving, problem: unsaved })) };
    } catch (cause) {
      result = {
        id: call?.id, ok: false,
        error: { message: reason(cause), issues: cause instanceof CoarThemeEditorError ? cause.issues : undefined },
      };
    }
    hot?.send(MOCKUP_EVENTS.result, result);
  };
  // The saved theme is another one: another page changed it, or somebody edited the file.
  const onFile = (file: MockupThemeFile) => {
    if (file.problem) {
      problem = file.problem;
      refuse(file.problem);
    } else if (file.theme && show(file.theme) && file.origin === 'file') {
      sendCss();
    }
  };
  // The list is another one: another page changed it, or somebody edited the file.
  const onCheckpoints = (file: MockupCheckpointsFile) => {
    if (!Array.isArray(file?.checkpoints)) return;
    const recovered = checkpointsProblem !== null && !file.problem;
    checkpointsProblem = file.problem ?? null;
    tell();
    // While the file cannot be used the page keeps the list it has; it is only not saved.
    if (checkpointsProblem !== null) return;
    // The file was removed to start over: what was set meanwhile is saved now.
    if (recovered && file.checkpoints.length === 0 && checkpoints.length > 0) {
      hot?.send(MOCKUP_EVENTS.checkpoints, checkpoints);
      return;
    }
    checkpoints = file.checkpoints as unknown as CoarThemeCheckpoint[];
    // Read again from the store: shown, and not sent back.
    editor.checkpoints.use(store);
  };
  hot?.on(MOCKUP_EVENTS.call, onCall);
  hot?.on(MOCKUP_EVENTS.themeFile, onFile);
  hot?.on(MOCKUP_EVENTS.checkpoints, onCheckpoints);

  return {
    stop() {
      stopChange();
      hot?.off(MOCKUP_EVENTS.call, onCall);
      hot?.off(MOCKUP_EVENTS.themeFile, onFile);
      hot?.off(MOCKUP_EVENTS.checkpoints, onCheckpoints);
    },
  };
}
