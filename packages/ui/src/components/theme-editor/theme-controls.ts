import {
  BASE_DURATIONS, COMPONENT_TOKENS, CONTROL_KEYS, CONTROL_RANGES, DEFAULTS, DENSITY_OPTIONS, DROPDOWN_RADIUS_OPTIONS,
  FONT_OPTIONS_BODY, FONT_OPTIONS_TITLE, RADIUS_OPTIONS, ROLE_VALUE_GROUPS, SCALE_TOKENS, SEMANTIC_GROUPS, SEMANTIC_PALETTES,
  SEMANTIC_STEPS, SHADOW_OPTIONS,
  type PanelSection, type RoleValueEntry, type SemanticPalette, type ThemeControls,
} from './theme-editor-state';

export type CoarThemeControlId = keyof ThemeControls;

/**
 * `basic`: changes many components at once, what a brief for a look names. `advanced`: one step
 * at the edge of a scale, one component, or one colour role.
 */
export type CoarThemeInputLevel = 'basic' | 'advanced';

/** One control of the Theme Editor as data: what it is, what it accepts, what it writes. */
export interface CoarThemeControl {
  id: CoarThemeControlId;
  label: string;
  /** The section of the panel that shows it. */
  section: PanelSection;
  /** The heading it stands under in its section; empty where the section has none. */
  group: string;
  level: CoarThemeInputLevel;
  /** `color`: `#rrggbb`. `number`: within `min`/`max`. `select`: one of `options`. `font`: a family name. */
  type: 'color' | 'number' | 'select' | 'font';
  /** The value of the default look (the Enterprise preset). */
  default: string | number;
  min?: number;
  max?: number;
  step?: number;
  unit?: 'px' | 'x';
  options?: { label: string; value: string | number }[];
  /** `font`: the families the panel lists; any other family name is accepted too. */
  suggestions?: string[];
  /** `null` is a value: the control is off and components keep their own. */
  nullable?: boolean;
  /** The tokens the control writes. */
  tokens: string[];
  /** Other words somebody looks for it by, such as the components it changes. */
  keywords: string[];
  description: string;
}

const tokenOf = new Map<CoarThemeControlId, string>([
  ['accent', '--coar-theme-accent'],
  ['fieldPaddingX', '--coar-field-padding-x'],
  ['fontBody', '--coar-font-family-body'],
  ['fontTitle', '--coar-font-family-title'],
  ...SCALE_TOKENS.map(([id, token]): [CoarThemeControlId, string] => [id, token]),
  ...COMPONENT_TOKENS,
]);

type Details = Omit<CoarThemeControl, 'id' | 'default' | 'tokens' | 'group' | 'level' | 'keywords'> & { group?: string; keywords?: string[] };

const color = (label: string, description: string, keywords: string[] = []): Details =>
  ({ label, section: 'brand', group: label === 'Accent' ? 'Brand color' : 'Status colors', type: 'color', keywords, description });
const radiusStep = (label: string): Details => ({
  label, section: 'radius', type: 'number', unit: 'px', ...CONTROL_RANGES.radius,
  description: `The ${label} step of the radius scale; component radii name a step.`,
});
const spacingStep = (label: string): Details => ({
  label, section: 'spacing', type: 'number', unit: 'px', ...CONTROL_RANGES.spacing,
  description: `The ${label} step of the spacing scale: padding and gaps of every component.`,
});
const radius = (label: string, section: PanelSection, keywords: string[], options = RADIUS_OPTIONS): Details => ({
  label, section, group: 'Corner radius', type: 'select', options, keywords,
  description: `Corner radius of ${label}, as a step of the radius scale.`,
});
const shadow = (label: string, section: PanelSection, keywords: string[]): Details => ({
  label, section, group: 'Shadow', type: 'select', options: SHADOW_OPTIONS, keywords: [...keywords, 'elevation', 'depth'],
  description: `Shadow of ${label}.`,
});
const font = (label: string, suggestions: string[], description: string): Details =>
  ({ label, section: 'typography', group: 'Font families', type: 'font', suggestions, keywords: ['typeface', 'family'], description });

