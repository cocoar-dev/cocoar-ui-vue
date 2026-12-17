import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import CoarThemeEditorPanel from './CoarThemeEditorPanel.vue';
import { serializeRoleTheme } from '../../theme/role-theme';
import { THEME_CONTROLS, THEME_INPUTS, THEME_SECTIONS } from './theme-controls';
import {
  CoarThemeEditorError, useThemeEditorController, type CoarThemeEditorChange,
} from './theme-editor-controller';
import {
  CONTROL_RANGES, DEFAULTS, DROPDOWN_RADIUS_OPTIONS, PRESETS, RADIUS_OPTIONS, ROLE_VALUE_GROUPS, SEMANTIC_GROUPS, SHADOW_OPTIONS, accent,
  applyPreset, buttonRadius, cleanupThemeEditorState, density, initThemeEditorState, radiusXl, panelRequest, paletteOverrides, themeFileCss,
} from './theme-editor-state';
import { resetCheckpointsForTests } from './theme-editor-checkpoints';

const editor = useThemeEditorController();

// A font preview is a stylesheet link, which the test environment would fetch: an
// anchor stands in for it (it resolves `href` the same way and loads nothing).
beforeEach(() => {
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string, options?: ElementCreationOptions) =>
    create(tag === 'link' ? 'a' : tag, options)) as typeof document.createElement);
  applyPreset(PRESETS[0]);
  cleanupThemeEditorState();
});

afterEach(() => {
  cleanupThemeEditorState();
  applyPreset(PRESETS[0]);
  cleanupThemeEditorState();
  document.body.innerHTML = '';
  document.documentElement.className = '';
  vi.restoreAllMocks();
});

function issuesOf(run: () => unknown): string[] {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(CoarThemeEditorError);
    return (error as CoarThemeEditorError).issues.map((issue) => issue.path);
  }
  throw new Error('expected a CoarThemeEditorError');
}

describe('the controls as data', () => {
  it('describes every control of the editor with its default', () => {
    expect(THEME_CONTROLS.map((control) => control.id)).toEqual(Object.keys(DEFAULTS));
    for (const control of THEME_CONTROLS) {
      expect(control.default, control.id).toBe(DEFAULTS[control.id]);
      expect(control.tokens.length, control.id).toBeGreaterThan(0);
      expect(control.tokens.every((token) => token.startsWith('--coar-')), control.id).toBe(true);
    }
  });

  it('offers what the panel offers', () => {
    const by = (id: string) => THEME_CONTROLS.find((control) => control.id === id)!;
    expect(by('buttonRadius').options).toBe(RADIUS_OPTIONS);
    expect(by('dropdownRadius').options).toBe(DROPDOWN_RADIUS_OPTIONS);
    expect(by('cardShadow').options).toBe(SHADOW_OPTIONS);
    expect(by('radiusM')).toMatchObject(CONTROL_RANGES.radius);
    expect(by('spacingM')).toMatchObject(CONTROL_RANGES.spacing);
    expect(by('motionScale')).toMatchObject(CONTROL_RANGES.motionScale);
    expect(by('fieldPaddingX')).toMatchObject({ ...CONTROL_RANGES.fieldPaddingX, nullable: true });
  });

  it('accepts every default and every option of its own description', () => {
    initThemeEditorState(false);
    for (const control of THEME_CONTROLS) {
      const values = control.options?.map((option) => option.value) ?? [control.default];
      for (const value of values) {
        expect(() => editor.setState({ controls: { [control.id]: value } }), `${control.id}=${value}`).not.toThrow();
      }
    }
  });

  it('lists everything that is set by name once: the controls, the values of a theme, the colour roles', () => {
    expect(editor.inputs).toBe(THEME_INPUTS);
    // The list is in the order of the panel; each part of the state is in it whole, and nothing twice.
    const ids = (source: string) => THEME_INPUTS.filter((input) => input.source === source).map((input) => input.id).sort();
    expect(ids('controls')).toEqual(Object.keys(DEFAULTS).sort());
    expect(ids('roleValues')).toEqual(ROLE_VALUE_GROUPS.flatMap((group) => group.entries.map((entry) => entry.token)).sort());
    expect(ids('semantic')).toEqual(SEMANTIC_GROUPS.flatMap((group) => group.entries.map((entry) => entry.token)).sort());
    expect(new Set(THEME_INPUTS.map((input) => input.id)).size).toBe(THEME_INPUTS.length);
    expect([...new Set(THEME_INPUTS.map((input) => input.section))]).toEqual(THEME_SECTIONS.map((section) => section.id));
    expect(THEME_SECTIONS.map((section) => section.id)).toEqual(editor.sections.slice(2));

    for (const input of THEME_INPUTS) {
      expect(editor.sections, input.id).toContain(input.section);
      expect(['basic', 'advanced'], input.id).toContain(input.level);
      expect(input.tokens.length, input.id).toBeGreaterThan(0);
      expect(input.description, input.id).not.toBe('');
    }
    // A control is the same entry in both lists, so the two cannot say different things.
    expect(THEME_INPUTS.find((input) => input.id === 'buttonRadius')).toEqual({ ...THEME_CONTROLS.find((control) => control.id === 'buttonRadius'), source: 'controls' });
    expect(THEME_INPUTS.find((input) => input.id === 'radiusXxs')!.level).toBe('advanced');
    expect(THEME_INPUTS.find((input) => input.id === 'accent')).toMatchObject({ level: 'basic', group: 'Brand color', keywords: expect.arrayContaining(['button']) });
    expect(THEME_INPUTS.find((input) => input.id === 'buttonRadius')).toMatchObject({ label: 'Buttons', section: 'shape', group: 'Step of each component' });
    expect(THEME_INPUTS.find((input) => input.id === '--coar-text-neutral-primary')).toMatchObject({
      source: 'roleValues', section: 'surfaces', group: 'Text and icons', type: 'css', format: 'color-pair', level: 'basic',
    });
    // A value of the theme says what the panel offers for it: the pixels of a slider, or options.
    expect(THEME_INPUTS.find((input) => input.id === '--coar-focus-width')).toMatchObject({
      source: 'roleValues', section: 'depth', type: 'css', format: 'length', min: 0, max: 6, unit: 'px', level: 'basic',
    });
    expect(THEME_INPUTS.find((input) => input.id === '--coar-titles-title-weight')).toMatchObject({
      section: 'type', group: 'Headings and titles', format: 'choice', options: [400, 500, 600, 700, 800].map((weight) => ({ label: String(weight), value: String(weight) })),
    });
    expect(THEME_INPUTS.find((input) => input.id === '--coar-checkbox-radius')!.options).toEqual(RADIUS_OPTIONS);
    // What belongs to one component is advanced as a whole.
    const components = THEME_INPUTS.filter((input) => input.section === 'components');
    expect(components).toHaveLength(10);
    expect(components.every((input) => input.level === 'advanced')).toBe(true);
    expect(THEME_INPUTS).toHaveLength(122);
    expect(THEME_INPUTS.find((input) => input.id === '--coar-background-accent-hover')).toMatchObject({
      source: 'semantic', section: 'brand', group: 'Accent roles', type: 'palette-step', level: 'advanced', default: { palette: 'accent', step: 600 },
    });
  });

  it('takes every input the way its entry says', () => {
    initThemeEditorState(false);
    const examples = { length: '15px', number: '500', 'color-pair': 'light-dark(#112233, #ddeeff)', choice: '' };
    for (const input of THEME_INPUTS) {
      if (input.source === 'roleValues') {
        const roleValues = { [input.id]: input.format === 'choice' ? String(input.options![0].value) : examples[input.format!] };
        expect(editor.setState({ roleValues }).roleValues, input.id).toEqual(roleValues);
      } else if (input.source === 'semantic') {
        const role = { palette: input.palettes![0], step: input.steps![0] };
        expect(editor.setState({ semantic: { dark: { [input.id]: role } } }).semantic.dark[input.id], input.id).toEqual(role);
      }
    }
    // What is not in the list is not taken, in either part.
    expect(issuesOf(() => editor.setState({ roleValues: { '--coar-button-radius': '4px' }, semantic: { light: { '--coar-text-neutral-primary': { palette: 'accent', step: 500 } } } })))
      .toEqual(['semantic.light.--coar-text-neutral-primary', 'roleValues.--coar-button-radius']);
  });

  it('lists the presets with the values their controls show', () => {
    expect(editor.presets.map((preset) => preset.id)).toEqual(PRESETS.map((preset) => preset.id));
    expect(editor.presets.find((preset) => preset.id === 'mobile')!.controls).toMatchObject({ accent: '#0d9488', fieldPaddingX: 16 });
    expect(editor.presets.find((preset) => preset.id === 'enterprise')!.controls.fieldPaddingX).toBeNull();
  });
});

