import { effectScope, nextTick, watch, type EffectScope, type Ref } from 'vue';
import { COLOR_STEPS } from '../../theme/palette-inputs';
import type { CoarRoleTheme } from '../../theme/role-theme';
import {
  THEME_CONTROLS, THEME_INPUTS, type CoarThemeControl, type CoarThemeControlId, type CoarThemeInput, type CoarThemeInputLevel,
} from './theme-controls';
import {
  addCheckpoint, checkpointItems, checkpointList, findCheckpoint, onCheckpointsChange, removeCheckpoint, renameCheckpoint,
  replaceCheckpoints, themeText, useCheckpointStore,
  type CoarThemeCheckpoint as Checkpoint, type CoarThemeCheckpointAuthor, type CoarThemeCheckpointStore,
} from './theme-editor-checkpoints';
import {
  appControlState, CONTROL_KEYS, CONTROL_REFS, DEFAULTS, FORMER_SECTIONS, PANEL_SECTIONS, PRESETS, ROLE_VALUE_GROUPS, SEMANTIC_PALETTES,
  SEMANTIC_STEPS, appOwnsScheme, appWrites, applyPreset as loadPreset, applyTokens, darkPaletteOverrides, darkSemanticOverrides, editedRoleTheme,
  editorMounted, fieldPaddingXEnabled, isDark, isOpen, paletteOverrides, panelRequest, presetId, readControls,
  reset as resetEditor, roleOverrides, schemeColorOverrides, semanticOverrides, themeFileCss,
  type FormerPanelSection, type PaletteKey, type PanelSection, type SemanticOverride, type ThemeControls,
} from './theme-editor-state';
import type { StepOverride } from './CoarPaletteEditor.vue';
import type { SchemeValues, ThemeScheme } from './scheme-values';
import { cleanFontFamily } from './font-preview';

export type {
  CoarThemeControl, CoarThemeControlId, CoarThemeInput, CoarThemeInputLevel, FormerPanelSection, PaletteKey, PanelSection,
  SemanticOverride, StepOverride, ThemeScheme,
};
export type { CoarThemeCheckpointAuthor, CoarThemeCheckpointStore };

/** The values of the controls; `fieldPaddingX: null` leaves every field its own padding. */
export type CoarThemeControlValues = Omit<ThemeControls, 'fieldPaddingX'> & { fieldPaddingX: number | null };

/** Everything the editor holds, as plain data: what `getState` returns and `setState` takes. */
export interface CoarThemeEditorState {
  /** The preset loaded last; null while the editor shows the theme the app has. */
  preset: string | null;
  /** The scheme the editor shows and edits. */
  scheme: ThemeScheme;
  controls: CoarThemeControlValues;
  /** Lightness and chroma of single palette steps, per scheme, palette and step. */
  palette: Record<ThemeScheme, Partial<Record<PaletteKey, Record<number, StepOverride>>>>;
  /** Semantic roles moved to another palette step, per scheme and token. */
  semantic: Record<ThemeScheme, Record<string, SemanticOverride>>;
  /**
   * Colours set for one scheme, as `#rrggbb`: a dark base (`--coar-theme-accent`: `{ dark }`; the
   * light base is the control) and the text on a fill (`--coar-text-on-accent`: `{ light, dark }`).
   */
  schemeColors: Record<string, SchemeValues<string>>;
  /** Single values of the loaded theme that were changed (sizes, weights, neutral colours), by token. */
  roleValues: Record<string, string>;
}

/** A theme as it is kept: the state of the editor without the scheme it happens to show. */
export type CoarThemeEditorTheme = Omit<CoarThemeEditorState, 'scheme'>;

/** A named theme to return to. */
export type CoarThemeCheckpoint = Checkpoint<CoarThemeEditorTheme>;

