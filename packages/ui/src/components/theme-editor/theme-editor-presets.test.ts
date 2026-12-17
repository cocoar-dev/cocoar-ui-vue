import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { COMPACT_THEME } from '../../theme/compact-theme';
import { ENTERPRISE_THEME } from '../../theme/enterprise-theme';
import {
  DEFAULTS, PRESETS, applyPreset, cleanupThemeEditorState, hasEditorChanges,
  initThemeEditorState, reset, roleTheme, roleValue, themeFileCss,
  success, errorColor, warning, info,
  fieldPaddingX, fieldPaddingXEnabled, accent,
} from './theme-editor-state';

beforeEach(() => {
  applyPreset(PRESETS[0]);
  cleanupThemeEditorState();
});

afterEach(() => {
  cleanupThemeEditorState();
  document.body.innerHTML = '';
  document.documentElement.className = '';
});

describe('eight complete presets', () => {
  it.each(PRESETS)('$label supplies a complete model and standalone export', (preset) => {
    expect(preset.roleTheme).toBeDefined();
    initThemeEditorState(true);
    applyPreset(preset);
    expect(roleTheme.value).toBe(preset.roleTheme);
    expect(roleValue('--coar-ui-font-size')).not.toBe('');
    const css = themeFileCss('example');
    expect(css).toContain('--coar-role-derivation: ;');
    expect(css).toContain('--coar-theme-document-viewer-font-size:');
    expect(css).toContain('@scope (.coar-theme--example)');
  });

  it('starts with Enterprise without changing the app', () => {
    initThemeEditorState(true);
    expect(roleTheme.value).toBe(ENTERPRISE_THEME);
    expect(hasEditorChanges.value).toBe(false);
    expect(document.getElementById('coar-theme-editor')).toBeNull();
    expect(themeFileCss('example')).toContain('--coar-body-base-size: 16px;');
  });

  it.each(PRESETS)('$label routes every status base through its theme input', (preset) => {
    initThemeEditorState(true);
    applyPreset(preset);
    for (const input of [success, errorColor, warning, info]) input.value = '#facc15';
    const css = themeFileCss('example');
    for (const name of ['success', 'error', 'warning', 'info']) {
      expect(css).toContain(`--coar-theme-${name}: #facc15;`);
    }
  });

  it.each(PRESETS)('$label can disable and re-enable its field-padding override', async (preset) => {
    initThemeEditorState(true);
    applyPreset(preset);
    const original = preset.roleTheme.tokens['--coar-field-padding-x'];
    const padding = `--coar-field-padding-x: ${fieldPaddingX.value}px;`;
    const live = () => document.getElementById('coar-theme-editor')!.textContent!;

    fieldPaddingXEnabled.value = true;
    await nextTick();
    expect(live()).toContain(padding);
    expect(themeFileCss('example')).toContain(padding);

    fieldPaddingXEnabled.value = false;
    await nextTick();
    const normal = `--coar-field-padding-x: ${DEFAULTS.fieldPaddingX}px;`;
    expect(live()).toContain(normal);
    expect(themeFileCss('example')).toContain(normal);
    if (fieldPaddingX.value !== DEFAULTS.fieldPaddingX) {
      expect(live()).not.toContain(padding);
      expect(themeFileCss('example')).not.toContain(padding);
    }
    expect(preset.roleTheme.tokens['--coar-field-padding-x']).toBe(original);

    fieldPaddingXEnabled.value = true;
    await nextTick();
    expect(live()).toContain(padding);
    expect(themeFileCss('example')).toContain(padding);
  });

  it('starts with Compact in its area without applying a live editor theme', () => {
    const area = document.createElement('section');
    area.className = 'coar-compact';
    document.body.appendChild(area);
    initThemeEditorState(true, area);
    expect(roleTheme.value).toBe(COMPACT_THEME);
    expect(hasEditorChanges.value).toBe(false);
    expect(document.getElementById('coar-theme-editor')).toBeNull();
    expect(themeFileCss('example')).toContain('--coar-ui-font-size: 13px;');
  });

  it('puts the presets’ actual differences into their models', () => {
    const byId = (id: string) => PRESETS.find((preset) => preset.id === id)!.roleTheme!;
    expect(PRESETS.map((preset) => preset.id)).toEqual([
      'enterprise', 'saas', 'workbench', 'mobile-ios', 'mobile', 'editorial', 'swiss', 'calm-workspace',
    ]);
    expect(byId('saas').roles?.['--coar-button-radius']).toBe('var(--coar-radius-m)');
    expect(byId('saas').tokens['--coar-theme-accent']).toBe('#4f46e5');
    expect(byId('workbench').tokens['--coar-component-m-height']).toBe('36px');
    expect(byId('workbench').tokens['--coar-card-shadow']).toBe('none');
    expect(byId('mobile-ios').tokens['--coar-theme-accent']).toBe('#007aff');
    expect(byId('mobile-ios').tokens['--coar-switch-m-track-width']).toBe('48px');
    expect(byId('mobile').roles?.['--coar-button-radius']).toBe('var(--coar-radius-full)');
    expect(byId('mobile').tokens['--coar-spacing-m']).toBe('18px');
    expect(byId('editorial').tokens['--coar-font-family-title']).toContain('Newsreader, ui-serif, Georgia, serif');
    expect(byId('editorial').tokens['--coar-body-base-line-height']).toBe('var(--coar-line-height-relaxed)');
    expect(byId('swiss').tokens['--coar-radius-m']).toBe('0px');
    expect(byId('swiss').tokens['--coar-card-shadow']).toBe('none');
    expect(byId('calm-workspace').tokens['--coar-theme-accent']).toBe('#3a6ea5');
    expect(byId('calm-workspace').tokens['--coar-component-m-height']).toBe('36px');
    expect(byId('calm-workspace').tokens['--coar-card-shadow']).toBe('none');
    expect(byId('calm-workspace').roles?.['--coar-button-radius']).toBe('var(--coar-radius-m)');
  });

  it('builds Calm Workspace on the compact model, as Workbench, with its own values', () => {
    const calm = PRESETS.find((preset) => preset.id === 'calm-workspace')!;
    const workbench = PRESETS.find((preset) => preset.id === 'workbench')!;
    const value = (token: string) => calm.roleTheme.tokens[token] ?? calm.roleTheme.roles?.[token];
    expect(calm.values.fontBody).toBe('Inter');
    expect(value('--coar-ui-font-size')).toBe(COMPACT_THEME.tokens['--coar-ui-font-size']);
    expect(value('--coar-border-input')).toBe('light-dark(#808893, #6d7581)');
    expect(value('--coar-focus-color'))
      .toBe('light-dark(var(--coar-color-accent-600), var(--coar-color-accent-700))');
    // The global spacing scale stays the compact one: 10/6 px rows are a matter of the recipes.
    expect(value('--coar-spacing-s')).toBe(COMPACT_THEME.tokens['--coar-spacing-s']);
    expect(value('--coar-spacing-m')).toBe(COMPACT_THEME.tokens['--coar-spacing-m']);
    expect(calm.roleTheme).not.toBe(workbench.roleTheme);
  });

  it('keeps the focus ring of Calm Workspace on the accent a theme chooses', () => {
    initThemeEditorState(true);
    applyPreset(PRESETS.find((preset) => preset.id === 'calm-workspace')!);
    accent.value = '#b0501c';
    const css = themeFileCss('calm');
    expect(css).toContain('--coar-theme-accent: #b0501c;');
    expect(css).toContain('--coar-focus-color: light-dark(var(--coar-color-accent-600), var(--coar-color-accent-700));');
    expect(css).not.toContain('#3a6ea5');
  });

  it('reset restores the starting model and removes only the live editor changes', async () => {
    initThemeEditorState(true);
    applyPreset(PRESETS.find((preset) => preset.id === 'workbench')!);
    await nextTick();
    expect(hasEditorChanges.value).toBe(true);
    reset();
    await nextTick();
    expect(roleTheme.value).toBe(ENTERPRISE_THEME);
    expect(hasEditorChanges.value).toBe(false);
    expect(document.getElementById('coar-theme-editor')).toBeNull();
  });
});