describe('reading and writing the state', () => {
  it.each(PRESETS)('restores an edited $label theme from its state', (preset) => {
    initThemeEditorState(false);
    editor.setState({
      preset: preset.id,
      scheme: 'dark',
      controls: { accent: '#0f766e', buttonRadius: 'var(--coar-radius-full)', spacingM: 20, fontBody: 'Onest', fieldPaddingX: 14 },
      palette: { dark: { accent: { 300: { l: 0.5, c: 0.1 } } } },
      semantic: { light: { '--coar-background-accent-hover': { palette: 'accent', step: 700 } } },
      schemeColors: { '--coar-theme-accent': { dark: '#14b8a6' } },
      roleValues: { '--coar-ui-font-size': '15px' },
    });
    const state = editor.getState();
    const css = editor.toCss('acme');
    expect(state).toMatchObject({ preset: preset.id, scheme: 'dark', controls: { accent: '#0f766e', fieldPaddingX: 14 } });
    expect(css).toBe(themeFileCss('acme'));

    editor.reset();
    expect(editor.toCss('acme')).not.toBe(css);
    expect(editor.setState(state)).toEqual(state);
    expect(editor.toCss('acme')).toBe(css);
    expect(css).toContain(serializeRoleTheme('.coar-theme--acme', editor.toRoleTheme()));
  });

  it('changes only what a patch names', () => {
    initThemeEditorState(false);
    editor.applyPreset('mobile');
    const before = editor.getState();
    const after = editor.setState({ controls: { cardRadius: 'var(--coar-radius-s)' } });
    expect(after).toEqual({ ...before, controls: { ...before.controls, cardRadius: 'var(--coar-radius-s)' } });
  });

  it('shows the change on the page', () => {
    initThemeEditorState(false);
    editor.setState({ controls: { accent: '#0f766e' } });
    expect(document.documentElement.classList.contains('coar-theme-editor')).toBe(true);
    expect(document.getElementById('coar-theme-editor')!.textContent).toContain('#0f766e');
  });

  it('turns the field padding off with null', () => {
    initThemeEditorState(false);
    expect(editor.setState({ controls: { fieldPaddingX: 20 } }).controls.fieldPaddingX).toBe(20);
    expect(editor.toCss()).toContain('--coar-field-padding-x: 20px');
    expect(editor.setState({ controls: { fieldPaddingX: null } }).controls.fieldPaddingX).toBeNull();
    expect(editor.toCss()).not.toContain('--coar-field-padding-x: 20px');
  });

  it('returns to the theme of the app with preset null', () => {
    initThemeEditorState(false);
    const app = editor.getState();
    editor.setState({ preset: 'swiss', controls: { accent: '#0f766e' } });
    expect(editor.setState({ preset: null })).toEqual(app);
    expect(document.getElementById('coar-theme-editor')).toBeNull();
  });

  it('hands out copies, not the state itself', () => {
    initThemeEditorState(false);
    const state = editor.setState({ palette: { light: { accent: { 300: { l: 0.5, c: 0.1 } } } } });
    state.palette.light.accent![300].l = 0.9;
    state.controls.accent = '#000000';
    expect(paletteOverrides.accent[300].l).toBe(0.5);
    expect(accent.value).not.toBe('#000000');
  });
});

