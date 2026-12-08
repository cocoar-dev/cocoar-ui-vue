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
  /** The part of the state and of a patch that takes its value: for a control always `controls`. */
  source: 'controls';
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

/**
 * One thing of a theme that is set by name, whichever part of the state holds its value:
 * a control, a single value of the loaded theme, or the palette step of a colour role.
 */
export interface CoarThemeInput extends Omit<CoarThemeControl, 'id' | 'source' | 'type' | 'default'> {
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
  /**
   * `css`: a `length` (`15px`; `min` and `max` are the pixels a slider of the panel reaches), a
   * `number` (`500`), a `color-pair`, `light-dark(#rrggbb, #rrggbb)`, or a `choice`: one of
   * `options`, which are what the panel offers, not all a theme may hold.
   */
  format?: 'length' | 'number' | 'color-pair' | 'choice';
  /** Not there for `css`: the loaded theme decides it. */
  default?: string | number | { palette: SemanticPalette; step: number };
  palettes?: readonly SemanticPalette[];
  steps?: readonly number[];
}

/** A section of the panel: what it is called and what it is about. */
export interface CoarThemeSection {
  id: PanelSection;
  label: string;
  hint: string;
}

// ── What each input is ────────────────────────────────────────

type Placed = 'section' | 'group' | 'level';
type Details = Omit<CoarThemeControl, 'id' | 'source' | 'default' | 'tokens' | 'keywords' | Placed> & { keywords?: string[] };

const tokenOf = new Map<CoarThemeControlId, string>([
  ['accent', '--coar-theme-accent'],
  ['fieldPaddingX', '--coar-field-padding-x'],
  ['fontBody', '--coar-font-family-body'],
  ['fontTitle', '--coar-font-family-title'],
  ...SCALE_TOKENS.map(([id, token]): [CoarThemeControlId, string] => [id, token]),
  ...COMPONENT_TOKENS,
]);

const color = (label: string, description: string, keywords: string[]): Details =>
  ({ label, type: 'color', keywords, description });
const radiusStep = (label: string): Details => ({
  label, type: 'number', unit: 'px', ...CONTROL_RANGES.radius, keywords: ['corner'],
  description: `The ${label} step of the radius scale; component radii name a step.`,
});
const spacingStep = (label: string): Details => ({
  label, type: 'number', unit: 'px', ...CONTROL_RANGES.spacing, keywords: ['padding', 'gap'],
  description: `The ${label} step of the spacing scale: padding and gaps of every component.`,
});
/** `of` names what it rounds, for the description. */
const radius = (label: string, of: string, keywords: string[], options = RADIUS_OPTIONS): Details => ({
  label, type: 'select', options, keywords: [...keywords, 'corner', 'radius'],
  description: `Corner radius of ${of}, as a step of the radius scale.`,
});
const shadow = (label: string, of: string, keywords: string[]): Details => ({
  label, type: 'select', options: SHADOW_OPTIONS, keywords: [...keywords, 'shadow', 'elevation'],
  description: `Shadow of ${of}.`,
});
const font = (label: string, suggestions: string[], description: string): Details =>
  ({ label, type: 'font', suggestions, keywords: ['typeface', 'family'], description });

const CONTROL_DETAILS: Record<CoarThemeControlId, Details> = {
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
    label: 'Density', type: 'select', options: DENSITY_OPTIONS,
    keywords: ['padding', 'button', 'field', 'compact', 'comfortable'],
    description: 'Scales the horizontal padding of buttons and fields.',
  },
  buttonRadius: radius('Buttons', 'buttons, segmented controls and pagination', ['button', 'segmented control', 'pagination']),
  inputRadius: radius('Inputs', 'text, number, select and date inputs', ['input', 'field', 'select', 'date picker']),
  fieldPaddingX: {
    label: 'Field padding', type: 'number', unit: 'px', nullable: true, ...CONTROL_RANGES.fieldPaddingX,
    keywords: ['input', 'field', 'select'],
    description: 'Horizontal padding inside fields. null: every field keeps its own padding.',
  },
  tagRadius: radius('Tags', 'tags', ['tag', 'chip']),
  badgeRadius: radius('Badges', 'badges', ['badge']),
  cardRadius: radius('Cards', 'cards', ['card', 'panel']),
  menuRadius: radius('Menus', 'menus', ['menu']),
  popoverRadius: radius('Popovers', 'popovers and popconfirms', ['popover', 'popconfirm']),
  dropdownRadius: radius('Dropdowns', 'select dropdown panels', ['select', 'dropdown'], DROPDOWN_RADIUS_OPTIONS),
  dialogRadius: radius('Dialogs', 'dialogs', ['dialog', 'modal']),
  toastRadius: radius('Toasts', 'toasts', ['toast', 'notification']),
  cardShadow: shadow('Cards', 'elevated cards', ['card']),
  menuShadow: shadow('Menus', 'menus', ['menu']),
  popoverShadow: shadow('Popovers', 'popovers', ['popover']),
  dropdownShadow: shadow('Dropdowns', 'select dropdown panels', ['select', 'dropdown']),
  dialogShadow: shadow('Dialogs', 'dialogs', ['dialog', 'modal']),
  toastShadow: shadow('Toasts', 'toasts', ['toast', 'notification']),
  fontBody: font('Body font', FONT_OPTIONS_BODY, 'Family of body text, controls and headings. The theme names it; the app loads it.'),
  fontTitle: font('Title font', FONT_OPTIONS_TITLE, 'Family of display, title and subtitle text. The theme names it; the app loads it.'),
  motionScale: {
    label: 'Speed', type: 'number', unit: 'x', ...CONTROL_RANGES.motionScale,
    keywords: ['animation', 'transition', 'duration'],
    description: 'Multiplies every transition duration. 0: no motion.',
  },
};