/** The checkpoints of the editor: the list of the panel's Checkpoints tab. */
export interface CoarThemeEditorCheckpoints {
  /** The list as the panel shows it, newest first. Reactive, and frozen: change a checkpoint through the functions here. */
  readonly items: Readonly<Ref<readonly CoarThemeCheckpoint[]>>;
  /** A copy of the list. */
  list(): CoarThemeCheckpoint[];
  /** Sets a checkpoint of the theme as it is now. Without a name it is "Checkpoint <n>". */
  add(name?: string, options?: { by?: CoarThemeCheckpointAuthor }): CoarThemeCheckpoint;
  /** Shows the theme of a checkpoint again. */
  restore(id: string): CoarThemeEditorState;
  rename(id: string, name: string): void;
  remove(id: string): void;
  /** Takes a whole list, such as one read from a file. */
  replace(checkpoints: CoarThemeCheckpoint[]): void;
  /** The checkpoint whose theme is the one shown, if there is one. */
  current(): CoarThemeCheckpoint | null;
  /**
   * Keeps the checkpoints in another place than the browser's local storage; null keeps them for the page only.
   * A store answers at once: one that reads a file hands out what it has and takes the file's list with `replace`.
   */
  use(store: CoarThemeCheckpointStore | null): void;
  /** Calls the listener with the list after every change of it. Returns the function that stops it. */
  onChange(listener: (checkpoints: CoarThemeCheckpoint[]) => void): () => void;
}

/** What `setState` takes: only what is named changes. */
export interface CoarThemeEditorPatch {
  /**
   * Loaded first: a preset replaces every value and removes every override.
   * null removes what the editor changed, as `reset` does.
   */
  preset?: string | null;
  scheme?: ThemeScheme;
  /** Single controls; the others keep their value. */
  controls?: Partial<CoarThemeControlValues>;
  /** Replaces the palette overrides of each scheme that is named. */
  palette?: Partial<CoarThemeEditorState['palette']>;
  /** Replaces the semantic overrides of each scheme that is named. */
  semantic?: Partial<CoarThemeEditorState['semantic']>;
  /** Replaces the scheme colours. */
  schemeColors?: CoarThemeEditorState['schemeColors'];
  /** Replaces the changed values of the loaded theme. */
  roleValues?: CoarThemeEditorState['roleValues'];
}

export interface CoarThemeEditorIssue {
  /** Where in the patch, such as `controls.accent`. */
  path: string;
  message: string;
}

/** Thrown by `setState` for a patch it does not apply; nothing of the patch was applied. */
export class CoarThemeEditorError extends Error {
  constructor(message: string, readonly issues: CoarThemeEditorIssue[] = []) {
    super(issues.length ? `${message}: ${issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')}` : message);
    this.name = 'CoarThemeEditorError';
  }
}

export interface CoarThemeEditorChange {
  /**
   * `api`: this controller changed the theme. `user`: somebody did, in the panel.
   * `app`: neither, the editor followed the app (its light or dark, mounting, unmounting).
   */
  source: 'user' | 'api' | 'app';
  state: CoarThemeEditorState;
}

export interface CoarThemeEditorPresetInfo {
  id: string;
  label: string;
  description: string;
  controls: CoarThemeControlValues;
}