describe('a patch that does not fit', () => {
  it('is refused as a whole, with the place of each fault', () => {
    initThemeEditorState(false);
    const before = editor.getState();
    const paths = issuesOf(() => editor.setState({
      preset: 'neon',
      controls: {
        accent: 'blue', radiusM: 99, buttonRadius: '7px', fontBody: 'Inter, serif', spacingS: 12,
        cardShadow: null, glow: 1,
      } as never,
      palette: { light: { accent: { 250: { l: 0.5, c: 0.1 }, 300: { l: 2, c: 0.1 } }, brand: {} } } as never,
      semantic: { dark: { '--coar-background-accent-hover': { palette: 'pink', step: 500 }, '--coar-x': { palette: 'accent', step: 500 } } } as never,
      schemeColors: { '--coar-theme-accent': { dark: 'red; } body { display: none' }, '--coar-radius-m': { light: '#ffffff' } },
      roleValues: { '--coar-ui-font-size': '15px } html { color: red', '--coar-button-radius': '4px' },
      extra: true,
    } as never));
    expect(paths.sort()).toEqual([
      'controls.accent', 'controls.buttonRadius', 'controls.cardShadow', 'controls.fontBody', 'controls.glow',
      'controls.radiusM', 'extra', 'palette.light.accent.250', 'palette.light.accent.300', 'palette.light.brand',
      'preset', 'roleValues.--coar-button-radius', 'roleValues.--coar-ui-font-size',
      'schemeColors.--coar-radius-m', 'schemeColors.--coar-theme-accent.dark',
      'semantic.dark.--coar-background-accent-hover', 'semantic.dark.--coar-x',
    ].sort());
    expect(editor.getState()).toEqual(before);
  });

  it.each([
    'calc(8px', '8px)', '8px /* note', 'url(https://example.com/x.png)', '8px\n', '"8px', "'8px", '8px; color: red',
    '8px } html { color: red', '<b>', '8\\70x', '', ' ',
  ])('refuses %j as a value: it would not stay inside its declaration', (value) => {
    initThemeEditorState(false);
    expect(issuesOf(() => editor.setState({ roleValues: { '--coar-panel-padding': value } })))
      .toEqual(['roleValues.--coar-panel-padding']);
    expect(document.getElementById('coar-theme-editor')).toBeNull();
  });

  it('takes the values the panel writes', () => {
    initThemeEditorState(false);
    const roleValues = {
      '--coar-panel-padding': 'calc(var(--coar-spacing-m) + 2px)',
      '--coar-background-neutral-primary': 'light-dark(#ffffff, rgb(24 24 27 / 0.9))',
      '--coar-ui-font-weight': '500',
    };
    expect(editor.setState({ roleValues }).roleValues).toEqual(roleValues);
  });

  it.each(['Inter\nX', 'Inter, serif', '"Inter"', 'Inter;', 'x'.repeat(61), ''])('refuses %j as a font', (fontBody) => {
    initThemeEditorState(false);
    const before = editor.getState();
    expect(issuesOf(() => editor.setState({ controls: { accent: '#112233', fontBody }, roleValues: { '--coar-ui-font-size': '15px' } })))
      .toEqual(['controls.fontBody']);
    expect(editor.getState()).toEqual(before);
  });

  it('keeps the light base colour in its control and scheme colours as hex', () => {
    initThemeEditorState(false);
    expect(issuesOf(() => editor.setState({ schemeColors: {
      '--coar-theme-accent': { light: '#ff0000', dark: 'teal' }, '--coar-text-on-accent': { light: '#000000', dark: 'black' },
    } }))).toEqual(['schemeColors.--coar-theme-accent.light', 'schemeColors.--coar-theme-accent.dark', 'schemeColors.--coar-text-on-accent.dark']);
  });

  it('takes a palette step only by its number', () => {
    initThemeEditorState(false);
    expect(issuesOf(() => editor.setState({ palette: { light: { accent: { '5e2': { l: 0.5, c: 0.1 }, ' 300': { l: 0.5, c: 0.1 } } } } as never })))
      .toEqual(['palette.light.accent.5e2', 'palette.light.accent. 300']);
  });

  it('loads its own state also where the app has values outside the ranges of the panel', () => {
    initThemeEditorState(false);
    // What mounting reads from an app that sets these tokens itself.
    density.value = 0.9;
    radiusXl.value = 40;
    const state = editor.getState();
    expect(editor.setState(state)).toEqual(state);
    expect(editor.setState({ ...state, controls: { ...state.controls, accent: '#0f766e' } }).controls)
      .toMatchObject({ density: 0.9, radiusXl: 40, accent: '#0f766e' });
    // A new value still has to fit.
    expect(issuesOf(() => editor.setState({ controls: { density: 0.8, radiusXl: 41 } })))
      .toEqual(['controls.density', 'controls.radiusXl']);
  });

  it('refuses unknown presets, schemes, sections and theme names', () => {
    initThemeEditorState(false);
    expect(() => editor.applyPreset('neon')).toThrow(CoarThemeEditorError);
    expect(() => editor.setScheme('sepia' as never)).toThrow(CoarThemeEditorError);
    expect(() => editor.open('colours' as never)).toThrow(CoarThemeEditorError);
    expect(() => editor.toCss('My Theme')).toThrow(CoarThemeEditorError);
  });
});

