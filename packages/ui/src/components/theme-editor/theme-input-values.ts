import type { CoarThemeControlId, CoarThemeInput } from './theme-controls';
import {
  CONTROL_REFS, DEFAULTS, SEMANTIC_GROUPS, baseline, fieldPaddingX, fieldPaddingXEnabled, paletteOverridesFor, resetRoleValue,
  resetSemantic, roleOverrides, schemeColorOverrides, semanticOverridesFor, setSchemeColor,
  type PaletteKey, type SemanticEntry, type SemanticOverride,
} from './theme-editor-state';
import type { ThemeScheme } from './scheme-values';

// What the panel asks of any input, wherever its value is kept: whether it differs from the
// preset, and how to bring it back.

const SCHEMES: ThemeScheme[] = ['light', 'dark'];
const BASE_COLORS = new Set<string>(['accent', 'success', 'error', 'warning', 'info']);
const SEMANTIC_ENTRY = new Map(SEMANTIC_GROUPS.flatMap((group) => group.entries.map((entry): [string, SemanticEntry] => [entry.token, entry])));

/** The entry of a colour role, for `setSemantic`. */
export const semanticEntry = (input: CoarThemeInput): SemanticEntry => SEMANTIC_ENTRY.get(input.id)!;

/** The palette step a colour role takes in a scheme: the one set, or the one of the theme. */
export function semanticValue(input: CoarThemeInput, scheme: ThemeScheme): SemanticOverride {
  const entry = semanticEntry(input);
  return semanticOverridesFor(scheme)[input.id] ?? { palette: entry.defaultPalette, step: entry.defaultStep };
}

/** Whether the preset has the field padding on: a preset that leaves fields their own padding has the default in its place. */
const presetPadding = () => baseline.value.fieldPaddingX !== DEFAULTS.fieldPaddingX;

/** The colours of one scheme that belong to a base colour: its dark base and the text on it. */
const schemeTokens = (key: string) => [`--coar-theme-${key}`, `--coar-text-on-${key}`];

/**
 * Whether an input differs from the preset. A colour role is edited per scheme, so it counts for
 * the scheme shown; a base colour counts with its dark base, its text colours and its palette.
 */
export function inputChanged(input: CoarThemeInput, scheme: ThemeScheme): boolean {
  if (input.source === 'roleValues') return input.id in roleOverrides;
  if (input.source === 'semantic') return input.id in semanticOverridesFor(scheme);
  const id = input.id as CoarThemeControlId;
  if (id === 'fieldPaddingX') {
    return fieldPaddingXEnabled.value !== presetPadding()
      || (fieldPaddingXEnabled.value && fieldPaddingX.value !== baseline.value.fieldPaddingX);
  }
  if (CONTROL_REFS[id].value !== baseline.value[id]) return true;
  if (!BASE_COLORS.has(id)) return false;
  return schemeTokens(id).some((token) => Object.keys(schemeColorOverrides[token] ?? {}).length > 0)
    || SCHEMES.some((each) => Object.keys(paletteOverridesFor(each)[id as PaletteKey] ?? {}).length > 0);
}

/** Brings an input back to the preset. */
export function resetInput(input: CoarThemeInput, scheme: ThemeScheme) {
  if (input.source === 'roleValues') return resetRoleValue(input.id);
  if (input.source === 'semantic') return resetSemantic(input.id, scheme);
  const id = input.id as CoarThemeControlId;
  (CONTROL_REFS[id] as { value: unknown }).value = baseline.value[id];
  if (id === 'fieldPaddingX') fieldPaddingXEnabled.value = presetPadding();
  if (!BASE_COLORS.has(id)) return;
  for (const token of schemeTokens(id)) for (const each of SCHEMES) setSchemeColor(token, each, undefined);
  for (const each of SCHEMES) paletteOverridesFor(each)[id as PaletteKey] = {};
}

const STEP = /^var\(--coar-(spacing|radius|color-[a-z]+)-([a-z0-9]+)\)$/;
const NAMED = /^(spacing|radius) ([a-z0-9]+)$/i;

/** A value of a theme as somebody reads it: the step of a scale by its name, anything else as it is. */
export function readableValue(value: string): string {
  const step = value.match(STEP);
  if (!step) return value === 'initial' ? '' : value;
  const scale = step[1].replace(/^color-/, '');
  return `${scale[0].toUpperCase()}${scale.slice(1)} ${step[2].toUpperCase()}`;
}

/** What somebody typed, as the CSS value it stands for: the name of a step, a bare number of pixels, or CSS. */
export function typedValue(text: string, format: CoarThemeInput['format']): string {
  const value = text.trim();
  const named = value.match(NAMED);
  if (named) return `var(--coar-${named[1].toLowerCase()}-${named[2].toLowerCase()})`;
  return format === 'length' && /^-?[\d.]+$/.test(value) ? `${value}px` : value;
}