export interface CoarThemeEditorController {
  /** The controls as data: type, range or options, default, tokens. */
  readonly controls: readonly CoarThemeControl[];
  /**
   * Everything of a theme that is set by name, as one list: the controls, the values of the loaded
   * theme and the colour roles. `source` names the part of a patch that takes each one.
   */
  readonly inputs: readonly CoarThemeInput[];
  readonly presets: readonly CoarThemeEditorPresetInfo[];
  /** The single values of the loaded theme that can be set; `inputs` has them too, with where the panel shows each. */
  readonly roleValues: typeof ROLE_VALUE_GROUPS;
  readonly sections: readonly PanelSection[];
  /** Whether a CoarThemeEditor is mounted. Without one, only the reading members work. */
  isMounted(): boolean;
  getState(): CoarThemeEditorState;
  /** Applies a patch as a whole, or throws a `CoarThemeEditorError` and applies nothing. */
  setState(patch: CoarThemeEditorPatch): CoarThemeEditorState;
  /** The theme as it is kept: the state without the scheme. */
  getTheme(): CoarThemeEditorTheme;
  /** Shows a kept theme as a whole: what it does not name returns to its preset. */
  setTheme(theme: CoarThemeEditorTheme): CoarThemeEditorState;
  /** The named themes to return to. */
  readonly checkpoints: CoarThemeEditorCheckpoints;
  applyPreset(id: string): CoarThemeEditorState;
  /** The starting point: removes everything the editor changed, so the page shows its own tokens again. */
  reset(): CoarThemeEditorState;
  setScheme(scheme: ThemeScheme): void;
  /** The complete theme as edited, for `serializeRoleTheme`. */
  toRoleTheme(): CoarRoleTheme;
  /** The file "Download CSS" writes: the theme for the class `coar-theme--<name>`. */
  toCss(name?: string): string;
  /** Calls the listener after every change, once per tick. Returns the function that stops it. */
  onChange(listener: (change: CoarThemeEditorChange) => void): () => void;
  /** Opens the panel, at a section when one is named. A section the panel had before leads to where its controls are now. */
  open(section?: PanelSection | FormerPanelSection): void;
  close(): void;
  isOpen(): boolean;
}

// ── Reading ───────────────────────────────────────────────────
const SCHEMES = ['light', 'dark'] as const;
const PALETTE_KEYS: PaletteKey[] = ['accent', 'error', 'success', 'warning', 'info'];
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function controlValues(values: ThemeControls, paddingEnabled: boolean): CoarThemeControlValues {
  return { ...values, fieldPaddingX: paddingEnabled ? values.fieldPaddingX : null };
}

function paletteOf(store: Record<PaletteKey, Record<number, StepOverride>>) {
  return Object.fromEntries(Object.entries(store).filter(([, steps]) => Object.keys(steps).length > 0));
}

function getState(): CoarThemeEditorState {
  return plain({
    preset: presetId.value,
    scheme: isDark.value ? 'dark' : 'light',
    controls: controlValues(readControls(), fieldPaddingXEnabled.value),
    palette: { light: paletteOf(paletteOverrides), dark: paletteOf(darkPaletteOverrides) },
    semantic: { light: semanticOverrides, dark: darkSemanticOverrides },
    schemeColors: schemeColorOverrides,
    roleValues: roleOverrides,
  });
}

function getTheme(): CoarThemeEditorTheme {
  const theme: Partial<CoarThemeEditorState> = getState();
  delete theme.scheme;
  return theme as CoarThemeEditorTheme;
}

/** A kept theme as a patch that leaves nothing of the theme before it. */
function wholeTheme(theme: CoarThemeEditorTheme): CoarThemeEditorPatch {
  const empty: CoarThemeEditorPatch = {
    preset: null, palette: { light: {}, dark: {} }, semantic: { light: {}, dark: {} }, schemeColors: {}, roleValues: {},
  };
  return { ...empty, ...plain(theme) };
}

// ── Checking a patch ──────────────────────────────────────────
const CONTROL_BY_ID = new Map(THEME_CONTROLS.map((control) => [control.id, control]));
const inputIds = (source: CoarThemeInput['source']) =>
  new Set(THEME_INPUTS.filter((input) => input.source === source).map((input) => input.id));
const SEMANTIC_TOKENS = inputIds('semantic');
const ROLE_VALUE_TOKENS = inputIds('roleValues');
const SCHEME_COLOR_TOKEN = new RegExp(`^--coar-(theme|text-on)-(${PALETTE_KEYS.join('|')})$`);
const HEX = /^#[\da-f]{6}$/i;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A value is written into a stylesheet. It must stay inside its declaration: nothing that
 * ends it, opens a rule, a comment or a string it does not close, or fetches a resource.
 */
