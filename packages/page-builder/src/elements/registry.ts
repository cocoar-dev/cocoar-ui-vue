/**
 * The element-registry contract: one `PageElementDefinition` packages
 * everything the renderer and the builder need to know about one element
 * type. Built-ins and consumer elements ride the same contract — built-ins
 * are pre-registered, consumer registrations merge additively over them via
 * `PageConfig.elementTypes` (per-instance data; there is deliberately no global
 * `register()` so two builders with different registries can coexist).
 *
 * The definition splits into a renderer half (this object's top level —
 * everything a renderer-only app needs) and an optional `builder` half
 * (palette/canvas/inspector concerns). Contract packages should keep the two
 * in separate modules so renderer bundles never pull builder-only components.
 */
import { markRaw } from 'vue';
import type { Component, InjectionKey } from 'vue';
import type { CoreIconName } from '@cocoar/vue-ui';
import type { ActionValues } from '../context';
import type { ElementNode, ElementProps, PageConfig, PageValueType } from '../schema';
import { warnDev } from '../builder/operations';

/**
 * i18n (key, fallback) pair, translated at render time via
 * `t(key, undefined, fallback)` — consumer labels work without registering
 * translations, and localize when the consumer adds the key.
 */
export interface I18nText {
  key: string;
  fallback: string;
}

/** `t` of `useI18n()`: the text of a key, or the English one. */
export type Translate = (key: string, params?: Record<string, unknown>, fallback?: string) => string;

/** A text with values for its `{placeholders}`. */
export interface TranslatableText extends I18nText {
  params?: Record<string, unknown>;
}

/**
 * Value-model participation. Presence of this spec (plus a `name` on the
 * node) makes the element a managed field: it seeds defaults, joins
 * required/matchField gating, and its value is passed to actions.
 */
export interface ElementValueSpec<P extends ElementProps = ElementProps> {
  /**
   * Value types this element can edit — matched against
   * `PageFieldSpec.valueType` when a field contract is configured. Omitted =
   * unconstrained (compatible with every field). Built-ins declare theirs;
   * consumer elements should too, so they show up for the right DTO fields.
   */
  types?: PageValueType[];
  /**
   * Opt into the host-enforced string rules (`minLength`/`maxLength`/
   * `pattern` from `validation`) — they need the localized message pipeline
   * and the cached, crash-safe pattern compiler, so the host runs them. Only
   * meaningful for elements whose value is a string.
   */
  textRules?: boolean;
  /**
   * Whether a plain Enter inside this element may submit the page (fire the
   * page's default button) — only effective when the page root opts in via
   * `enterSubmits`. Single-line inputs declare true; multi-line/multi-value
   * elements (textarea, multi-select, OTP) stay false — as does everything
   * that leaves this undeclared. The function form decides per props bag
   * (text-input: only while `rows <= 1`).
   */
  submitOnEnter?: boolean | ((props: P) => boolean);
  /** Fallback default when the node carries no `defaultValue`. */
  defaultValue?: (props: P) => unknown;
  /**
   * Emptiness test for `validation.required`.
   * Default: `undefined | null | '' | false | []` count as empty.
   */
  isEmpty?: (value: unknown, props: P) => boolean;
  /**
   * Element-owned validation, run after `required`/`matchField`. Returns an
   * error message or null. Messages are the element author's responsibility
   * (including their localization).
   */
  validate?: (
    value: unknown,
    node: ElementNode<string, P>,
    values: ActionValues,
  ) => string | null;
}

/** A builder-lint finding for one node; `error` blocks nothing but renders prominently. */
export interface ElementLintIssue {
  severity: 'error' | 'warning';
  message: TranslatableText;
}

export interface PageElementQuickPropertyOption {
  value: string | number;
  label: I18nText;
}

export type QuickPropertyPath = `props.${string}` | `style.${string}` | `validation.${string}`;

/**
 * One optional Properties-Panel shortcut for Element Code. The path is a
 * mutable element-draft property; changing the control writes a deterministic,
 * locked assignment before the customer's free compute body.
 */
export interface PageElementQuickProperty {
  path: QuickPropertyPath;
  label: I18nText;
  /**
   * - `options`: list of `{ value, label }` rows
   * - `asset`: the host's asset picker (`config.pickAsset`), else the asset id as text
   * - `action`: `config.availableActions`, else the action id as text
   * - `context-array`: the array fields of `config.contextFields`, else the path as text
   */
  control: 'text' | 'boolean' | 'select' | 'options' | 'asset' | 'action' | 'context-array' | 'visibility' | 'enter';
  /** Explicit authoring contract; never inferred from the current value. */
  valueKind?: 'literal' | 'localized-text';
  options?: readonly PageElementQuickPropertyOption[];
}