const FORMAT: Record<RoleValueEntry['kind'], NonNullable<CoarThemeInput['format']>> =
  { length: 'length', number: 'number', pair: 'color-pair', choice: 'choice' };
const FORMAT_TEXT: Record<NonNullable<CoarThemeInput['format']>, string> = {
  length: 'A CSS length as text, such as 15px.',
  number: 'A number as text, such as 500.',
  'color-pair': 'The colour of light and of dark as text: light-dark(#rrggbb, #rrggbb).',
  choice: 'The value of one of the options, as text.',
};
const VALUE_KEYWORDS: Record<string, string[]> = {
  '--coar-body-base-size': ['font size', 'paragraph'],
  '--coar-ui-font-size': ['font size', 'button', 'label'],
  '--coar-field-font-size': ['font size', 'input', 'select'],
  '--coar-caption-font-size': ['font size', 'hint', 'help text'],
  '--coar-ui-font-weight': ['font weight', 'button', 'bold'],
  '--coar-label-font-weight': ['font weight', 'form field', 'bold'],
  '--coar-component-xs-height': ['button', 'input', 'size'],
  '--coar-component-s-height': ['button', 'input', 'size'],
  '--coar-component-m-height': ['button', 'input', 'size'],
  '--coar-component-l-height': ['button', 'input', 'size'],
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
  '--coar-text-neutral-tertiary': ['text colour', 'muted', 'hint', 'placeholder'],
  '--coar-text-neutral-disabled': ['text colour', 'disabled'],
  '--coar-icon-neutral-primary': ['icon colour'],
  '--coar-icon-neutral-secondary': ['icon colour', 'muted'],
  '--coar-border-neutral': ['border', 'card', 'outline', 'line'],
  '--coar-border-neutral-secondary': ['border', 'outline', 'line'],
  '--coar-checkbox-radius': ['corner', 'radius', 'checkbox'],
  '--coar-sidebar-item-radius': ['corner', 'radius', 'sidebar', 'navigation'],
  '--coar-spacing-xxs': ['padding', 'gap'],
  '--coar-card-padding': ['card', 'spacing'],
  '--coar-dialog-padding': ['dialog', 'modal', 'spacing'],
  '--coar-body-bold-weight': ['font weight', 'strong'],
  '--coar-body-base-line-height': ['leading', 'paragraph'],
  '--coar-titles-display-size': ['font size', 'heading', 'hero'],
  '--coar-titles-title-size': ['font size', 'heading', 'page title'],
  '--coar-titles-subtitle-size': ['font size', 'heading'],
  '--coar-headings-heading-size': ['font size', 'section'],
  '--coar-headings-subheading-size': ['font size', 'section'],
  '--coar-titles-title-weight': ['font weight', 'heading', 'bold'],
  '--coar-headings-heading-weight': ['font weight', 'section', 'bold'],
  '--coar-focus-width': ['outline', 'keyboard'],
  '--coar-focus-offset': ['outline', 'keyboard'],
  '--coar-ease-out': ['animation', 'transition', 'curve'],
  '--coar-menu-item-gap': ['menu', 'spacing'],
  '--coar-menu-item-background-hover': ['menu', 'background'],
  '--coar-menu-item-background-active': ['menu', 'background', 'selected'],
  '--coar-sidebar-background': ['sidebar', 'navigation'],
  '--coar-sidebar-item-gap': ['sidebar', 'navigation', 'spacing'],
  '--coar-data-grid-header-font-weight': ['data grid', 'table', 'font weight'],
  '--coar-data-grid-header-text-color': ['data grid', 'table', 'text colour'],
  '--coar-switch-m-track-width': ['switch', 'toggle', 'size'],
  '--coar-navbar-height': ['navbar', 'navigation', 'header', 'size'],
  '--coar-pagination-font-size': ['pagination', 'font size'],
};