function cssValue(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > 200) return false;
  // eslint-disable-next-line no-control-regex
  if (/[;{}<>\\"'\u0000-\u001f\u007f]|\/\*|url\(/i.test(value)) return false;
  let depth = 0;
  for (const char of value) {
    if (char === '(') depth += 1;
    else if (char === ')' && --depth < 0) return false;
  }
  return depth === 0;
}

function checkControl(control: CoarThemeControl, value: unknown): string | null {
  // What the editor holds is never a fault, also where it read it from an app whose own
  // tokens lie outside the panel's ranges: a state always loads where it was read.
  if (value === controlValues(readControls(), fieldPaddingXEnabled.value)[control.id]) return null;
  // Nor is what the page itself has: a checkpoint set on it shows again after a preset was tried.
  const app = appControlState();
  if (value === controlValues(app.controls, app.fieldPaddingX)[control.id]) return null;
  if (value === null) return control.nullable ? null : 'null is not a value of this control';
  switch (control.type) {
    case 'color':
      return typeof value === 'string' && HEX.test(value) ? null : 'expected a colour as #rrggbb';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) && value >= control.min! && value <= control.max!
        ? null
        : `expected a number from ${control.min} to ${control.max}`;
    case 'select':
      return control.options!.some((option) => option.value === value)
        ? null
        : `expected one of ${control.options!.map((option) => JSON.stringify(option.value)).join(', ')}`;
    case 'font':
      return typeof value === 'string' && value !== '' && cleanFontFamily(value) === value
        ? null
        : 'expected one font family name: letters, digits, spaces, _ and -, at most 60 characters';
  }
}