/** One editable slot inside a {@link PageElementQuickCompound}. */
export interface PageElementQuickCompoundPart {
  /** Stable slot id. Also the sides key ('top' | 'right' | 'bottom' | 'left'). */
  key: string;
  label: I18nText;
  /** Own property. Omit when the compound is backed by one shorthand value. */
  path?: QuickPropertyPath;
  /** Rendered before the value in the collapsed summary, e.g. 'min'. */
  summaryPrefix?: string;
  placeholder?: string;
}

/**
 * Several related lengths presented as ONE row: a readable summary plus a
 * popover holding the individual inputs. Two shapes are supported, because the
 * schema models these cases differently:
 *
 * - `parts[].path` — separate properties bundled visually (min/height/max).
 * - `shorthand` — a single CSS shorthand property split into sides (padding).
 *
 * Both spend one row instead of three or four, which matters because the
 * inspector is the narrowest pane in the builder.
 */
export interface PageElementQuickCompound {
  control: 'compound';
  label: I18nText;
  /** Set for sides-style values; parts then address positions, not properties. */
  shorthand?: QuickPropertyPath;
  parts: readonly PageElementQuickCompoundPart[];
}

export type PageElementQuickEntry = PageElementQuickProperty | PageElementQuickCompound;

export function isQuickCompound(entry: PageElementQuickEntry): entry is PageElementQuickCompound {
  return (entry as PageElementQuickCompound).control === 'compound';
}

const quickLabel = (fallback: string): I18nText => ({
  key: `coar.pageBuilder.quick.${fallback.toLowerCase().replaceAll(' ', '')}`,
  fallback,
});

/** A choice has a key of its own: "hidden" of Overflow is another word than the property Hidden. */
const choices = <V extends string | number>(property: string, values: readonly V[], text = String as (value: V) => string) =>
  values.map((value) => ({
    value,
    label: { key: `coar.pageBuilder.option.${property}.${value}`, fallback: text(value) },
  }));

/** Shared descriptors are conveniences only; custom elements can define any supported path. */
export const QUICK_PROPERTY_PRESETS = {
  label: { path: 'props.label', label: quickLabel('Label'), control: 'text', valueKind: 'localized-text' },
  text: { path: 'props.text', label: quickLabel('Text'), control: 'text', valueKind: 'localized-text' },
  placeholder: { path: 'props.placeholder', label: quickLabel('Placeholder'), control: 'text', valueKind: 'localized-text' },
  disabled: { path: 'props.disabled', label: quickLabel('Disabled'), control: 'boolean' },
  required: { path: 'validation.required', label: quickLabel('Required'), control: 'boolean' },
  options: { path: 'props.options', label: quickLabel('Options'), control: 'options' },
  level: {
    path: 'props.level', label: quickLabel('Level'), control: 'select',
    options: choices('level', [1, 2, 3, 4, 5, 6], (value) => `H${value}`),
  },
  asset: { path: 'props.assetId', label: quickLabel('Image'), control: 'asset' },
  alt: { path: 'props.alt', label: quickLabel('Alt text'), control: 'text', valueKind: 'localized-text' },
  action: { path: 'props.action', label: quickLabel('Action'), control: 'action' },
  // Together with the page's `enterSubmits`, which the panel switches on with it.
  enter: { path: 'props.default', label: quickLabel('Triggered by Enter'), control: 'enter' },
  validates: { path: 'props.validates', label: quickLabel('Check fields first'), control: 'boolean' },
  contextArray: { path: 'props.contextPath', label: quickLabel('Data source'), control: 'context-array' },
  width: { path: 'style.width', label: quickLabel('Width'), control: 'text' },
  hidden: { path: 'style.hidden', label: quickLabel('Visible on'), control: 'visibility' },
  // Box geometry: no design-system semantics, constantly touched while laying
  // out, and the canvas shows the result immediately. Everything token-backed
  // (surface, radius, typography) stays code-only on purpose.
  size: {
    path: 'style.size', label: quickLabel('Size'), control: 'select',
    options: choices('size', ['fit', 'fill', 'grow', 'fixed']),
  },
  height: { path: 'style.height', label: quickLabel('Height'), control: 'text' },
  minHeight: { path: 'style.minHeight', label: quickLabel('Min height'), control: 'text' },
  maxHeight: { path: 'style.maxHeight', label: quickLabel('Max height'), control: 'text' },
  overflow: {
    path: 'style.overflow', label: quickLabel('Overflow'), control: 'select',
    options: choices('overflow', ['visible', 'hidden', 'clip', 'auto', 'scroll']),
  },
  gap: { path: 'style.gap', label: quickLabel('Gap'), control: 'text' },
  padding: { path: 'style.padding', label: quickLabel('Padding'), control: 'text' },
  variant: {
    path: 'props.variant', label: quickLabel('Variant'), control: 'select',
    options: choices('variant', ['primary', 'secondary', 'ghost', 'danger']),
  },
  direction: {
    path: 'style.direction', label: quickLabel('Direction'), control: 'select',
    options: choices('direction', ['column', 'row']),
  },
  align: {
    path: 'style.align', label: quickLabel('Align'), control: 'select',
    options: choices('align', ['start', 'center', 'end', 'stretch']),
  },
  justify: {
    path: 'style.justify', label: quickLabel('Justify'), control: 'select',
    options: choices('justify', ['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly']),
  },
} as const satisfies Record<string, PageElementQuickProperty>;

