import { CoarThemeEditorError, useThemeEditorController, type CoarThemeEditorPatch } from '@cocoar/vue-ui/theme-editor';
import { hot, name, problem as savedProblem, theme as savedTheme } from 'virtual:cocoar-mockup';
import {
  MOCKUP_EVENTS, MOCKUP_METHODS, type MockupCall, type MockupChanged, type MockupPresentation, type MockupResult,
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

/** The state of the editor as the kit saves it: without the scheme it happens to show. */
function themeOf(): MockupTheme {
  const theme: MockupTheme = { ...editor.getState() };
  delete theme.scheme;
  return theme;
}

/** Loads a saved theme as a whole: what it does not name returns to the preset. */
function load(theme: MockupTheme) {
  editor.setState({
    preset: null, palette: { light: {}, dark: {} }, semantic: { light: {}, dark: {} }, schemeColors: {}, roleValues: {},
    ...theme,
  } as CoarThemeEditorPatch);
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
  const refuse = (why: string) => {
    saving = false;
    unsaved = `The saved theme was not loaded, and changes are not saved until theme.json is fixed or removed: ${why}`;
    host.notice(unsaved);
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
    host.notice(null);
    return true;
  };

  if (problem) refuse(problem);
  else if (current && show(current)) sendCss();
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
  hot?.on(MOCKUP_EVENTS.call, onCall);
  hot?.on(MOCKUP_EVENTS.themeFile, onFile);

  return {
    stop() {
      stopChange();
      hot?.off(MOCKUP_EVENTS.call, onCall);
      hot?.off(MOCKUP_EVENTS.themeFile, onFile);
    },
  };
}