describe('without a mounted editor', () => {
  it('shows the defaults again once the editor is gone', () => {
    const defaults = editor.getState();
    initThemeEditorState(false);
    editor.setState({ preset: 'mobile', scheme: 'dark', controls: { spacingM: 24, fieldPaddingX: 20 } });
    cleanupThemeEditorState();
    expect(editor.getState()).toEqual(defaults);
    expect(defaults).toMatchObject({ preset: null, scheme: 'light', controls: { accent: DEFAULTS.accent, fieldPaddingX: null } });
  });

  it('reads, and changes nothing', () => {
    expect(editor.isMounted()).toBe(false);
    expect(editor.getState().controls.accent).toBe(DEFAULTS.accent);
    expect(editor.toCss('acme')).toContain('.coar-theme--acme');
    for (const change of [
      () => editor.setState({ controls: { accent: '#0f766e' } }), () => editor.applyPreset('saas'),
      () => editor.reset(), () => editor.setScheme('dark'), () => editor.open(), () => editor.close(),
    ]) expect(change).toThrow(/No CoarThemeEditor is mounted/);
    expect(accent.value).toBe(DEFAULTS.accent);
    expect(document.getElementById('coar-theme-editor')).toBeNull();
  });
});

describe('light and dark', () => {
  it('switches the scheme the editor shows', () => {
    initThemeEditorState(false);
    editor.setScheme('dark');
    expect(editor.getState().scheme).toBe('dark');
  });

  it('leaves the scheme to an app that owns it', () => {
    initThemeEditorState(true);
    expect(() => editor.setScheme('dark')).toThrow(/owns light and dark/);
    expect(() => editor.setState({ scheme: 'dark', controls: { accent: '#0f766e' } })).toThrow(/owns light and dark/);
    expect(editor.getState()).toMatchObject({ scheme: 'light', controls: { accent: DEFAULTS.accent } });
    // Naming the scheme the app shows is not a switch.
    expect(() => editor.setState({ scheme: 'light' })).not.toThrow();
  });
});

describe('listening', () => {
  it('tells a change of the controller from one made in the panel, once per tick', async () => {
    initThemeEditorState(false);
    const changes: CoarThemeEditorChange[] = [];
    const stop = editor.onChange((change) => changes.push(change));

    editor.setState({ preset: 'mobile', controls: { spacingM: 24 } });
    await nextTick();
    expect(changes.map((change) => change.source)).toEqual(['api']);
    expect(changes[0].state).toMatchObject({ preset: 'mobile', controls: { spacingM: 24 } });

    // What the panel does: it writes the refs.
    buttonRadius.value = 'var(--coar-radius-s)';
    accent.value = '#0f766e';
    await nextTick();
    expect(changes.map((change) => change.source)).toEqual(['api', 'user']);
    expect(changes[1].state.controls).toMatchObject({ buttonRadius: 'var(--coar-radius-s)', accent: '#0f766e' });

    paletteOverrides.accent = { 300: { l: 0.5, c: 0.1 } };
    await nextTick();
    expect(changes.at(-1)).toMatchObject({ source: 'user', state: { palette: { light: { accent: { 300: { l: 0.5, c: 0.1 } } } } } });

    // A user's change in the same tick as the controller's is not hidden behind it.
    editor.setState({ controls: { spacingM: 16 } });
    accent.value = '#7c3aed';
    await nextTick();
    expect(changes.at(-1)!.source).toBe('user');

    stop();
    const count = changes.length;
    accent.value = '#111111';
    await nextTick();
    expect(changes).toHaveLength(count);
  });

  it('does not take the app for a person', async () => {
    const sources: string[] = [];
    const stop = editor.onChange((change) => sources.push(change.source));
    initThemeEditorState(true);
    await nextTick();

    // The app switches to dark; the editor follows.
    document.documentElement.classList.add('dark-mode');
    await new Promise((done) => setTimeout(done));
    await nextTick();
    expect(editor.getState().scheme).toBe('dark');

    editor.setState({ controls: { accent: '#0f766e' } });
    await nextTick();
    cleanupThemeEditorState();
    await nextTick();
    expect(sources).toEqual(['app', 'api', 'app']);
    stop();
  });

  it('says nothing for a patch that changes nothing', async () => {
    initThemeEditorState(false);
    const listener = vi.fn();
    const stop = editor.onChange(listener);
    editor.setState({ controls: { accent: editor.getState().controls.accent } });
    await nextTick();
    expect(listener).not.toHaveBeenCalled();
    stop();
  });
});