/**
 * Compound presets. Each spends one inspector row instead of three or four,
 * and keeps the rarely-touched bounds reachable without a code round-trip.
 */
export const QUICK_COMPOUND_PRESETS = {
  heightBox: {
    control: 'compound',
    label: quickLabel('Height'),
    parts: [
      { key: 'min', label: quickLabel('Min height'), path: 'style.minHeight', summaryPrefix: 'min', placeholder: 'e.g. 0, 240px' },
      { key: 'value', label: quickLabel('Height'), path: 'style.height', placeholder: 'e.g. auto, 100%' },
      { key: 'max', label: quickLabel('Max height'), path: 'style.maxHeight', summaryPrefix: 'max', placeholder: 'e.g. 100dvh' },
    ],
  },
  widthBox: {
    control: 'compound',
    label: quickLabel('Width'),
    parts: [
      { key: 'min', label: quickLabel('Min width'), path: 'style.minWidth', summaryPrefix: 'min', placeholder: 'e.g. 0, 240px' },
      { key: 'value', label: quickLabel('Width'), path: 'style.width', placeholder: 'e.g. 380px, 50%' },
      { key: 'max', label: quickLabel('Max width'), path: 'style.maxWidth', summaryPrefix: 'max', placeholder: 'e.g. 448px' },
    ],
  },
  paddingBox: {
    control: 'compound',
    label: quickLabel('Padding'),
    shorthand: 'style.padding',
    parts: [
      { key: 'top', label: quickLabel('Top'), placeholder: 'e.g. 16px' },
      { key: 'right', label: quickLabel('Right'), placeholder: 'e.g. 16px' },
      { key: 'bottom', label: quickLabel('Bottom'), placeholder: 'e.g. 16px' },
      { key: 'left', label: quickLabel('Left'), placeholder: 'e.g. 16px' },
    ],
  },
} as const satisfies Record<string, PageElementQuickCompound>;

/**
 * The page root is not a registered element, so its shortcuts live here. Its
 * code draft exposes `style` only — `props.*` and `validation.*` are rejected
 * by `setPageRootQuickProperty`. min-height plus justify/align is what makes a
 * card centre on a full-screen page, which is the common reason to reach for
 * the root at all.
 */
export const PAGE_ROOT_QUICK_PROPERTIES: readonly PageElementQuickEntry[] = [
  QUICK_PROPERTY_PRESETS.direction,
  QUICK_COMPOUND_PRESETS.paddingBox,
  QUICK_PROPERTY_PRESETS.gap,
  QUICK_PROPERTY_PRESETS.justify,
  QUICK_PROPERTY_PRESETS.align,
  // No size fields: the page is always exactly its host container, so offering
  // width/height here would only invite documents that fight their container.
  // Overflow stays — that is a real choice about content the host cannot hold.
  QUICK_PROPERTY_PRESETS.overflow,
];