function checkPatch(patch: CoarThemeEditorPatch): CoarThemeEditorIssue[] {
  const issues: CoarThemeEditorIssue[] = [];
  const issue = (path: string, message: string) => issues.push({ path, message });
  const known = ['preset', 'scheme', 'controls', 'palette', 'semantic', 'schemeColors', 'roleValues'];
  if (!isObject(patch)) return [{ path: '', message: 'expected an object' }];
  for (const key of Object.keys(patch)) if (!known.includes(key)) issue(key, 'not a part of the state');

  if (patch.preset !== undefined && patch.preset !== null && !PRESETS.some((preset) => preset.id === patch.preset)) {
    issue('preset', `expected one of ${PRESETS.map((preset) => preset.id).join(', ')}`);
  }
  if (patch.scheme !== undefined && !SCHEMES.includes(patch.scheme as ThemeScheme)) issue('scheme', 'expected light or dark');

  const bySchemes = (name: 'palette' | 'semantic', each: (path: string, value: Record<string, unknown>) => void) => {
    const part = patch[name];
    if (part === undefined) return;
    if (!isObject(part)) return issue(name, 'expected an object with light and/or dark');
    for (const [scheme, value] of Object.entries(part)) {
      if (!SCHEMES.includes(scheme as ThemeScheme)) issue(`${name}.${scheme}`, 'expected light or dark');
      else if (!isObject(value)) issue(`${name}.${scheme}`, 'expected an object');
      else each(`${name}.${scheme}`, value);
    }
  };

  if (patch.controls !== undefined) {
    if (!isObject(patch.controls)) issue('controls', 'expected an object');
    else for (const [id, value] of Object.entries(patch.controls)) {
      const control = CONTROL_BY_ID.get(id as CoarThemeControlId);
      const message = control ? checkControl(control, value) : 'not a control';
      if (message) issue(`controls.${id}`, message);
    }
  }
  bySchemes('palette', (path, palettes) => {
    for (const [key, steps] of Object.entries(palettes)) {
      if (!PALETTE_KEYS.includes(key as PaletteKey)) issue(`${path}.${key}`, `expected one of ${PALETTE_KEYS.join(', ')}`);
      else if (!isObject(steps)) issue(`${path}.${key}`, 'expected an object of steps');
      else for (const [step, curve] of Object.entries(steps)) {
        const at = `${path}.${key}.${step}`;
        const { l, c } = (isObject(curve) ? curve : {}) as Partial<StepOverride>;
        if (!COLOR_STEPS.map(String).includes(step)) issue(at, `expected a step of ${COLOR_STEPS.join(', ')}`);
        else if (typeof l !== 'number' || !(l >= 0 && l <= 1)) issue(at, 'expected l (oklch lightness) from 0 to 1');
        else if (typeof c !== 'number' || !(c >= 0 && c <= 0.4)) issue(at, 'expected c (oklch chroma) from 0 to 0.4');
      }
    }
  });
  bySchemes('semantic', (path, roles) => {
    for (const [token, value] of Object.entries(roles)) {
      const at = `${path}.${token}`;
      const { palette, step } = (isObject(value) ? value : {}) as Partial<SemanticOverride>;
      if (!SEMANTIC_TOKENS.has(token)) issue(at, 'not a semantic role of the editor');
      else if (!SEMANTIC_PALETTES.includes(palette!)) issue(at, `expected palette as one of ${SEMANTIC_PALETTES.join(', ')}`);
      else if (!SEMANTIC_STEPS.includes(step!)) issue(at, `expected step as one of ${SEMANTIC_STEPS.join(', ')}`);
    }
  });
  if (patch.schemeColors !== undefined) {
    if (!isObject(patch.schemeColors)) issue('schemeColors', 'expected an object');
    else for (const [token, channels] of Object.entries(patch.schemeColors)) {
      const at = `schemeColors.${token}`;
      if (!SCHEME_COLOR_TOKEN.test(token)) issue(at, 'expected --coar-theme-<colour> or --coar-text-on-<colour>');
      else if (!isObject(channels)) issue(at, 'expected an object with light and/or dark');
      else for (const [scheme, value] of Object.entries(channels)) {
        if (!SCHEMES.includes(scheme as ThemeScheme)) issue(`${at}.${scheme}`, 'expected light or dark');
        else if (scheme === 'light' && token.startsWith('--coar-theme-')) issue(`${at}.light`, 'the light base colour is the control of the same name');
        else if (typeof value !== 'string' || !HEX.test(value)) issue(`${at}.${scheme}`, 'expected a colour as #rrggbb');
      }
    }
  }
  if (patch.roleValues !== undefined) {
    if (!isObject(patch.roleValues)) issue('roleValues', 'expected an object');
    else for (const [token, value] of Object.entries(patch.roleValues)) {
      if (!ROLE_VALUE_TOKENS.has(token)) issue(`roleValues.${token}`, 'not a value the editor offers');
      else if (!cssValue(value)) issue(`roleValues.${token}`, 'expected a CSS value');
    }
  }
  return issues;
}

// ── Writing ───────────────────────────────────────────────────
function replace<T>(store: Record<string, T>, values: Record<string, T>) {
  for (const key of Object.keys(store)) delete store[key];
  Object.assign(store, plain(values));
}

function requireEditor() {
  if (!editorMounted.value) {
    throw new CoarThemeEditorError('No CoarThemeEditor is mounted: there is no live theme to change');
  }
}

function presetOf(id: string) {
  const preset = PRESETS.find((candidate) => candidate.id === id);
  if (!preset) throw new CoarThemeEditorError('Unknown preset', [{ path: 'preset', message: `expected one of ${PRESETS.map((p) => p.id).join(', ')}` }]);
  return preset;
}

function write(patch: CoarThemeEditorPatch) {
  if (patch.preset === null) resetEditor();
  else if (patch.preset !== undefined) loadPreset(presetOf(patch.preset));
  if (patch.scheme !== undefined) isDark.value = patch.scheme === 'dark';
  for (const [id, value] of Object.entries(patch.controls ?? {})) {
    if (id === 'fieldPaddingX') {
      fieldPaddingXEnabled.value = value !== null;
      if (value === null) continue;
    }
    // Through the ref, as the panel does: a font named here gets its preview too.
    (CONTROL_REFS[id as CoarThemeControlId] as { value: unknown }).value = value;
  }
  for (const scheme of SCHEMES) {
    const palette = patch.palette?.[scheme];
    const store = scheme === 'dark' ? darkPaletteOverrides : paletteOverrides;
    if (palette) for (const key of PALETTE_KEYS) store[key] = plain(palette[key] ?? {});
    const semantic = patch.semantic?.[scheme];
    if (semantic) replace(scheme === 'dark' ? darkSemanticOverrides : semanticOverrides, semantic);
  }
  if (patch.schemeColors) replace(schemeColorOverrides, patch.schemeColors);
  if (patch.roleValues) replace(roleOverrides, patch.roleValues);
  applyTokens();
}