describe('the panel', () => {
  it('is asked to open at a section and to close', () => {
    initThemeEditorState(false);
    editor.open('shape');
    expect(panelRequest.value).toEqual({ open: true, section: 'shape' });
    // A section the panel had before leads to where its controls are now.
    editor.open('cards');
    expect(panelRequest.value).toEqual({ open: true, section: 'shape' });
    editor.open('theme-values');
    expect(panelRequest.value).toEqual({ open: true, section: 'surfaces' });
    expect(() => editor.open('colours' as never)).toThrow(/Unknown section/);
    editor.close();
    expect(panelRequest.value).toEqual({ open: false });
  });

  it('shows the section once: a panel opened later starts as usual', async () => {
    initThemeEditorState(false);
    editor.open('depth');
    const panel = mount(CoarThemeEditorPanel, { attachTo: document.body });
    await nextTick();
    await nextTick();
    const section = (id: string) => (panel.element as HTMLElement).querySelector<HTMLDetailsElement>(`[data-te-section="${id}"]`)!;
    expect(section('depth').open).toBe(true);
    expect(section('motion').open).toBe(false);
    expect(panelRequest.value).toBeNull();

    // Already open: another section is shown without reopening.
    editor.open('motion');
    await nextTick();
    await nextTick();
    expect(section('motion').open).toBe(true);
    expect(editor.sections.slice(2).every((id) => section(id) !== null)).toBe(true);
    panel.unmount();
  });

  it('is built from the list: the basic inputs, and every one with Advanced', async () => {
    initThemeEditorState(false);
    const panel = mount(CoarThemeEditorPanel, { attachTo: document.body });
    const shown = () => panel.findAll('[data-te-input]').map((row) => row.attributes('data-te-input'));
    const chip = (name: string) => panel.findAll('.te-chip').find((button) => button.text().startsWith(name))!;
    const basic = THEME_INPUTS.filter((input) => input.level === 'basic').map((input) => input.id);
    expect(shown()).toEqual(basic);
    expect(panel.find('[data-te-section="brand"] .te-more').text()).toBe('+ 27 advanced');

    await chip('Advanced').trigger('click');
    expect(shown()).toEqual(THEME_INPUTS.map((input) => input.id));
    expect(panel.find('.te-more').exists()).toBe(false);
    // The headings of a section are the groups of its inputs, in their order.
    expect(panel.findAll('[data-te-section="shape"] .te-section-label').map((label) => label.text())).toEqual(['Radius scale', 'Step of each component']);
    await chip('Advanced').trigger('click');
    panel.unmount();
  });

  it('finds an input by its name, its component or its token, whatever Advanced says', async () => {
    initThemeEditorState(false);
    const panel = mount(CoarThemeEditorPanel, { attachTo: document.body });
    const shown = () => panel.findAll('[data-te-input]').map((row) => row.attributes('data-te-input'));
    const sections = () => panel.findAll('[data-te-section]').map((section) => section.attributes('data-te-section'));
    const search = panel.find('.te-find-input');

    await search.setValue('popover');
    // Both are advanced, and found all the same; the sections without a hit are gone, the others open.
    expect(shown()).toEqual(['popoverRadius', 'popoverShadow']);
    expect(sections()).toEqual(['shape', 'depth']);
    expect(panel.findAll('[data-te-section]').every((section) => (section.element as HTMLDetailsElement).open)).toBe(true);
    expect(panel.find('.te-found').text()).toBe(`2 of ${THEME_INPUTS.length} controls match “popover”`);

    await search.setValue('--coar-focus');
    expect(shown()).toEqual(['--coar-focus-color', '--coar-focus-width', '--coar-focus-offset']);
    // Every word must be found, in any case and order.
    await search.setValue('SIZE  caption');
    expect(shown()).toEqual(['--coar-caption-font-size']);
    await search.setValue('no such thing');
    expect(shown()).toEqual([]);
    expect(panel.find('.te-empty').text()).toContain('No control is found');

    await search.setValue('');
    expect(sections()).toEqual(editor.sections.slice(2));
    expect((panel.find('[data-te-section="shape"]').element as HTMLDetailsElement).open).toBe(false);
    panel.unmount();
  });

  it('shows what differs from the preset, and brings it back', async () => {
    initThemeEditorState(false);
    editor.setState({ preset: 'saas' });
    const panel = mount(CoarThemeEditorPanel, { attachTo: document.body });
    const shown = () => panel.findAll('[data-te-input]').map((row) => row.attributes('data-te-input'));
    const changedChip = panel.findAll('.te-chip').find((button) => button.text().startsWith('Changed'))!;
    expect(changedChip.text()).toBe('Changed 0');

    editor.setState({ controls: { toastRadius: 'var(--coar-radius-full)', spacingM: 22 }, roleValues: { '--coar-ui-font-size': '15px' } });
    await nextTick();
    expect(changedChip.text()).toBe('Changed 3');
    expect(panel.find('[data-te-section="shape"] .te-acc-changed').text()).toBe('1 changed');
    expect(panel.find('[data-te-section="motion"] .te-acc-changed').exists()).toBe(false);

    await changedChip.trigger('click');
    // An advanced input that was changed is there too: toastRadius.
    expect(shown()).toEqual(['toastRadius', 'spacingM', '--coar-ui-font-size']);
    expect(panel.find('.te-found').text()).toBe(`3 of ${THEME_INPUTS.length} controls differ from the preset`);

    for (const id of ['toastRadius', 'spacingM', '--coar-ui-font-size']) {
      await panel.find(`[data-te-input="${id}"] .te-icon-btn--reset`).trigger('click');
    }
    expect(shown()).toEqual([]);
    expect(panel.find('.te-empty').text()).toBe('Nothing differs from the preset.');
    expect(editor.getState()).toMatchObject({ preset: 'saas', roleValues: {}, controls: editor.presets.find((preset) => preset.id === 'saas')!.controls });
    panel.unmount();
  });

  it('turns a control the way its kind is turned: steps, a slider with its number, a value as text', async () => {
    initThemeEditorState(false);
    const panel = mount(CoarThemeEditorPanel, { attachTo: document.body });
    const row = (id: string) => panel.find(`[data-te-input="${id}"]`);

    // Steps: the options of the control as buttons, the chosen one pressed.
    const steps = row('buttonRadius').findAll('.te-step');
    expect(steps.map((step) => step.attributes('aria-label'))).toEqual(RADIUS_OPTIONS.map((option) => option.label));
    await steps[7].trigger('click');
    expect(buttonRadius.value).toBe('var(--coar-radius-full)');
    expect(row('buttonRadius').findAll('.te-step').map((step) => step.attributes('aria-pressed')).indexOf('true')).toBe(7);

    // A number is kept inside the range of its control.
    const number = row('radiusM').find('input[type="number"]');
    await number.setValue('99');
    await number.trigger('change');
    expect(editor.getState().controls.radiusM).toBe(CONTROL_RANGES.radius.max);
    await row('radiusM').find('input[type="range"]').setValue('7');
    expect(editor.getState().controls.radiusM).toBe(7);

    // A value of the theme: a bare number is pixels, the name of a step is its token, nothing is the preset again.
    const text = row('--coar-ui-font-size').find('input');
    await text.setValue('15');
    await text.trigger('change');
    expect(editor.getState().roleValues).toEqual({ '--coar-ui-font-size': '15px' });
    await text.setValue('');
    await text.trigger('change');
    expect(editor.getState().roleValues).toEqual({});

    // A value of the theme with options is chosen like a control; the choice is a value of the theme.
    const weights = row('--coar-label-font-weight').findAll('.te-step');
    expect(weights.map((step) => step.text())).toEqual(['400', '500', '600', '700']);
    await weights[2].trigger('click');
    expect(editor.getState().roleValues).toEqual({ '--coar-label-font-weight': '600' });
    expect(row('--coar-label-font-weight').findAll('.te-step').map((step) => step.attributes('aria-pressed'))).toEqual(['false', 'false', 'true', 'false']);
    await row('--coar-label-font-weight').find('.te-icon-btn--reset').trigger('click');
    expect(editor.getState().roleValues).toEqual({});
    panel.unmount();
  });

  it('keeps a look of its own, whatever theme it edits', async () => {
    initThemeEditorState(false);
    const panel = mount(CoarThemeEditorPanel, { attachTo: document.body });
    const look = () => (panel.element as HTMLElement).style.getPropertyValue('--te-bg');
    const light = look();
    expect(light).not.toBe('');
    editor.setState({ preset: 'mobile' });
    await nextTick();
    expect(look()).toBe(light);
    // Only light or dark follows the page.
    editor.setScheme('dark');
    await nextTick();
    expect(look()).not.toBe(light);
    expect((panel.element as HTMLElement).style.colorScheme).toBe('dark');
    panel.unmount();
  });
});