type Unplaced = Omit<CoarThemeInput, Placed>;

/** Every input by its id, before the panel gives it a place. */
const DEFINED = new Map<string, Unplaced>([
  ...CONTROL_KEYS.map((id): Unplaced => ({
    id,
    source: 'controls',
    keywords: [],
    ...CONTROL_DETAILS[id],
    default: DEFAULTS[id],
    tokens: id === 'motionScale'
      ? Object.keys(BASE_DURATIONS).map((name) => `--coar-duration-${name}`)
      : [tokenOf.get(id)!],
  })),
  ...ROLE_VALUE_GROUPS.flatMap((group) => group.entries.map((entry): Unplaced => ({
    id: entry.token,
    source: 'roleValues',
    label: entry.label,
    type: 'css',
    format: FORMAT[entry.kind],
    ...(entry.range && { ...entry.range, unit: 'px' as const }),
    ...(entry.options && { options: entry.options }),
    tokens: [entry.token],
    keywords: VALUE_KEYWORDS[entry.token] ?? [],
    description: `${FORMAT_TEXT[FORMAT[entry.kind]]} Any other CSS value is taken too; without a value the preset decides.`,
  }))),
  ...SEMANTIC_GROUPS.flatMap((group) => group.entries.map((entry): Unplaced => ({
    id: entry.token,
    source: 'semantic',
    label: entry.label,
    type: 'palette-step',
    default: { palette: entry.defaultPalette, step: entry.defaultStep },
    palettes: SEMANTIC_PALETTES,
    steps: SEMANTIC_STEPS,
    tokens: [entry.token],
    keywords: [group.label.toLowerCase(), 'colour role'],
    description: `The palette step of "${entry.label}" among the ${group.label.toLowerCase()} colours, set for light and for dark.`,
  }))),
].map((input) => [input.id, input]));

// ── Where the panel shows it ──────────────────────────────────

/** Not what a first look is made of: a step at the edge of a scale, one overlay, a value that follows from others. */
const ADVANCED = new Set<string>([
  'radiusXxs', 'radiusXs', 'radiusXl', 'spacingXl', 'badgeRadius', 'menuRadius', 'popoverRadius', 'dropdownRadius', 'toastRadius',
  'menuShadow', 'popoverShadow', 'dropdownShadow', 'toastShadow',
  '--coar-component-xs-height', '--coar-interactive-row-height', '--coar-control-radius', '--coar-panel-radius',
  '--coar-surface-input-inline-hover', '--coar-surface-input-inline-active',
  '--coar-text-neutral-disabled', '--coar-icon-neutral-primary', '--coar-icon-neutral-secondary', '--coar-border-neutral-secondary',
  '--coar-checkbox-radius', '--coar-sidebar-item-radius', '--coar-spacing-xxs', '--coar-dialog-padding',
  '--coar-body-bold-weight', '--coar-titles-display-size', '--coar-titles-subtitle-size', '--coar-headings-subheading-size',
  '--coar-headings-heading-weight', '--coar-focus-offset', '--coar-ease-out',
]);
/** What belongs to one component is advanced as a whole. */
const ADVANCED_SECTIONS = new Set<PanelSection>(['components']);