// ── Listening ─────────────────────────────────────────────────
const listeners = new Set<(change: CoarThemeEditorChange) => void>();
let scope: EffectScope | null = null;
/** Depth of controller writes: a change seen meanwhile is the controller's own. */
let writing = 0;
type Source = CoarThemeEditorChange['source'];
/** In one tick the edit of a person outweighs the controller's, and that the app's. */
const WEIGHT: Record<Source, number> = { app: 0, api: 1, user: 2 };
let pending: Source | null = null;
/** The state the listeners know, to say nothing where a write changed nothing. */
let known = '';

function noticed() {
  const source: Source = writing > 0 ? 'api' : appWrites.depth > 0 ? 'app' : 'user';
  // One notification per tick.
  if (pending === null) {
    void nextTick(() => {
      const change: CoarThemeEditorChange = { source: pending!, state: getState() };
      pending = null;
      const state = JSON.stringify(change.state);
      if (state === known) return;
      known = state;
      for (const listener of [...listeners]) listener(change);
    });
    pending = source;
  } else if (WEIGHT[source] > WEIGHT[pending]) {
    pending = source;
  }
}

function listen() {
  known = JSON.stringify(getState());
  scope = effectScope(true);
  scope.run(() => {
    const sync = { flush: 'sync' as const };
    watch([...CONTROL_KEYS.map((key) => CONTROL_REFS[key]), fieldPaddingXEnabled, isDark, presetId], noticed, sync);
    watch(
      [paletteOverrides, darkPaletteOverrides, semanticOverrides, darkSemanticOverrides, schemeColorOverrides, roleOverrides],
      noticed, { ...sync, deep: true },
    );
  });
}

function asApi<T>(change: () => T): T {
  writing += 1;
  try {
    return change();
  } finally {
    writing -= 1;
  }
}

function apply(patch: CoarThemeEditorPatch, by: 'api' | 'user'): CoarThemeEditorState {
  requireEditor();
  const issues = checkPatch(patch);
  if (issues.length) throw new CoarThemeEditorError('The patch was not applied', issues);
  if (patch.scheme !== undefined) schemeOwned(patch.scheme);
  if (by === 'api') asApi(() => write(patch));
  else write(patch);
  return getState();
}

/** Sets a checkpoint of the theme now; from the panel it is a person's, through the controller the caller says whose. */
export function setCheckpoint(name: string | undefined, by: CoarThemeCheckpointAuthor = 'user'): CoarThemeCheckpoint {
  requireEditor();
  return addCheckpoint(getTheme(), name, by) as unknown as CoarThemeCheckpoint;
}

/** Shows a checkpoint again. `user`: somebody chose it in the panel. */
export function restoreCheckpoint(id: string, by: 'api' | 'user' = 'api'): CoarThemeEditorState {
  const checkpoint = findCheckpoint(id);
  if (!checkpoint) throw new CoarThemeEditorError(`There is no checkpoint "${id}"`);
  return apply(wholeTheme(checkpoint.theme as unknown as CoarThemeEditorTheme), by);
}

/** The checkpoint whose theme is the one shown. */
export function currentCheckpoint(): CoarThemeCheckpoint | null {
  const now = themeText(getTheme());
  return (checkpointItems().value.find((checkpoint) => themeText(checkpoint.theme) === now) ?? null) as CoarThemeCheckpoint | null;
}

