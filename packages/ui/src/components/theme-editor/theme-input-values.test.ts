import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { THEME_INPUTS } from './theme-controls';
import {
  PRESETS, accent, applyPreset, cleanupThemeEditorState, fieldPaddingX, fieldPaddingXEnabled, initThemeEditorState, paletteOverridesFor,
  radiusM, roleOverrides, schemeColorOverrides, semanticOverridesFor, setRoleValue, setSchemeColor, setSemantic,
} from './theme-editor-state';
import { inputChanged, readableValue, resetInput, semanticEntry, semanticValue, typedValue } from './theme-input-values';

const input = (id: string) => THEME_INPUTS.find((entry) => entry.id === id)!;
const changed = (scheme: 'light' | 'dark' = 'light') => THEME_INPUTS.filter((entry) => inputChanged(entry, scheme)).map((entry) => entry.id);

beforeEach(() => {
  applyPreset(PRESETS[0]);
  cleanupThemeEditorState();
  initThemeEditorState(false);
});
afterEach(() => {
  cleanupThemeEditorState();
  document.documentElement.className = '';
});

describe('whether an input differs from the preset, and bringing it back', () => {
  it('nothing differs after a preset was loaded, whichever it is', () => {
    for (const preset of PRESETS) {
      applyPreset(preset);
      expect(changed(), preset.id).toEqual([]);
      expect(changed('dark'), preset.id).toEqual([]);
    }
  });

  it('a control', () => {
    applyPreset(PRESETS.find((preset) => preset.id === 'saas')!);
    const before = radiusM.value;
    radiusM.value = before + 3;
    expect(changed()).toEqual(['radiusM']);
    resetInput(input('radiusM'), 'light');
    // Back to the preset that is loaded, not to the default of the library.
    expect(radiusM.value).toBe(before);
    expect(changed()).toEqual([]);
  });

  it('the field padding, which a preset has on or off', () => {
    expect(fieldPaddingXEnabled.value).toBe(false);
    fieldPaddingXEnabled.value = true;
    expect(changed()).toEqual(['fieldPaddingX']);
    resetInput(input('fieldPaddingX'), 'light');
    expect(fieldPaddingXEnabled.value).toBe(false);

    // Mobile (App) has it on: off is then the change, and so is another width.
    applyPreset(PRESETS.find((preset) => preset.id === 'mobile')!);
    expect(fieldPaddingXEnabled.value).toBe(true);
    const width = fieldPaddingX.value;
    fieldPaddingXEnabled.value = false;
    expect(changed()).toEqual(['fieldPaddingX']);
    resetInput(input('fieldPaddingX'), 'light');
    expect(fieldPaddingXEnabled.value).toBe(true);
    fieldPaddingX.value = width + 2;
    expect(changed()).toEqual(['fieldPaddingX']);
    resetInput(input('fieldPaddingX'), 'light');
    expect(fieldPaddingX.value).toBe(width);
  });

  it('a value of the theme', () => {
    setRoleValue('--coar-ui-font-size', '15px');
    expect(changed()).toEqual(['--coar-ui-font-size']);
    resetInput(input('--coar-ui-font-size'), 'light');
    expect(roleOverrides).toEqual({});
  });

  it('a colour role, in the scheme it was set for', () => {
    const role = input('--coar-background-accent-hover');
    expect(semanticValue(role, 'dark')).toEqual({ palette: 'accent', step: 600 });
    setSemantic(semanticEntry(role), 'step', 700, 'dark');
    expect(semanticValue(role, 'dark')).toEqual({ palette: 'accent', step: 700 });
    expect(changed('dark')).toEqual([role.id]);
    expect(changed('light')).toEqual([]);
    resetInput(role, 'dark');
    expect(semanticOverridesFor('dark')).toEqual({});
  });

  it('a base colour, with its dark colour, the text on it and its palette', () => {
    const base = accent.value;
    setSchemeColor('--coar-theme-accent', 'dark', '#14b8a6');
    expect(changed()).toEqual(['accent']);
    resetInput(input('accent'), 'light');
    expect(changed()).toEqual([]);

    setSchemeColor('--coar-text-on-accent', 'light', '#000000');
    expect(changed('dark')).toEqual(['accent']);
    paletteOverridesFor('dark').accent = { 300: { l: 0.5, c: 0.1 } };
    accent.value = '#0f766e';
    resetInput(input('accent'), 'light');
    expect(accent.value).toBe(base);
    expect(schemeColorOverrides).toEqual({});
    expect(paletteOverridesFor('dark').accent).toEqual({});
    expect(changed()).toEqual([]);
  });
});

describe('a value of the theme as text', () => {
  it('names the step of a scale, and shows anything else as it is', () => {
    expect(readableValue('var(--coar-spacing-m)')).toBe('Spacing M');
    expect(readableValue('var(--coar-radius-xxs)')).toBe('Radius XXS');
    expect(readableValue('var(--coar-color-gray-900)')).toBe('Gray 900');
    expect(readableValue('15px')).toBe('15px');
    expect(readableValue('calc(var(--coar-spacing-m) * 2)')).toBe('calc(var(--coar-spacing-m) * 2)');
    // Left to the theme: the field shows its placeholder.
    expect(readableValue('initial')).toBe('');
  });

  it('takes the name of a step, a bare number of pixels, or CSS', () => {
    expect(typedValue(' spacing l ', 'length')).toBe('var(--coar-spacing-l)');
    expect(typedValue('Radius XS', 'length')).toBe('var(--coar-radius-xs)');
    expect(typedValue('15', 'length')).toBe('15px');
    expect(typedValue('500', 'number')).toBe('500');
    expect(typedValue('1.5rem', 'length')).toBe('1.5rem');
  });
});