const DETAILS: Record<CoarThemeControlId, Details> = {
  accent: color('Accent', 'The brand colour: primary actions, selection, links. Its palette (50-900) is derived from it.', ['brand', 'primary', 'button', 'link', 'selection']),
  success: color('Success', 'Base colour of the success palette.', ['green', 'status']),
  error: color('Error', 'Base colour of the error palette, and of danger actions.', ['danger', 'red', 'status']),
  warning: color('Warning', 'Base colour of the warning palette.', ['amber', 'status']),
  info: color('Info', 'Base colour of the info palette (slate by default).', ['slate', 'neutral', 'status']),
  radiusXxs: radiusStep('XXS'),
  radiusXs: radiusStep('XS'),
  radiusS: radiusStep('S'),
  radiusM: radiusStep('M'),
  radiusL: radiusStep('L'),
  radiusXl: radiusStep('XL'),
  spacingXs: spacingStep('XS'),
  spacingS: spacingStep('S'),
  spacingM: spacingStep('M'),
  spacingL: spacingStep('L'),
  spacingXl: spacingStep('XL'),
  density: {
    label: 'Component density', section: 'spacing', group: 'Component density', type: 'select', options: DENSITY_OPTIONS,
    keywords: ['padding', 'button', 'field', 'compact', 'comfortable'],
    description: 'Scales the horizontal padding of buttons and fields.',
  },
  buttonRadius: radius('buttons, segmented controls and pagination', 'buttons', ['button', 'segmented control', 'pagination']),
  inputRadius: radius('text, number, select and date inputs', 'inputs', ['input', 'field', 'select', 'date picker']),
  fieldPaddingX: {
    label: 'Field padding', section: 'inputs', group: 'Field padding', type: 'number', unit: 'px', nullable: true,
    ...CONTROL_RANGES.fieldPaddingX, keywords: ['input', 'field', 'select'],
    description: 'Horizontal padding inside fields. null: every field keeps its own padding.',
  },
  tagRadius: radius('tags', 'tags', ['tag', 'chip']),
  badgeRadius: radius('badges', 'tags', ['badge']),
  cardRadius: radius('cards', 'cards', ['card', 'panel']),
  menuRadius: radius('menus', 'overlays', ['menu']),
  popoverRadius: radius('popovers and popconfirms', 'overlays', ['popover', 'popconfirm']),
  dropdownRadius: radius('select dropdown panels', 'overlays', ['select', 'dropdown'], DROPDOWN_RADIUS_OPTIONS),
  dialogRadius: radius('dialogs', 'dialogs', ['dialog', 'modal']),
  toastRadius: radius('toasts', 'dialogs', ['toast', 'notification']),
  cardShadow: shadow('elevated cards', 'cards', ['card']),
  menuShadow: shadow('menus', 'overlays', ['menu']),
  popoverShadow: shadow('popovers', 'overlays', ['popover']),
  dropdownShadow: shadow('select dropdown panels', 'overlays', ['select', 'dropdown']),
  dialogShadow: shadow('dialogs', 'dialogs', ['dialog', 'modal']),
  toastShadow: shadow('toasts', 'dialogs', ['toast', 'notification']),
  fontBody: font('Body font', FONT_OPTIONS_BODY, 'Family of body text, controls and headings. The theme names it; the app loads it.'),
  fontTitle: font('Title font', FONT_OPTIONS_TITLE, 'Family of display, title and subtitle text. The theme names it; the app loads it.'),
  motionScale: {
    label: 'Motion speed', section: 'motion', group: 'Animation speed', type: 'number', unit: 'x', ...CONTROL_RANGES.motionScale,
    keywords: ['animation', 'transition', 'duration'],
    description: 'Multiplies every transition duration. 0: no motion.',
  },
};

/** Steps at the edge of a scale and single overlays: not what a first look is made of. */
const ADVANCED_CONTROLS = new Set<CoarThemeControlId>([
  'radiusXxs', 'radiusXs', 'radiusXl', 'spacingXl', 'badgeRadius', 'menuRadius', 'popoverRadius', 'dropdownRadius', 'toastRadius',
  'menuShadow', 'popoverShadow', 'dropdownShadow', 'toastShadow',
]);

/**
 * Every control of the Theme Editor, in the order of the panel. The panel and this list
 * read their options and ranges from the same constants.
 */
export const THEME_CONTROLS: readonly CoarThemeControl[] = CONTROL_KEYS.map((id) => ({
  id,
  group: '',
  keywords: [],
  ...DETAILS[id],
  level: ADVANCED_CONTROLS.has(id) ? 'advanced' : 'basic',
  default: DEFAULTS[id],
  tokens: id === 'motionScale'
    ? Object.keys(BASE_DURATIONS).map((name) => `--coar-duration-${name}`)
    : [tokenOf.get(id)!],
}));

/**
 * One thing of a theme that is set by name, whichever part of the state holds its value:
 * a control, a single value of the loaded theme, or the palette step of a colour role.
 */
export interface CoarThemeInput extends Omit<CoarThemeControl, 'id' | 'type' | 'default'> {
  /** The id of a control; for the other two the token. */
  id: string;
  /** The part of the state and of a patch that takes its value: `controls[id]`, `roleValues[id]` or `semantic.<scheme>[id]`. */
  source: 'controls' | 'roleValues' | 'semantic';
  /**
   * The types of a control, and:
   * `css`: a CSS value as text, in the `format` named.
   * `palette-step`: `{ palette, step }`, one of `palettes` and one of `steps`.
   */
  type: CoarThemeControl['type'] | 'css' | 'palette-step';
  /** `css`: a `length` (`15px`), a `number` (`500`) or a `color-pair`, `light-dark(#rrggbb, #rrggbb)`. */
  format?: 'length' | 'number' | 'color-pair';
  /** Not there for `css`: the loaded theme decides it. */
  default?: string | number | { palette: SemanticPalette; step: number };
  palettes?: readonly SemanticPalette[];
  steps?: readonly number[];
}