describe('checkpoints', () => {
  beforeEach(() => {
    localStorage.clear();
    resetCheckpointsForTests();
  });

  it('sets a checkpoint of the theme and shows it again', async () => {
    initThemeEditorState(false);
    editor.setState({ preset: 'mobile', controls: { accent: '#e8590c' } });
    const proposal = editor.checkpoints.add('Proposal', { by: 'agent' });
    expect(proposal).toMatchObject({ name: 'Proposal', by: 'agent', theme: editor.getTheme() });
    expect('scheme' in proposal.theme).toBe(false);
    expect(editor.checkpoints.current()?.id).toBe(proposal.id);

    editor.setState({ preset: 'swiss', roleValues: {} });
    expect(editor.checkpoints.current()).toBeNull();
    const changes: CoarThemeEditorChange[] = [];
    const stop = editor.onChange((change) => changes.push(change));
    expect(editor.checkpoints.restore(proposal.id)).toMatchObject({ preset: 'mobile' });
    await nextTick();
    expect(editor.getTheme()).toEqual(proposal.theme);
    expect(accent.value).toBe('#e8590c');
    expect(changes.map((change) => change.source)).toEqual(['api']);
    stop();
  });

  it('shows every part of a theme again', () => {
    initThemeEditorState(false);
    editor.setState({
      preset: 'saas',
      controls: { accent: '#0f766e', fieldPaddingX: 14, radiusXl: 20 },
      palette: { light: { accent: { 300: { l: 0.5, c: 0.1 } } }, dark: { error: { 700: { l: 0.3, c: 0.02 } } } },
      semantic: { dark: { '--coar-background-accent-hover': { palette: 'accent', step: 700 } } },
      schemeColors: { '--coar-theme-accent': { dark: '#14b8a6' } },
      roleValues: { [editor.roleValues[0].entries[0].token]: '3px' },
    });
    const whole = editor.checkpoints.add('Whole');
    editor.setState({ preset: 'swiss', controls: { fieldPaddingX: null } });
    expect(editor.getTheme()).not.toEqual(whole.theme);
    editor.checkpoints.restore(whole.id);
    expect(editor.getTheme()).toEqual(whole.theme);
    expect(editor.getTheme().controls.fieldPaddingX).toBe(14);

    // And the other way: a padding that is off stays off.
    const off = editor.checkpoints.add('Off');
    editor.setState({ preset: null, controls: { fieldPaddingX: null } });
    const none = editor.checkpoints.add('None');
    editor.checkpoints.restore(off.id);
    editor.checkpoints.restore(none.id);
    expect(editor.getTheme()).toEqual(none.theme);
  });

  it('shows a checkpoint of a page whose own values lie outside the ranges of the panel', () => {
    document.documentElement.style.setProperty('--coar-radius-xl', '40px');
    initThemeEditorState(false);
    document.documentElement.style.removeProperty('--coar-radius-xl');
    expect(editor.getState().controls.radiusXl).toBe(40);
    const own = editor.checkpoints.add('The page');
    editor.applyPreset('mobile');
    expect(editor.getState().controls.radiusXl).not.toBe(40);
    editor.checkpoints.restore(own.id);
    expect(editor.getTheme()).toEqual(own.theme);
  });

  it('two tabs of a site add to one list', () => {
    initThemeEditorState(false);
    const here = editor.checkpoints.add('Here');
    // What another tab wrote meanwhile.
    const there = { ...here, id: 'other-tab', name: 'There' };
    localStorage.setItem('coar-theme-editor:checkpoints', JSON.stringify([there, here]));
    editor.checkpoints.add('Here again');
    expect(editor.checkpoints.list().map((checkpoint) => checkpoint.name)).toEqual(['Here again', 'There', 'Here']);

    // And it is told when the other tab writes.
    localStorage.setItem('coar-theme-editor:checkpoints', JSON.stringify([here]));
    window.dispatchEvent(new StorageEvent('storage', { key: 'coar-theme-editor:checkpoints' }));
    expect(editor.checkpoints.items.value.map((checkpoint) => checkpoint.name)).toEqual(['Here']);
  });

  it('a store that cannot be read changes nothing, and the list cannot be changed behind the editor', () => {
    initThemeEditorState(false);
    editor.checkpoints.add('Kept');
    expect(() => editor.checkpoints.use({ load: () => { throw new Error('no file'); }, save: () => {} }))
      .toThrow(CoarThemeEditorError);
    editor.checkpoints.add('Still local');
    expect(JSON.parse(localStorage.getItem('coar-theme-editor:checkpoints')!)).toHaveLength(2);
    expect(() => { (editor.checkpoints.items.value[0] as { name: string }).name = 'Other'; }).toThrow(TypeError);
    expect(() => { (editor.checkpoints.items.value[0].theme as { preset: unknown }).preset = 'x'; }).toThrow(TypeError);
  });

  it('a theme replaces the one before it, a patch adds to it', () => {
    initThemeEditorState(false);
    const plainTheme = editor.getTheme();
    editor.setState({ preset: 'mobile', palette: { light: { accent: { 500: { l: 0.5, c: 0.1 } } } } });
    editor.setTheme(plainTheme);
    expect(editor.getTheme()).toEqual(plainTheme);
    expect(issuesOf(() => editor.setTheme({ ...plainTheme, preset: 'nothing' }))).toEqual(['preset']);
    expect(() => editor.setTheme([] as never)).toThrow(CoarThemeEditorError);
  });

  it('names, renames, removes and lists newest first', () => {
    initThemeEditorState(false);
    const first = editor.checkpoints.add();
    const second = editor.checkpoints.add('  Warm  ');
    expect(first).toMatchObject({ name: 'Checkpoint 1', by: 'user' });
    expect(editor.checkpoints.list().map((checkpoint) => checkpoint.name)).toEqual(['Warm', 'Checkpoint 1']);
    expect(editor.checkpoints.items.value).toHaveLength(2);
    editor.checkpoints.rename(first.id, 'Start');
    editor.checkpoints.remove(second.id);
    expect(editor.checkpoints.list().map((checkpoint) => checkpoint.name)).toEqual(['Start']);
    // A copy: changing it changes no checkpoint.
    editor.checkpoints.list()[0].name = 'Other';
    expect(editor.checkpoints.list()[0].name).toBe('Start');

    for (const change of [
      () => editor.checkpoints.rename(first.id, ' '),
      () => editor.checkpoints.rename('nothing', 'Name'),
      () => editor.checkpoints.remove('nothing'),
      () => editor.checkpoints.restore('nothing'),
      () => editor.checkpoints.add('x'.repeat(81)),
      () => editor.checkpoints.add('Name', { by: 'somebody' as never }),
      () => editor.checkpoints.replace([{ id: 'a' }] as never),
      () => editor.checkpoints.replace([first, first]),
    ]) expect(change).toThrow(CoarThemeEditorError);
    expect(editor.checkpoints.list().map((checkpoint) => checkpoint.name)).toEqual(['Start']);
  });

  it('keeps them in the local storage, or where a store says', () => {
    initThemeEditorState(false);
    const kept = editor.checkpoints.add('Kept');
    resetCheckpointsForTests();
    expect(editor.checkpoints.list()).toEqual([kept]);

    // Something else under the key is no checkpoint.
    localStorage.setItem('coar-theme-editor:checkpoints', JSON.stringify([kept, { id: 'x' }, 'text']));
    resetCheckpointsForTests();
    expect(editor.checkpoints.list()).toEqual([kept]);
    localStorage.setItem('coar-theme-editor:checkpoints', '{broken');
    resetCheckpointsForTests();
    expect(editor.checkpoints.list()).toEqual([]);

    const file: { saved: unknown[] } = { saved: [] };
    const seen: number[] = [];
    const stop = editor.checkpoints.onChange((list) => seen.push(list.length));
    editor.checkpoints.use({ load: () => [kept], save: (list) => { file.saved = list; } });
    expect(editor.checkpoints.list()).toEqual([kept]);
    // Reading a store writes nothing back to it.
    expect(file.saved).toEqual([]);
    editor.checkpoints.add('In the file');
    expect(file.saved).toHaveLength(2);
    expect(seen).toEqual([1, 2]);
    stop();

    editor.checkpoints.use(null);
    expect(editor.checkpoints.list()).toEqual([]);
  });

  it('Calm Workspace: a second accent, a checkpoint, a reset and loading it again', () => {
    initThemeEditorState(false);
    const start = editor.getState();
    expect(start.preset).toBeNull();
    editor.applyPreset('calm-workspace');
    const calm = editor.toCss('calm');
    editor.setState({ controls: { accent: '#b0501c' } });
    const copper = editor.checkpoints.add('Kupfer');
    const css = editor.toCss('calm');
    expect(css).not.toBe(calm);
    expect(css).toContain('--coar-theme-accent: #b0501c;');

    editor.reset();
    expect(editor.getState()).toEqual(start);
    expect(document.getElementById('coar-theme-editor')).toBeNull();

    // A new visit reads the checkpoint from the local storage and shows it again.
    resetCheckpointsForTests();
    expect(editor.checkpoints.list().map((checkpoint) => checkpoint.name)).toEqual(['Kupfer']);
    expect(editor.checkpoints.restore(copper.id)).toMatchObject({ preset: 'calm-workspace' });
    expect(editor.getTheme()).toEqual(copper.theme);
    expect(editor.toCss('calm')).toBe(css);
  });

  it('needs a mounted editor to set and to show one, not to read the list', () => {
    initThemeEditorState(false);
    const checkpoint = editor.checkpoints.add('Here');
    cleanupThemeEditorState();
    expect(editor.checkpoints.list()).toHaveLength(1);
    expect(() => editor.checkpoints.add()).toThrow(/No CoarThemeEditor is mounted/);
    expect(() => editor.checkpoints.restore(checkpoint.id)).toThrow(/No CoarThemeEditor is mounted/);
  });

  it('the panel: two tabs, a list with the starting point first, and no reset button', async () => {
    initThemeEditorState(false);
    const panel = mount(CoarThemeEditorPanel, { attachTo: document.body });
    const tab = (name: string) => panel.findAll('[role="tab"]').find((button) => button.text().startsWith(name))!;
    expect(panel.findAll('.te-preset-card')).toHaveLength(PRESETS.length);
    expect(panel.find('.te-header').text()).not.toContain('Reset');

    await tab('Checkpoints').trigger('click');
    expect(panel.findAll('.te-preset-card')).toHaveLength(0);
    expect(panel.findAll('.te-checkpoint').map((entry) => entry.attributes('data-te-checkpoint'))).toEqual(['start']);
    expect(panel.find('[data-te-checkpoint="start"] [aria-current="true"]').exists()).toBe(true);

    // Somebody tries a preset, sets a checkpoint, tries another and comes back.
    await tab('Presets').trigger('click');
    await panel.findAll('.te-preset-card')[2].trigger('click');
    const tried = editor.getTheme();
    await tab('Checkpoints').trigger('click');
    await panel.find('.te-checkpoint-new input').setValue('Tried');
    const changes: CoarThemeEditorChange[] = [];
    const stop = editor.onChange((change) => changes.push(change));
    await panel.find('.te-checkpoint-new').trigger('submit');
    const [checkpoint] = editor.checkpoints.list();
    expect(checkpoint).toMatchObject({ name: 'Tried', by: 'user', theme: tried });
    expect(panel.find(`[data-te-checkpoint="${checkpoint.id}"] [aria-current="true"]`).exists()).toBe(true);

    await panel.find('[data-te-checkpoint="start"] .te-checkpoint-main').trigger('click');
    expect(editor.getState().preset).toBeNull();
    expect(document.getElementById('coar-theme-editor')).toBeNull();
    await panel.find(`[data-te-checkpoint="${checkpoint.id}"] .te-checkpoint-main`).trigger('click');
    await nextTick();
    expect(editor.getTheme()).toEqual(tried);
    // Chosen in the panel: a person's change.
    expect(changes.at(-1)?.source).toBe('user');
    stop();

    // A checkpoint a tool sets shows up, marked.
    editor.checkpoints.add('Proposal', { by: 'agent' });
    await nextTick();
    expect(panel.find('.te-checkpoint-by').text()).toBe('Agent');
    expect(tab('Checkpoints').text()).toContain('2');

    // Renaming with the keyboard returns to the entry; so does deleting, to the one that is left.
    await panel.find(`[aria-label="Rename Tried"]`).trigger('click');
    const rename = panel.find(`[data-te-checkpoint="${checkpoint.id}"] input`);
    await rename.setValue('Tried twice');
    await panel.find(`[data-te-checkpoint="${checkpoint.id}"] form`).trigger('submit');
    await nextTick();
    expect(editor.checkpoints.list().map((entry) => entry.name)).toEqual(['Proposal', 'Tried twice']);
    expect(document.activeElement?.textContent).toContain('Tried twice');
    await panel.find(`[aria-label="Delete Tried twice"]`).trigger('click');
    await nextTick();
    expect(editor.checkpoints.list().map((entry) => entry.name)).toEqual(['Proposal']);
    expect(document.activeElement?.textContent).toContain('Proposal');
    panel.unmount();
  });

  it('the panel is asked for a tab as for a section', async () => {
    initThemeEditorState(false);
    editor.open('checkpoints');
    const panel = mount(CoarThemeEditorPanel, { attachTo: document.body });
    await nextTick();
    expect(panel.find('#te-tabpanel-checkpoints').exists()).toBe(true);
    editor.open('presets');
    await nextTick();
    expect(panel.find('#te-tabpanel-presets').exists()).toBe(true);
    panel.unmount();
  });
});