const failing = <T>(run: () => T): T => {
  try {
    return run();
  } catch (error) {
    if (error instanceof CoarThemeEditorError) throw error;
    throw new CoarThemeEditorError(error instanceof Error ? error.message : String(error));
  }
};

const checkpoints: CoarThemeEditorCheckpoints = {
  get items() { return checkpointItems() as Readonly<Ref<readonly CoarThemeCheckpoint[]>>; },
  list: () => checkpointList() as unknown as CoarThemeCheckpoint[],
  add: (name, options) => failing(() => setCheckpoint(name, options?.by ?? 'user')),
  restore: (id) => restoreCheckpoint(id, 'api'),
  rename: (id, name) => failing(() => renameCheckpoint(id, name)),
  remove: (id) => failing(() => removeCheckpoint(id)),
  replace: (list) => failing(() => replaceCheckpoints(list)),
  current: () => plain(currentCheckpoint()),
  use: (store) => failing(() => useCheckpointStore(store)),
  onChange: (listener) => onCheckpointsChange(listener as never),
};

const controller: CoarThemeEditorController = {
  controls: THEME_CONTROLS,
  inputs: THEME_INPUTS,
  presets: PRESETS.map(({ id, label, description, values }) => ({
    id, label, description,
    controls: controlValues(values, values.fieldPaddingX !== DEFAULTS.fieldPaddingX),
  })),
  roleValues: ROLE_VALUE_GROUPS,
  sections: PANEL_SECTIONS,
  isMounted: () => editorMounted.value,
  getState,
  setState: (patch) => apply(patch, 'api'),
  getTheme,
  setTheme(theme) {
    if (typeof theme !== 'object' || theme === null || Array.isArray(theme)) {
      throw new CoarThemeEditorError('A theme is an object, as getTheme gives it');
    }
    return apply(wholeTheme(theme), 'api');
  },
  checkpoints,
  applyPreset(id) {
    requireEditor();
    const preset = presetOf(id);
    asApi(() => loadPreset(preset));
    return getState();
  },
  reset() {
    requireEditor();
    asApi(resetEditor);
    return getState();
  },
  setScheme(scheme) {
    requireEditor();
    if (!SCHEMES.includes(scheme)) throw new CoarThemeEditorError('Unknown scheme', [{ path: 'scheme', message: 'expected light or dark' }]);
    schemeOwned(scheme);
    asApi(() => { isDark.value = scheme === 'dark'; });
  },
  toRoleTheme: () => plain(editedRoleTheme()),
  toCss(name = 'custom') {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
      throw new CoarThemeEditorError('A theme name is lower-case letters, digits and single hyphens');
    }
    return themeFileCss(name);
  },
  onChange(listener) {
    listeners.add(listener);
    if (!scope) listen();
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        scope?.stop();
        scope = null;
      }
    };
  },
  open(section) {
    requireEditor();
    const shown = section !== undefined && Object.hasOwn(FORMER_SECTIONS, section)
      ? FORMER_SECTIONS[section as FormerPanelSection]
      : section as PanelSection | undefined;
    if (shown !== undefined && !PANEL_SECTIONS.includes(shown)) {
      throw new CoarThemeEditorError(`Unknown section; expected one of ${PANEL_SECTIONS.join(', ')}`);
    }
    panelRequest.value = { open: true, section: shown };
  },
  close() {
    requireEditor();
    panelRequest.value = { open: false };
  },
  isOpen: () => isOpen.value,
};

/** With `hideDarkToggle` the app owns light and dark: the editor follows it and cannot switch. */
function schemeOwned(scheme: ThemeScheme) {
  if (appOwnsScheme() && (scheme === 'dark') !== isDark.value) {
    throw new CoarThemeEditorError('The app owns light and dark (hideDarkToggle): switch its dark-mode class instead');
  }
}

/**
 * Reads and drives the Theme Editor of the page from code: the same state the panel
 * edits, as plain data. There is one editor per document, so there is one controller.
 */
export function useThemeEditorController(): CoarThemeEditorController {
  return controller;
}
