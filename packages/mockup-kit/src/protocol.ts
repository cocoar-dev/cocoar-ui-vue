/** What the page and the dev server say to each other, over Vite's own socket. */
export const MOCKUP_EVENTS = {
  /** Page to server: this page is a mockup. */
  hello: 'cocoar-mockup:hello',
  /** Page to server: the theme changed. */
  changed: 'cocoar-mockup:changed',
  /** Server to page: run a method; the page answers with `result`. */
  call: 'cocoar-mockup:call',
  result: 'cocoar-mockup:result',
  /** Server to page: the saved theme is another one now (another page changed it, or the file was edited). */
  themeFile: 'cocoar-mockup:theme-file',
  /** Page to server: the list of checkpoints changed. Server to page: the saved list is another one now (`MockupCheckpointsFile`). */
  checkpoints: 'cocoar-mockup:checkpoints',
} as const;

/** The module the plugin serves to the page. */
export const VIRTUAL_ID = 'virtual:cocoar-mockup';

/** Where a tool reaches the dev server; every request carries the token of `bridge.json`. */
export const HTTP_PREFIX = '/__cocoar-mockup';
export const TOKEN_HEADER = 'x-cocoar-mockup-token';

/** The methods a tool may call on the page. Nothing else is run. */
export const MOCKUP_METHODS = [
  'describe', 'getState', 'setState', 'applyPreset', 'reset', 'open', 'close',
  'getPresentation', 'setPresentation',
  'listCheckpoints', 'saveCheckpoint', 'restoreCheckpoint',
] as const;
export type MockupMethod = (typeof MOCKUP_METHODS)[number];

export type MockupDevice = 'desktop' | 'tablet' | 'phone';

/** What the shell shows: which screen, on which device, in which scheme. */
export interface MockupPresentation {
  screen: string;
  device: MockupDevice;
  scheme: 'light' | 'dark';
}

/** The theme as the kit keeps it in `theme.json`: the state of the editor without the scheme it shows. */
export type MockupTheme = Record<string, unknown>;

/** A named theme to return to, as the Theme Editor keeps it; the kit keeps the list in `checkpoints.json`. */
export interface MockupCheckpoint {
  id: string;
  name: string;
  createdAt: string;
  by: 'user' | 'agent' | 'auto';
  theme: MockupTheme;
}

export interface MockupCheckpointsFile {
  /** The saved checkpoints; empty when there are none or the file cannot be used. */
  checkpoints: MockupCheckpoint[];
  /** Why the file cannot be used, or null. */
  problem: string | null;
}

export interface MockupChanged {
  source: 'user' | 'api';
  /** The theme to save. Left out when the page only brings the CSS file in step with a theme it loaded. */
  theme?: MockupTheme;
  /** The theme as the CSS file an app loads. */
  css: string;
}

export interface MockupSaved {
  /** The saved theme; null when there is none or it cannot be read. */
  theme: MockupTheme | null;
  /** Why the file cannot be used, or null. */
  problem: string | null;
}

export interface MockupThemeFile extends MockupSaved {
  /** `page`: another page changed the theme. `file`: somebody edited the file. */
  origin: 'page' | 'file';
}

export interface MockupCall {
  id: string;
  method: MockupMethod;
  args: unknown[];
}

export interface MockupError {
  message: string;
  /** The faults of a refused theme patch, by place. */
  issues?: { path: string; message: string }[];
}

export interface MockupResult {
  id: string;
  ok: boolean;
  value?: unknown;
  error?: MockupError;
}