const FORMAT: Record<RoleValueEntry['kind'], NonNullable<CoarThemeInput['format']>> =
  { length: 'length', number: 'number', pair: 'color-pair' };
const FORMAT_TEXT: Record<NonNullable<CoarThemeInput['format']>, string> = {
  length: 'A CSS length as text, such as 15px.',
  number: 'A number as text, such as 500.',
  'color-pair': 'The colour of light and of dark as text: light-dark(#rrggbb, #rrggbb).',
};
/** Values of a theme somebody rarely turns: a single size, and what follows from others by default. */
const ADVANCED_VALUES = new Set([
  '--coar-component-xs-height', '--coar-interactive-row-height', '--coar-control-radius', '--coar-panel-radius',
  '--coar-surface-input-inline-hover', '--coar-surface-input-inline-active',
]);
const VALUE_KEYWORDS: Record<string, string[]> = {
  '--coar-body-base-size': ['font size', 'paragraph'],
  '--coar-ui-font-size': ['font size', 'button', 'label'],
  '--coar-field-font-size': ['font size', 'input', 'select'],
  '--coar-caption-font-size': ['font size', 'hint', 'help text'],
  '--coar-ui-font-weight': ['font weight', 'button', 'bold'],
  '--coar-label-font-weight': ['font weight', 'form field', 'bold'],
  '--coar-component-xs-height': ['height', 'button', 'input', 'size'],
  '--coar-component-s-height': ['height', 'button', 'input', 'size'],
  '--coar-component-m-height': ['height', 'button', 'input', 'size'],
  '--coar-component-l-height': ['height', 'button', 'input', 'size'],
  '--coar-interactive-row-height': ['height', 'list', 'menu', 'option'],
  '--coar-panel-padding': ['card', 'dialog', 'spacing'],
  '--coar-content-gap': ['card', 'dialog', 'spacing'],
  '--coar-control-radius': ['corner', 'button', 'input'],
  '--coar-panel-radius': ['corner', 'card', 'dialog'],
  '--coar-background-neutral-primary': ['background', 'card', 'page'],
  '--coar-background-neutral-secondary': ['background', 'page', 'ground'],
  '--coar-background-neutral-tertiary': ['background', 'hover'],
  '--coar-text-neutral-primary': ['text colour'],
  '--coar-text-neutral-secondary': ['text colour', 'muted'],
  '--coar-border-neutral-tertiary': ['border', 'separator', 'line'],
  '--coar-border-input': ['border', 'input', 'select'],
  '--coar-focus-color': ['outline', 'keyboard'],
  '--coar-surface-input-inline-hover': ['background', 'input', 'table cell'],
  '--coar-surface-input-inline-active': ['background', 'input', 'table cell'],
};

/**
 * Everything of a theme that is set by name, as one list: the controls, the values of the loaded
 * theme and the colour roles. The curve of a palette step and the colours of one scheme
 * (`palette`, `schemeColors`) are set per palette, not by name.
 */
export const THEME_INPUTS: readonly CoarThemeInput[] = [
  ...THEME_CONTROLS.map((control): CoarThemeInput => ({ ...control, source: 'controls' })),
  ...ROLE_VALUE_GROUPS.flatMap((group) => group.entries.map((entry): CoarThemeInput => ({
    id: entry.token,
    source: 'roleValues',
    label: entry.label,
    section: 'theme-values',
    group: group.label,
    level: ADVANCED_VALUES.has(entry.token) ? 'advanced' : 'basic',
    type: 'css',
    format: FORMAT[entry.kind],
    tokens: [entry.token],
    keywords: VALUE_KEYWORDS[entry.token] ?? [],
    description: `${FORMAT_TEXT[FORMAT[entry.kind]]} Any other CSS value is taken too; without a value the preset decides.`,
  }))),
  ...SEMANTIC_GROUPS.flatMap((group) => group.entries.map((entry): CoarThemeInput => ({
    id: entry.token,
    source: 'semantic',
    label: entry.label,
    section: 'semantic',
    group: group.label,
    level: 'advanced',
    type: 'palette-step',
    default: { palette: entry.defaultPalette, step: entry.defaultStep },
    palettes: SEMANTIC_PALETTES,
    steps: SEMANTIC_STEPS,
    tokens: [entry.token],
    keywords: [group.label.toLowerCase(), 'colour role'],
    description: `The palette step of "${entry.label}" among the ${group.label.toLowerCase()} colours, set for light and for dark.`,
  }))),
];