/** Editor-only half: how the element appears in palette, canvas and inspector. */
export interface PageElementBuilderDefinition<P extends ElementProps = ElementProps> {
  label: I18nText;
  icon?: CoreIconName;
  /**
   * Palette/add-menu grouping. Defaults to 'element'. The 'element' group is
   * presented split: definitions WITH a value spec show under "Inputs" (the
   * offering `hideElementPicker` removes), the rest under "Elements".
   */
  group?: 'container' | 'element';
  /**
   * Props bag for a freshly dropped node. The host mints `id`, `name` and `children`.
   * `t` gives a text in the language of the Builder, so a new element starts in the author's.
   */
  defaults: (t: Translate) => P;
  /**
   * Canvas preview component (receives `{ node }`, mounted inert). Absent →
   * the canvas shows a neutral icon+label chip. Previews never receive the
   * runtime renderer context — they render from the node alone.
   */
  preview?: Component;
  /**
   * Editor for content the element owns as a source of its own, such as the
   * HTML and CSS of visual markup. Receives `{ node, patch }`; `patch(update)`
   * merges into the props bag with delete-on-empty semantics. For ordinary
   * props use `quickProperties`: they write Element Code.
   */
  inspector?: Component;
  inspectorTitle?: I18nText;
  /** The important properties, shown in the panel. Everything else is set in Element Code. */
  quickProperties?: readonly PageElementQuickEntry[];
  /** Authoring diagnostics, merged into the builder's validation panel. */
  lint?: (node: ElementNode<string, P>, config?: PageConfig) => ElementLintIssue[];
}

export interface PageElementDefinition<P extends ElementProps = ElementProps> {
  /** Runtime renderer. Receives `{ node }`; containers get children via the default slot. */
  renderer: Component;
  /**
   * Declares the shared ActionProps contract. The builder adds its universal
   * Action editor and validation; renderers fire through
   * `usePageElement().triggerElementAction()`.
   */
  action?: boolean;
  /** Presence = value-model participation (with `node.name`). */
  value?: ElementValueSpec<P>;
  /** Children + dropzones + container style fields. Defaults to false. */
  container?: boolean;
  /** Inline-natured leaf — host applies the width:fit-content treatment. Defaults to false. */
  inline?: boolean;
  /** Ingest healing for the props bag (untrusted JSON), run by `normalizePageSchema`. */
  normalizeProps?: (raw: unknown) => P;
  /** Editor half — omit in renderer-only bundles. */
  builder?: PageElementBuilderDefinition<P>;
}

/**
 * Keyed by element type (= the wire `type` string). The slot type is
 * intentionally `PageElementDefinition<any>` so definitions created with a
 * concrete `P` assign without erasing their own generic (composition sites
 * keep `keyof P` checking through `definePageElement`).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PageElementRegistry = Record<string, PageElementDefinition<any>>;

/** Consumer element keys: lowercase kebab, colon-free (survives the markdown embed grammar). */
export const ELEMENT_KEY_PATTERN = /^[a-z][a-z0-9-]*$/;

/**
 * Identity helper that preserves `P` inference for the definition's hooks and
 * marks the component fields raw (definitions travel through reactive config
 * objects; proxying a component definition is pure overhead).
 */
export function definePageElement<P extends ElementProps>(
  def: PageElementDefinition<P>,
): PageElementDefinition<P> {
  markRaw(def.renderer);
  if (def.builder?.preview) markRaw(def.builder.preview);
  if (def.builder?.inspector) markRaw(def.builder.inspector);
  if (def.container && def.builder?.preview) {
    warnDev(
      'element definition declares `container: true` AND `builder.preview` — the canvas ' +
        'renders the generic children body for containers, so the preview component is ' +
        'never mounted. Value+container elements work at runtime, but their own chrome ' +
        'is not previewed on the canvas (only in the Preview tab).',
    );
  }
  return def;
}

/**
 * App-wide default registry channel (`app.provide`). `PageConfig.elementTypes`
 * wins over it per instance. `Symbol.for` per the cross-package house
 * convention so duplicated module instances still share the channel.
 */
export const PAGE_ELEMENT_TYPES_KEY: InjectionKey<PageElementRegistry> =
  Symbol.for('coar:page-element-types') as InjectionKey<PageElementRegistry>;

/**
 * Additive merge: consumer entries extend the base (built-in) set. Shadowing
 * a base key is legal but almost always a mistake (a future built-in landing
 * on a consumer's key), so it warns in DEV. Returns a new object; inputs are
 * not mutated.
 */
export function mergeElementRegistries(
  base: PageElementRegistry,
  overlay?: PageElementRegistry,
): PageElementRegistry {
  if (!overlay) return { ...base };
  for (const key of Object.keys(overlay)) {
    if (key in base) {
      warnDev(
        `element registration "${key}" shadows an existing element of the same name — ` +
          'prefix consumer keys (e.g. "acme-rating") to keep them collision-free.',
      );
    } else if (!ELEMENT_KEY_PATTERN.test(key)) {
      warnDev(
        `element key "${key}" does not match ${ELEMENT_KEY_PATTERN} — ` +
          'keys must be lowercase kebab-case (colon-free) to stay portable.',
      );
    }
  }
  return { ...base, ...overlay };
}