/** The panel from top to bottom: its sections by what somebody means to change, their groups, the inputs in each. */
const LAYOUT: (CoarThemeSection & { groups: [label: string, ids: string[]][] })[] = [
  {
    id: 'brand', label: 'Brand', hint: 'accent and status colours',
    groups: [
      ['Brand color', ['accent']],
      ['Status colors', ['success', 'error', 'warning', 'info']],
      ...SEMANTIC_GROUPS.map((group): [string, string[]] => [`${group.label} roles`, group.entries.map((entry) => entry.token)]),
    ],
  },
  {
    id: 'surfaces', label: 'Surfaces & text', hint: 'grounds, text and lines, light and dark',
    groups: [
      ['Surfaces', [
        '--coar-background-neutral-primary', '--coar-background-neutral-secondary', '--coar-background-neutral-tertiary',
        '--coar-surface-input-inline-hover', '--coar-surface-input-inline-active',
      ]],
      ['Text and icons', [
        '--coar-text-neutral-primary', '--coar-text-neutral-secondary', '--coar-text-neutral-tertiary', '--coar-text-neutral-disabled',
        '--coar-icon-neutral-primary', '--coar-icon-neutral-secondary',
      ]],
      ['Lines', ['--coar-border-neutral-tertiary', '--coar-border-neutral', '--coar-border-neutral-secondary', '--coar-border-input']],
    ],
  },
  {
    id: 'shape', label: 'Shape', hint: 'corner radii',
    groups: [
      ['Radius scale', ['radiusXxs', 'radiusXs', 'radiusS', 'radiusM', 'radiusL', 'radiusXl']],
      ['Step of each component', [
        'buttonRadius', 'inputRadius', 'cardRadius', 'tagRadius', 'badgeRadius', 'menuRadius', 'popoverRadius', 'dropdownRadius',
        'dialogRadius', 'toastRadius', '--coar-checkbox-radius', '--coar-sidebar-item-radius',
        '--coar-control-radius', '--coar-panel-radius',
      ]],
    ],
  },
  {
    id: 'space', label: 'Space & size', hint: 'spacing, density, control heights',
    groups: [
      ['Spacing scale', ['--coar-spacing-xxs', 'spacingXs', 'spacingS', 'spacingM', 'spacingL', 'spacingXl']],
      ['Controls', [
        'density', '--coar-component-xs-height', '--coar-component-s-height', '--coar-component-m-height', '--coar-component-l-height',
        '--coar-interactive-row-height', 'fieldPaddingX',
      ]],
      ['Containers', ['--coar-panel-padding', '--coar-content-gap', '--coar-card-padding', '--coar-dialog-padding']],
    ],
  },
  {
    id: 'type', label: 'Type', hint: 'fonts, sizes, weights',
    groups: [
      ['Font families', ['fontBody', 'fontTitle']],
      ['Text', [
        '--coar-body-base-size', '--coar-ui-font-size', '--coar-field-font-size', '--coar-caption-font-size',
        '--coar-ui-font-weight', '--coar-label-font-weight', '--coar-body-bold-weight', '--coar-body-base-line-height',
      ]],
      ['Headings and titles', [
        '--coar-titles-display-size', '--coar-titles-title-size', '--coar-titles-subtitle-size',
        '--coar-headings-heading-size', '--coar-headings-subheading-size',
        '--coar-titles-title-weight', '--coar-headings-heading-weight',
      ]],
    ],
  },
  {
    id: 'depth', label: 'Depth', hint: 'shadows and the focus ring',
    groups: [
      ['Shadows', ['cardShadow', 'menuShadow', 'popoverShadow', 'dropdownShadow', 'dialogShadow', 'toastShadow']],
      ['Focus ring', ['--coar-focus-color', '--coar-focus-width', '--coar-focus-offset']],
    ],
  },
  {
    id: 'motion', label: 'Motion', hint: 'speed of transitions',
    groups: [['', ['motionScale', '--coar-ease-out']]],
  },
  {
    id: 'components', label: 'Components', hint: 'what belongs to one component',
    groups: [
      ['Menu', ['--coar-menu-item-gap', '--coar-menu-item-background-hover', '--coar-menu-item-background-active']],
      ['Sidebar', ['--coar-sidebar-background', '--coar-sidebar-item-gap']],
      ['Data grid', ['--coar-data-grid-header-font-weight', '--coar-data-grid-header-text-color']],
      ['Switch, navbar, pagination', ['--coar-switch-m-track-width', '--coar-navbar-height', '--coar-pagination-font-size']],
    ],
  },
];

/** The sections of the controls, in the order of the panel. */
export const THEME_SECTIONS: readonly CoarThemeSection[] = LAYOUT.map(({ id, label, hint }) => ({ id, label, hint }));

/**
 * Everything of a theme that is set by name, as one list in the order of the panel: the controls,
 * the values of the loaded theme and the colour roles. The panel is built from it. The curve of a
 * palette step and the colours of one scheme (`palette`, `schemeColors`) are set per palette, not by name.
 */
export const THEME_INPUTS: readonly CoarThemeInput[] = LAYOUT.flatMap((section) =>
  section.groups.flatMap(([group, ids]) => ids.map((id): CoarThemeInput => ({
    ...DEFINED.get(id)!,
    section: section.id,
    group,
    level: DEFINED.get(id)!.source === 'semantic' || ADVANCED.has(id) || ADVANCED_SECTIONS.has(section.id) ? 'advanced' : 'basic',
  }))));

/** The controls among the inputs, in the order of the state's `controls`. */
export const THEME_CONTROLS: readonly CoarThemeControl[] = CONTROL_KEYS.map((id) =>
  THEME_INPUTS.find((input) => input.id === id) as CoarThemeControl);
