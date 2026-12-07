import {
  BASE_DURATIONS, COMPONENT_TOKENS, CONTROL_KEYS, CONTROL_RANGES, DEFAULTS, DENSITY_OPTIONS, DROPDOWN_RADIUS_OPTIONS,
  FONT_OPTIONS_BODY, FONT_OPTIONS_TITLE, RADIUS_OPTIONS, SCALE_TOKENS, SHADOW_OPTIONS,
  type PanelSection, type ThemeControls,
} from './theme-editor-state';

export type CoarThemeControlId = keyof ThemeControls;

/** One control of the Theme Editor as data: what it is, what it accepts, what it writes. */
export interface CoarThemeControl {
  id: CoarThemeControlId;
  label: string;
  /** The section of the panel that shows it. */
  section: PanelSection;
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

type Details = Omit<CoarThemeControl, 'id' | 'default' | 'tokens'>;

const color = (label: string, description: string): Details =>
  ({ label, section: 'brand', type: 'color', description });
const radiusStep = (label: string): Details => ({
  label, section: 'radius', type: 'number', unit: 'px', ...CONTROL_RANGES.radius,
  description: `The ${label} step of the radius scale; component radii name a step.`,
});
const spacingStep = (label: string): Details => ({
  label, section: 'spacing', type: 'number', unit: 'px', ...CONTROL_RANGES.spacing,
  description: `The ${label} step of the spacing scale: padding and gaps of every component.`,
});
const radius = (label: string, section: PanelSection, options = RADIUS_OPTIONS): Details => ({
  label, section, type: 'select', options, description: `Corner radius of ${label}, as a step of the radius scale.`,
});
const shadow = (label: string, section: PanelSection): Details => ({
  label, section, type: 'select', options: SHADOW_OPTIONS, description: `Shadow of ${label}.`,
});
const font = (label: string, suggestions: string[], description: string): Details =>
  ({ label, section: 'typography', type: 'font', suggestions, description });

const DETAILS: Record<CoarThemeControlId, Details> = {
  accent: color('Accent', 'The brand colour: primary actions, selection, links. Its palette (50-900) is derived from it.'),
  success: color('Success', 'Base colour of the success palette.'),
  error: color('Error', 'Base colour of the error palette, and of danger actions.'),
  warning: color('Warning', 'Base colour of the warning palette.'),
  info: color('Info', 'Base colour of the info palette (slate by default).'),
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
    label: 'Component density', section: 'spacing', type: 'select', options: DENSITY_OPTIONS,
    description: 'Scales the horizontal padding of buttons and fields.',
  },
  buttonRadius: radius('buttons, segmented controls and pagination', 'buttons'),
  inputRadius: radius('text, number, select and date inputs', 'inputs'),
  fieldPaddingX: {
    label: 'Field padding', section: 'inputs', type: 'number', unit: 'px', nullable: true, ...CONTROL_RANGES.fieldPaddingX,
    description: 'Horizontal padding inside fields. null: every field keeps its own padding.',
  },
  tagRadius: radius('tags', 'tags'),
  badgeRadius: radius('badges', 'tags'),
  cardRadius: radius('cards', 'cards'),
  menuRadius: radius('menus', 'overlays'),
  popoverRadius: radius('popovers and popconfirms', 'overlays'),
  dropdownRadius: radius('select dropdown panels', 'overlays', DROPDOWN_RADIUS_OPTIONS),
  dialogRadius: radius('dialogs', 'dialogs'),
  toastRadius: radius('toasts', 'dialogs'),
  cardShadow: shadow('elevated cards', 'cards'),
  menuShadow: shadow('menus', 'overlays'),
  popoverShadow: shadow('popovers', 'overlays'),
  dropdownShadow: shadow('select dropdown panels', 'overlays'),
  dialogShadow: shadow('dialogs', 'dialogs'),
  toastShadow: shadow('toasts', 'dialogs'),
  fontBody: font('Body font', FONT_OPTIONS_BODY, 'Family of body text, controls and headings. The theme names it; the app loads it.'),
  fontTitle: font('Title font', FONT_OPTIONS_TITLE, 'Family of display, title and subtitle text. The theme names it; the app loads it.'),
  motionScale: {
    label: 'Motion speed', section: 'motion', type: 'number', unit: 'x', ...CONTROL_RANGES.motionScale,
    description: 'Multiplies every transition duration. 0: no motion.',
  },
};

/**
 * Every control of the Theme Editor, in the order of the panel. The panel and this list
 * read their options and ranges from the same constants.
 */
export const THEME_CONTROLS: readonly CoarThemeControl[] = CONTROL_KEYS.map((id) => ({
  id,
  ...DETAILS[id],
  default: DEFAULTS[id],
  tokens: id === 'motionScale'
    ? Object.keys(BASE_DURATIONS).map((name) => `--coar-duration-${name}`)
    : [tokenOf.get(id)!],
}));
