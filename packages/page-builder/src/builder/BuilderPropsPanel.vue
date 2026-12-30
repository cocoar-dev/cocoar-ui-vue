<script setup lang="ts">
import { computed, inject } from 'vue';
import { useI18n } from '@cocoar/vue-localization';
import {
  CoarIcon,
  CoarFormField,
  CoarTextInput,
  CoarCheckbox,
  CoarSelect,
  CoarButton,
  type CoarSelectOption,
} from '@cocoar/vue-ui';
import type { ButtonNode, LocalizedValue, PageBreakpoint, PageNode, NodeStyle, ElementNode, FieldValidation, PageRootNode, PageTranslations, PropertyBinding, TranslationBinding } from '../schema';
import { BUILDER_API, BUILDER_BREAKPOINT, BUILDER_COMPOSITIONS, BUILDER_CONFIG, BUILDER_LOCALE, BUILDER_LOGIC, BUILDER_FINDINGS } from './builderContext';
import type { NodePath } from './operations';
import { useMergedElements } from '../elements/useMergedElements';
import { compatibleFields, compatibleElementTypes } from '../elements/fieldContract';
import { isElementAllowed } from '../schema';
import { resolveNodeStyle } from '../responsive';
import { isExpressionBinding, isExpressionBindingEnabled } from '../runtimeBindings';
import { collectElementNames, elementNameBase, uniqueElementName } from './nodeDefaults';
import { applyPageCodeValues, elementCodeHasClickAction, hasCustomCode, readElementQuickProperties, setElementQuickProperty, setPageRootQuickProperty } from '../pageCode';
import {
  PAGE_ROOT_QUICK_PROPERTIES,
  isQuickCompound,
  type PageElementQuickCompound,
  type PageElementQuickEntry,
  type PageElementQuickProperty,
} from '../elements/registry';
import { breakpointLabel } from './breakpointLabel';
import { findingText } from './findingTexts';
import CompoundLengthProperty from './props/CompoundLengthProperty.vue';
import ActionField from './props/ActionField.vue';
import AssetField from './props/AssetField.vue';
import VisibilityField from './props/VisibilityField.vue';
import OptionsEditor, { type EditorOption } from './props/OptionsEditor.vue';
import { defaultPageLocale, isTranslationBinding, pageTranslationTemplate, translation, translationKeyFor } from '../translations';

defineOptions({ name: 'BuilderPropsPanel' });

const { t } = useI18n();

const builder = inject(BUILDER_API)!;
const config = inject(BUILDER_CONFIG);
const findings = inject(BUILDER_FINDINGS);
const activeBreakpoint = inject(BUILDER_BREAKPOINT)!;
const elements = useMergedElements(config);
const logic = inject(BUILDER_LOGIC);
const builderLocale = inject(BUILDER_LOCALE);
const compositions = inject(BUILDER_COMPOSITIONS);

const node = computed(() => builder.selectedNode.value);
const path = computed(() => builder.selectedPath.value ?? []);
const selectedCompositionRoot = computed(() => {
  const link = compositions?.selectedLink.value;
  if (!link || link.path.length !== path.value.length) return null;
  return link.path.every((part, index) => part === path.value[index]) ? link : null;
});
const selectedCompositionName = computed(() =>
  compositions?.selectedSummary.value?.name ?? selectedCompositionRoot.value?.reference.id ?? '',
);
const selectedCompositionVersions = computed<CoarSelectOption<string>[]>(() => {
  const link = selectedCompositionRoot.value;
  if (!link) return [];
  const versions = compositions?.selectedSummary.value?.versions ?? [link.reference.version];
  return [...new Set([link.reference.version, ...versions])].map((version) => ({ value: version, label: version }));
});

/** Registry definition for the selected node (undefined for `page`). */
const def = computed(() => (node.value ? elements.value[node.value.type] : undefined));

/** The selected node, narrowed to the element grammar when it participates in the value model. */
const fieldNode = computed<ElementNode | null>(() =>
  node.value && def.value?.value ? (node.value as ElementNode) : null,
);

const inspector = computed(() => def.value?.builder?.inspector);
// The page root is not a registered element, so its shortcuts come from the
// registry constant. Both write into their own code draft's Quick Properties
// block, which uses one shared metadata format.
const quickProperties = computed<readonly PageElementQuickEntry[]>(() =>
  pageNode.value ? PAGE_ROOT_QUICK_PROPERTIES : def.value?.builder?.quickProperties ?? [],
);
const quickPropertyValues = computed(() => readElementQuickProperties(
  pageNode.value ? pageNode.value.rootCode : elementNode.value?.elementCode,
));

const inspectorTitle = computed(() => {
  const b = def.value?.builder;
  if (!b) return '';
  const text = b.inspectorTitle ?? b.label;
  return t(text.key, undefined, text.fallback);
});

/** The page root, when selected — it gets a host-owned Page section (no registry definition). */
const pageNode = computed<PageRootNode | null>(() =>
  node.value?.type === 'page' ? (node.value as PageRootNode) : null,
);

const nodeIssues = computed(() =>
  node.value ? findings?.byNodeId.value.get(node.value.id) ?? [] : [],
);

const elementNode = computed<ElementNode | null>(() => node.value && node.value.type !== 'page' ? node.value as ElementNode : null);

function patch(update: Partial<PageNode>) {
  if (!path.value) return;
  builder.patch(path.value as NodePath, update);
}

/**
 * The selected node with its assigned style values. An assignment sets the
 * base value; a breakpoint override of the document still wins over it.
 */
const styledNode = computed<Pick<PageNode, 'style' | 'responsive'> | null>(() => {
  const current = pageNode.value ?? elementNode.value;
  if (!current) return null;
  const style: Record<string, unknown> = { ...current.style };
  for (const [path, value] of Object.entries(quickPropertyValues.value)) {
    if (path.startsWith('style.')) style[path.slice('style.'.length)] = value;
  }
  return { style: style as NodeStyle, responsive: current.responsive };
});

/**
 * Style values cascade mobile-first, so the BASE value is not what the canvas
 * shows once an override exists: a node hidden on Compact and revealed on
 * Desktop read as "hidden" while sitting plainly visible in front of the
 * author. Resolve against the breakpoint being authored — the same function
 * the canvas and the renderer use — so the field agrees with the canvas.
 */
function documentStyleValue(key: keyof NodeStyle): unknown {
  return styledNode.value ? resolveNodeStyle(styledNode.value, activeBreakpoint.value)[key] : undefined;
}

const OVERRIDE_CASCADE = ['phone', 'tablet', 'desktop'] as const;
type OverrideBreakpoint = (typeof OVERRIDE_CASCADE)[number];

function overrideHint(breakpoint: OverrideBreakpoint): string {
  return t(
    'coar.pageBuilder.quick.overrideHint',
    { size: breakpointLabel(t, breakpoint) },
    'This value applies from the size {size} on. Editing changes it there; smaller screens keep theirs.',
  );
}

/** The override the value on screen comes from, the last one that wins; undefined for the base. */
function overrideSource(path: string): OverrideBreakpoint | undefined {
  if (!path.startsWith('style.') || activeBreakpoint.value === 'compact') return undefined;
  const key = path.slice('style.'.length) as keyof NodeStyle;
  return OVERRIDE_CASCADE
    .slice(0, OVERRIDE_CASCADE.indexOf(activeBreakpoint.value) + 1)
    .findLast((breakpoint) => node.value?.responsive?.[breakpoint]?.[key] !== undefined);
}

/** A document's binding of a prop; it wins over the value an assignment gives the prop. */
function activeBinding(path: string): PropertyBinding | undefined {
  const binding = path.startsWith('props.')
    ? elementNode.value?.bindings?.[path.slice('props.'.length)]
    : undefined;
  return binding && isExpressionBinding(binding) && !isExpressionBindingEnabled(binding) ? undefined : binding;
}

/** True when the value on screen is not what the page shows, because the prop follows other data. */
function isBoundToData(path: string): boolean {
  const binding = activeBinding(path);
  return !!binding && !isTranslationBinding(binding);
}

function quickPropertyRawValue(property: PageElementQuickProperty): unknown {
  const authored = quickPropertyValues.value;
  const [root, key] = property.path.split('.') as [string, string];
  const binding = activeBinding(property.path);
  if (isTranslationBinding(binding)) return binding;
  if (root !== 'style' && Object.prototype.hasOwnProperty.call(authored, property.path)) return authored[property.path];
  // No assignment yet: show the value the document already carries, so the
  // field reflects what the canvas renders instead of looking unset.
  if (pageNode.value) {
    return root === 'style' ? documentStyleValue(key as keyof NodeStyle) : undefined;
  }
  const current = elementNode.value;
  if (!current) return undefined;
  if (root === 'props') return current.props[key];
  if (root === 'style') {
    return documentStyleValue(key as keyof NodeStyle)
      // A container without the style lays out as older documents say, or as a column.
      ?? (key === 'direction' ? current.props.direction ?? 'column' : undefined);
  }
  if (root === 'validation') return current.validation?.[key as keyof FieldValidation];
  return undefined;
}

const activeBuilderLocale = computed(() => builderLocale?.active.value
  ?? defaultPageLocale(config?.value));
const pageTranslations = computed(() => builder.schema.value.type === 'page'
  ? (builder.schema.value as PageRootNode).translations ?? {}
  : {});

function localizedText(value: LocalizedValue<string>): string {
  return value.localized[activeBuilderLocale.value]
    ?? value.fallback
    ?? Object.values(value.localized)[0]
    ?? '';
}

function quickPropertyLabel(property: PageElementQuickProperty): string {
  return t(property.label.key, undefined, property.label.fallback);
}

function quickPropertyValue(property: PageElementQuickProperty): unknown {
  const value = quickPropertyRawValue(property);
  if (isTranslationBinding(value)) {
    return pageTranslationTemplate(
      pageTranslations.value,
      value.key,
      activeBuilderLocale.value,
      defaultPageLocale(config?.value),
    ) ?? value.fallback ?? value.key;
  }
  return isLocalized(value) ? localizedText(value) : value;
}

function quickPropertyText(property: PageElementQuickProperty): string {
  return String(quickPropertyValue(property) ?? '');
}

function quickSelectValue(property: PageElementQuickProperty): string | number {
  const value = quickPropertyValue(property);
  return typeof value === 'number' ? value : String(value ?? '');
}

function quickOptionList(property: PageElementQuickProperty): EditorOption[] {
  const value = quickPropertyValue(property);
  return Array.isArray(value) ? value as EditorOption[] : [];
}

function quickPropertyOptions(property: PageElementQuickProperty): CoarSelectOption<string | number>[] {
  return (property.options ?? []).map((option) => ({
    value: option.value,
    label: t(option.label.key, undefined, option.label.fallback),
  }));
}

/** Arrays of the host context a repeater can run over; null without a declared one. */
const contextArrayOptions = computed<CoarSelectOption<string>[] | null>(() => {
  const arrays = config?.value?.contextFields?.filter((field) => field.type === 'array') ?? [];
  return arrays.length > 0 ? arrays.map(({ path, label }) => ({ value: path, label: label ?? path })) : null;
});

/** The array options, plus a current path the host does not declare. */
function contextArrayChoices(property: PageElementQuickProperty): CoarSelectOption<string>[] {
  const options = contextArrayOptions.value ?? [];
  const current = quickPropertyText(property);
  return !current || options.some((option) => option.value === current)
    ? options
    : [...options, {
        value: current,
        label: t('coar.pageBuilder.props.notConfigured', { id: current }, '{id} (not configured)'),
      }];
}

/** Click code of the element replaces its action, so choosing one would do nothing. */
const hasClickCode = computed(() => elementCodeHasClickAction(elementNode.value?.elementCode ?? ''));

function updateQuickProperty(property: PageElementQuickProperty, value: unknown) {
  const current = elementNode.value;
  if (!current || property.path.startsWith('style.')) {
    writeQuickAssignment(property.path, value);
    return;
  }
  const existing = quickPropertyRawValue(property);
  let nextValue = value;
  if (property.valueKind === 'localized-text') {
    const key = isTranslationBinding(existing)
      ? existing.key
      : translationKeyFor(current.name ?? current.id, property.path);
    const defaultLocale = defaultPageLocale(config?.value);
    const messages: PageTranslations = { ...pageTranslations.value };
    if (isLocalized(existing)) {
      for (const [locale, text] of Object.entries(existing.localized)) {
        messages[locale] = { ...(messages[locale] ?? {}), [key]: text };
      }
    } else if (typeof existing === 'string' && messages[defaultLocale]?.[key] === undefined) {
      messages[defaultLocale] = { ...(messages[defaultLocale] ?? {}), [key]: existing };
    }
    messages[activeBuilderLocale.value] = {
      ...(messages[activeBuilderLocale.value] ?? {}),
      [key]: String(value ?? ''),
    };
    builder.patch([], { translations: messages });
    const fallback = isTranslationBinding(existing)
      ? existing.fallback
      : isLocalized(existing)
        ? existing.fallback
        : typeof existing === 'string' ? existing : String(value ?? '');
    nextValue = translation(key, undefined, fallback);
  }
  writeQuickAssignment(property.path, nextValue);
}

function quickTranslationBinding(property: PageElementQuickProperty): TranslationBinding | undefined {
  const value = quickPropertyRawValue(property);
  return isTranslationBinding(value) ? value : undefined;
}

function resetQuickProperty(property: PageElementQuickProperty) {
  writeQuickAssignment(property.path, undefined);
}

// ─── Compound (grouped length) properties ────────────────────────────────────

/** Every path a compound owns, whether bundled or shorthand-backed. */
function compoundPaths(compound: PageElementQuickCompound): string[] {
  if (compound.shorthand) return [compound.shorthand];
  const paths: string[] = [];
  for (const part of compound.parts) if (part.path) paths.push(part.path);
  return paths;
}

/**
 * Same fallback as single properties: with no assignment yet, show the value
 * the document already carries so the summary matches what the canvas renders.
 */
function readStylePath(path: string): string {
  const value = documentStyleValue(path.slice('style.'.length) as keyof NodeStyle);
  return value === undefined || value === null ? '' : String(value);
}

function writeStylePath(path: string, value: string) {
  writeQuickAssignment(path, value === '' ? '' : value);
}

/** The document's breakpoint overrides with one value set, or removed when undefined. */
function responsiveWith(
  responsive: PageNode['responsive'],
  breakpoint: OverrideBreakpoint,
  key: string,
  value: unknown,
): PageNode['responsive'] {
  const { [breakpoint]: previous, ...others } = responsive ?? {};
  const style: Record<string, unknown> = { ...previous, [key]: value };
  if (value === undefined) delete style[key];
  const next = Object.keys(style).length > 0 ? { ...others, [breakpoint]: style } : others;
  return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * Sets the value on screen where it comes from. A breakpoint override of the
 * document is edited in place, so the other screen sizes keep theirs. Anything
 * else becomes an assignment in the node's code; it takes the place of a
 * binding of the prop, which would win over it, in the same step of the history.
 */
function writeQuickAssignment(path: string, value: unknown) {
  const current = node.value;
  if (!current) return;
  const breakpoint = overrideSource(path);
  if (breakpoint) {
    patch({ responsive: responsiveWith(current.responsive, breakpoint, path.slice('style.'.length), value) });
    return;
  }
  const { [path.slice('props.'.length)]: bound, ...bindings } = elementNode.value?.bindings ?? {};
  const unbind = value !== undefined && path.startsWith('props.') && bound !== undefined;
  patch({
    ...assignmentCode(path, value),
    ...(unbind ? { bindings: Object.keys(bindings).length > 0 ? bindings : undefined } : {}),
  } as Partial<PageNode>);
}

function assignmentCode(path: string, value: unknown): Partial<PageNode> {
  // Without a value and without custom code only the empty frame is left: no code.
  const kept = (code: string, receiver: 'element' | 'page') =>
    hasCustomCode(code, receiver) || Object.keys(readElementQuickProperties(code)).length > 0 ? code : undefined;
  return (pageNode.value
    ? { rootCode: kept(setPageRootQuickProperty(pageNode.value.rootCode, path, value), 'page') }
    : { elementCode: kept(setElementQuickProperty(elementNode.value?.elementCode, path, value), 'element') }) as Partial<PageNode>;
}

// ─── Visibility per screen size ──────────────────────────────────────────────

const visibility = computed<Record<PageBreakpoint, boolean>>(() => {
  const at = (breakpoint: PageBreakpoint) => !(styledNode.value && resolveNodeStyle(styledNode.value, breakpoint).hidden);
  return { compact: at('compact'), phone: at('phone'), tablet: at('tablet'), desktop: at('desktop') };
});

/**
 * Shows or hides the element on one screen size and leaves the others as they
 * are. `hidden` cascades from small to large, so the smallest size is the base
 * value and a larger one is written where it differs from the size before.
 */
function setVisible(breakpoint: PageBreakpoint, visible: boolean) {
  const current = node.value;
  if (!current) return;
  const next = { ...visibility.value, [breakpoint]: visible };
  let { responsive } = current;
  let before = next.compact;
  for (const size of OVERRIDE_CASCADE) {
    responsive = responsiveWith(responsive, size, 'hidden', next[size] === before ? undefined : !next[size]);
    before = next[size];
  }
  const base = !next.compact;
  patch({
    ...(next.compact === visibility.value.compact
      ? {}
      : assignmentCode('style.hidden', base === !!current.style?.hidden ? undefined : base)),
    ...(responsive || current.responsive ? { responsive } : {}),
  } as Partial<PageNode>);
}

// ─── Enter ───────────────────────────────────────────────────────────────────

function buttonsOf(root: PageNode): ButtonNode[] {
  const own = root.type === 'button' ? [root as ButtonNode] : [];
  return 'children' in root && Array.isArray(root.children) ? [...own, ...root.children.flatMap(buttonsOf)] : own;
}

/** Enter triggers a marked button only on a page that listens to Enter at all. */
const isEnterButton = computed(() =>
  !!(builder.schema.value as PageRootNode).enterSubmits
  && (quickPropertyValues.value['props.default'] ?? elementNode.value?.props.default) === true);

/**
 * Marks the button for Enter and lets the page listen to it, in one step. Other
 * marked buttons stay: a page of several steps has one in each, and the first
 * visible one counts. The page stops listening when no button is left for Enter.
 */
function setEnterButton(marked: boolean) {
  const current = elementNode.value;
  if (!current) return;
  const root = builder.schema.value as PageRootNode;
  const isUsedByOthers = buttonsOf(applyPageCodeValues(root)).some(({ id, props }) =>
    id !== current.id && (props.default || props.validates));
  const inDocument = current.props.default === true;
  builder.patchAll([
    [path.value as NodePath, assignmentCode('props.default', marked === inDocument ? undefined : marked)],
    [[], { enterSubmits: marked || (isUsedByOthers && root.enterSubmits) || undefined } as Partial<PageNode>],
  ]);
}

// ─── Hints ───────────────────────────────────────────────────────────────────

/** The locked lines matter to an author only beside code of their own. */
const showsCodeHint = computed(() => pageNode.value
  ? hasCustomCode(pageNode.value.rootCode, 'page')
  : hasCustomCode(elementNode.value?.elementCode));

/** The first layout value, which the hint about the screen sizes stands above. */
const firstLayoutIndex = computed(() => quickProperties.value.findIndex((entry) =>
  isQuickCompound(entry) || (entry.path.startsWith('style.') && entry.control !== 'visibility')));

/** The overrides the values of a compound come from. */
function compoundSources(compound: PageElementQuickCompound): OverrideBreakpoint[] {
  const sources = new Set(compoundPaths(compound).map(overrideSource));
  return OVERRIDE_CASCADE.filter((breakpoint) => sources.has(breakpoint));
}

/** Whether the value on screen is an assignment, which Reset can remove. */
function isAssigned(path: string): boolean {
  return Object.prototype.hasOwnProperty.call(quickPropertyValues.value, path) && !overrideSource(path);
}

function hasCompound(compound: PageElementQuickCompound): boolean {
  return compoundPaths(compound).some(isAssigned);
}

function resetCompound(compound: PageElementQuickCompound) {
  for (const path of compoundPaths(compound)) {
    if (isAssigned(path)) writeQuickAssignment(path, undefined);
  }
}

// ─── Localized string props ──────────────────────────────────────────────────
function isLocalized(value: unknown): value is LocalizedValue<string> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('localized' in value)) return false;
  const localized = (value as { localized?: unknown }).localized;
  return !!localized && typeof localized === 'object' && !Array.isArray(localized);
}
// ─── Field contract ───────────────────────────────────────────────────────────
// Contract fields are optional presets for the always-editable public name.
// Selecting one also applies its label/required metadata; free text remains
// authoritative so custom form properties and non-contract use cases work.

const contractFields = computed(() => config?.value?.dataContract);
const useFieldSelect = computed(() => (contractFields.value?.length ?? 0) > 0);
const allowCustom = computed(() => config?.value?.allowCustomFields === true);
const CUSTOM_NAME_SOURCE = '\u0000page-builder-custom-name';

const fieldOptions = computed<CoarSelectOption<string>[]>(() => {
  if (!contractFields.value || !def.value) return [];
  return compatibleFields(def.value, contractFields.value).map((f) => ({
    value: f.name,
    label: f.label ? `${f.label} (${f.name})` : f.name,
  }));
});

const selectedContractFieldName = computed(() => {
  const name = fieldNode.value?.name;
  return name && fieldOptions.value.some((field) => field.value === name) ? name : null;
});

const customNameActive = computed(() => !!fieldNode.value && selectedContractFieldName.value === null);
const customNameInputId = computed(() => `pb-custom-name-${node.value?.id ?? 'element'}`);
const nameSourceOptions = computed<CoarSelectOption<string>[]>(() => [
  ...fieldOptions.value,
  {
    value: CUSTOM_NAME_SOURCE,
    label: t('coar.pageBuilder.props.customName', undefined, 'Custom name…'),
    // A host may enforce a closed DTO contract. Existing invalid/custom
    // documents must still expose their current mode so the author can fix it.
    disabled: !allowCustom.value && !customNameActive.value,
  },
]);

function setNameSource(value: string | null) {
  if (!value) return;
  if (value !== CUSTOM_NAME_SOURCE) {
    bindField(value);
    return;
  }
  if (!elementNode.value || customNameActive.value) return;
  const used = collectElementNames(builder.schema.value);
  if (elementNode.value.name) used.delete(elementNode.value.name);
  patch({
    name: uniqueElementName(elementNameBase(elementNode.value.type), used),
  });
}

// ─── Representation switch ────────────────────────────────────────────────────
// Same field, different element: offered among the elements that can edit the
// bound contract field's value type (or, unbound, any type the current
// element declares). convertTo keeps id/name/defaultValue/validation/style +
// label; the rest of the bag restarts from the target's defaults.

const representationOptions = computed<CoarSelectOption<string>[]>(() => {
  const current = node.value;
  if (!current || !def.value?.value) return [];
  const boundField = contractFields.value?.find((f) => f.name === fieldNode.value?.name);
  let types: string[];
  if (boundField) {
    types = compatibleElementTypes(elements.value, boundField.valueType);
  } else {
    const own = def.value.value.types;
    if (!own || own.length === 0) return [];
    const set = new Set<string>();
    for (const t of own) for (const el of compatibleElementTypes(elements.value, t)) set.add(el);
    types = [...set];
  }
  let placeable = types.filter(
    (t) => elements.value[t]?.builder && isElementAllowed(t, config?.value),
  );
  // A node with children can only switch to another container — converting to
  // a leaf would drop them (convertTo refuses it too).
  const kids = (current as { children?: unknown[] }).children;
  if (Array.isArray(kids) && kids.length > 0) {
    placeable = placeable.filter((t) => elements.value[t].container === true);
  }
  if (placeable.length < 2) return [];
  return placeable.map((t) => {
    const b = elements.value[t].builder!;
    return { value: t, label: t2(b.label.key, b.label.fallback) };
  });
});

function t2(key: string, fallback: string): string {
  return t(key, undefined, fallback);
}

function convertRepresentation(toType: string | null) {
  if (!toType || !node.value || toType === node.value.type) return;
  builder.convertTo(path.value as NodePath, toType);
}

function bindField(name: string | null) {
  if (!name) return;
  const update: Record<string, unknown> = { name };
  const field = contractFields.value?.find((f) => f.name === name);
  if (field) {
    // Take the contract label along — but never overwrite an author's label.
    const defaults = def.value?.builder?.defaults(t) as Record<string, unknown> | undefined;
    const currentLabel = (fieldNode.value?.props as Record<string, unknown> | undefined)?.label;
    if (
      field.label && defaults && 'label' in defaults &&
      (currentLabel === undefined || currentLabel === defaults.label)
    ) {
      update.props = { label: field.label };
    }
    if (field.required && !fieldNode.value?.validation?.required) {
      update.validation = { ...fieldNode.value?.validation, required: true };
    }
  }
  patch(update as Partial<PageNode>);
}
</script>

<template>
  <aside
    class="pb-props"
    :aria-label="t('coar.pageBuilder.props.panelTitle', undefined, 'Properties')"
  >
    <header class="pb-props__header">
      <CoarIcon name="settings" size="xs" />
      <span class="pb-props__title">{{ t('coar.pageBuilder.props.panelTitle', undefined, 'Properties') }}</span>
    </header>

    <div v-if="!node" class="pb-props__empty">
      <CoarIcon name="settings" size="l" />
      <p class="pb-props__empty-title">{{ t('coar.pageBuilder.props.emptyTitle', undefined, 'No node selected') }}</p>
      <p class="pb-props__empty-hint">{{ t('coar.pageBuilder.props.emptyHint', undefined, 'Click a node in the outline or canvas to edit it.') }}</p>
    </div>

    <div v-else class="pb-props__body">
      <!-- ── Validation issues (warnings + errors for this node) ─────────── -->
      <ul v-if="nodeIssues.length > 0" class="pb-props__issues">
        <li
          v-for="(issue, i) in nodeIssues"
          :key="i"
          class="pb-props__issue"
          :class="`pb-props__issue--${issue.severity}`"
        >
          <CoarIcon
            :name="issue.severity === 'error' ? 'circle-alert' : 'triangle-alert'"
            size="xs"
          />
          <span>{{ findingText(t, issue) }}</span>
        </li>
      </ul>

      <section v-if="selectedCompositionRoot && compositions" class="pb-props__section pb-props__composition" data-testid="composition-properties">
        <div class="pb-props__section-heading">
          <h4 class="pb-props__section-title">{{ t('coar.pageBuilder.compositions.one', undefined, 'Composition') }}</h4>
          <CoarIcon name="copy" size="xs" />
        </div>
        <CoarFormField layout="inline" :label="t('coar.pageBuilder.props.name', undefined, 'Name')">
          <CoarTextInput size="xs" :model-value="selectedCompositionName" disabled />
        </CoarFormField>
        <CoarFormField layout="inline" :label="t('coar.pageBuilder.compositions.pinned', undefined, 'Pinned version')">
          <CoarSelect
            size="xs"
            :model-value="selectedCompositionRoot.reference.version"
            :options="selectedCompositionVersions"
            sort-options="none"
            :disabled="compositions.busy.value"
            @update:model-value="(version) => version && compositions?.update(version)"
          />
        </CoarFormField>
        <p class="pb-props__hint"><code>{{ selectedCompositionRoot.reference.id }}</code></p>
        <p v-if="compositions.error.value" class="pb-props__composition-error" role="alert">{{ compositions.error.value }}</p>
        <div class="pb-props__composition-actions">
          <CoarButton
            size="xs"
            :disabled="compositions.busy.value || compositions.selectedIsLatest.value"
            @click="compositions.update()"
          >{{ compositions.selectedIsLatest.value ? t('coar.pageBuilder.compositions.upToDate', undefined, 'Up to date') : t('coar.pageBuilder.compositions.update', undefined, 'Update to latest') }}</CoarButton>
          <CoarButton size="xs" variant="secondary" :disabled="compositions.busy.value" @click="compositions.detach()">{{ t('coar.pageBuilder.compositions.detach', undefined, 'Detach') }}</CoarButton>
          <CoarButton size="xs" variant="secondary" :disabled="compositions.busy.value" @click="compositions.openSelected()">{{ t('coar.pageBuilder.compositions.open', undefined, 'Open composition') }}</CoarButton>
        </div>
      </section>

      <section class="pb-props__section">
        <h4 class="pb-props__section-title">{{ t('coar.pageBuilder.props.structure', undefined, 'Structure') }}</h4>
        <template v-if="pageNode">
          <CoarFormField layout="inline" :label="t('coar.pageBuilder.props.elementType', undefined, 'Element')">
            <CoarTextInput size="xs" :model-value="t('coar.pageBuilder.type.page', undefined, 'Page')" disabled />
          </CoarFormField>
          <p class="pb-props__hint">
            {{ t('coar.pageBuilder.props.pageHint', undefined, 'Shared customer-authored data is configured as Page State. Element behavior stays with each element.') }}
          </p>
          <CoarButton size="xs" variant="secondary" @click="logic?.openPageState()">
            <CoarIcon name="code" size="xs" />
            {{ t('coar.pageBuilder.props.editPageState', undefined, 'Edit Page State') }}
          </CoarButton>
          <CoarButton size="xs" variant="secondary" @click="logic?.openPageCode()">
            <CoarIcon name="code" size="xs" />
            {{ pageNode.rootCode ? t('coar.pageBuilder.props.editPageCode', undefined, 'Edit Page Code') : t('coar.pageBuilder.props.addPageCode', undefined, 'Add Page Code') }}
          </CoarButton>
        </template>
        <template v-else>
          <CoarFormField layout="inline" :label="t('coar.pageBuilder.props.elementType', undefined, 'Element')">
            <CoarSelect
              v-if="representationOptions.length > 0"
              size="xs"
              :model-value="node.type"
              :options="representationOptions"
              @update:model-value="(v) => convertRepresentation(v)"
            />
            <CoarTextInput v-else size="xs" :model-value="node.type" disabled />
          </CoarFormField>
          <CoarFormField
v-if="elementNode"
            layout="inline"
            :label="t('coar.pageBuilder.props.name', undefined, 'Name')"
          >
            <div class="pb-props__name-editor">
              <CoarSelect
                v-if="fieldNode && useFieldSelect"
                size="xs"
                :model-value="selectedContractFieldName ?? CUSTOM_NAME_SOURCE"
                :options="nameSourceOptions"
                sort-options="none"
                @update:model-value="setNameSource"
              />
              <CoarTextInput
                v-if="!fieldNode || !useFieldSelect || customNameActive"
                :id="customNameInputId"
                size="xs"
                :model-value="elementNode.name ?? ''"
                @update:model-value="(v) => patch({ name: v })"
              />
              <label
                v-if="fieldNode && useFieldSelect && customNameActive"
                class="pb-props__sr-only"
                :for="customNameInputId"
              >{{ t('coar.pageBuilder.props.customNameLabel', undefined, 'Custom name') }}</label>
            </div>
          </CoarFormField>
          <p class="pb-props__hint">
            {{ t('coar.pageBuilder.props.elementHint', undefined, 'All other values belong to the code of this element. Code cannot change its type or name.') }}
          </p>
          <CoarButton
            v-if="elementNode"
            size="xs"
            variant="secondary"
            @click="logic?.openElementCode(elementNode.id)"
          >
            <CoarIcon name="code" size="xs" />
            {{ elementNode.elementCode ? t('coar.pageBuilder.props.editElementCode', undefined, 'Edit element code') : t('coar.pageBuilder.props.addElementCode', undefined, 'Add element code') }}
          </CoarButton>
        </template>
      </section>

      <section
        v-if="quickProperties.length > 0"
        class="pb-props__section pb-props__section--separated"
      >
        <h4 class="pb-props__section-title">{{ t('coar.pageBuilder.props.quickTitle', undefined, 'Quick properties') }}</h4>
        <p v-if="showsCodeHint" class="pb-props__hint">
          {{ t('coar.pageBuilder.props.quickHint', undefined, 'These controls write locked assignments before your custom code. Custom code can override them.') }}
        </p>
        <template v-for="(property, index) in quickProperties" :key="index">
        <p v-if="index === firstLayoutIndex" class="pb-props__hint">
          {{ t('coar.pageBuilder.quick.sizesHint', undefined, 'Layout values apply to all screen sizes, unless a size is named beside them.') }}
        </p>
        <CompoundLengthProperty
          v-if="isQuickCompound(property)"
          class="pb-props__quick-property"
          :compound="property"
          :assigned="hasCompound(property)"
          :read-path="readStylePath"
          :read-shorthand="() => readStylePath(property.shorthand!)"
          :write-path="writeStylePath"
          :write-shorthand="(v: string | undefined) => writeQuickAssignment(property.shorthand!, v)"
          :on-reset="() => resetCompound(property)"
        >
          <template v-if="compoundSources(property).length > 0" #source>
            <span
              v-for="source in compoundSources(property)"
              :key="source"
              class="pb-props__quick-from"
              :title="overrideHint(source)"
            >{{ breakpointLabel(t, source) }}</span>
          </template>
        </CompoundLengthProperty>
        <VisibilityField
          v-else-if="property.control === 'visibility'"
          class="pb-props__visibility"
          :label="quickPropertyLabel(property)"
          :visible="visibility"
          @change="setVisible"
        />
        <div
          v-else
          class="pb-props__quick-property"
        >
          <div class="pb-props__quick-control">
            <CoarCheckbox
              v-if="property.control === 'boolean'"
              size="xs"
              :model-value="!!quickPropertyValue(property)"
              :label="quickPropertyLabel(property)"
              @update:model-value="(v) => updateQuickProperty(property, v)"
            />
            <CoarCheckbox
              v-else-if="property.control === 'enter'"
              size="xs"
              :model-value="isEnterButton"
              :label="quickPropertyLabel(property)"
              :title="t('coar.pageBuilder.quick.enterHint', undefined, 'Enter in a text field triggers the first visible button with this mark. Without one it is the first that checks the fields.')"
              @update:model-value="setEnterButton"
            />
            <OptionsEditor
              v-else-if="property.control === 'options'"
              size="xs"
              :options="quickOptionList(property)"
              @update:options="(v) => updateQuickProperty(property, v)"
            />
            <CoarFormField
              v-else
              layout="inline"
              :label="quickPropertyLabel(property)"
              :hint="property.control === 'action' && hasClickCode
                ? t('coar.pageBuilder.quick.actionInCode', undefined, 'The click code of this element runs instead.')
                : undefined"
            >
              <CoarSelect
                v-if="property.control === 'select'"
                size="xs"
                :placeholder="t('coar.pageBuilder.placeholder.select', undefined, 'Select an option...')"
                :model-value="quickSelectValue(property)"
                :options="quickPropertyOptions(property)"
                sort-options="none"
                @update:model-value="(v) => updateQuickProperty(property, v)"
              />
              <AssetField
                v-else-if="property.control === 'asset'"
                size="xs"
                :asset-id="quickPropertyText(property)"
                @update:asset-id="(v) => updateQuickProperty(property, v)"
              />
              <ActionField
                v-else-if="property.control === 'action'"
                size="xs"
                :action="quickPropertyText(property)"
                @update:action="(v) => updateQuickProperty(property, v)"
              />
              <CoarSelect
                v-else-if="property.control === 'context-array' && contextArrayOptions"
                size="xs"
                :placeholder="t('coar.pageBuilder.placeholder.select', undefined, 'Select an option...')"
                :model-value="quickPropertyText(property)"
                :options="contextArrayChoices(property)"
                sort-options="none"
                @update:model-value="(v) => updateQuickProperty(property, v ?? undefined)"
              />
              <CoarTextInput
                v-else
                size="xs"
                :model-value="String(quickPropertyValue(property) ?? '')"
                @update:model-value="(v) => updateQuickProperty(property, v)"
              />
            </CoarFormField>
            <span
              v-if="isBoundToData(property.path)"
              class="pb-props__quick-from"
              :title="t('coar.pageBuilder.quick.boundHint', undefined, 'The document binds this property to data. Editing replaces the binding.')"
            >{{ t('coar.pageBuilder.quick.bound', undefined, 'Bound') }}</span>
            <!-- The value on screen comes from an override, not the base: an
                 edit applies from that screen size on. -->
            <span
              v-if="overrideSource(property.path)"
              class="pb-props__quick-from"
              :title="overrideHint(overrideSource(property.path)!)"
            >{{ breakpointLabel(t, overrideSource(property.path)!) }}</span>
            <button
              v-if="property.valueKind === 'localized-text' && quickTranslationBinding(property)"
              type="button"
              class="pb-props__translation-link"
              :title="t('coar.pageBuilder.quick.openTranslation', { key: quickTranslationBinding(property)?.key }, 'Open {key} in Translations')"
              @click="logic?.openTranslations(quickTranslationBinding(property)?.key)"
            >
              <CoarIcon name="globe" size="xs" />
              <code>{{ quickTranslationBinding(property)?.key }}</code>
            </button>
          </div>
          <button
            v-if="property.control !== 'enter' && isAssigned(property.path)"
            type="button"
            class="pb-props__quick-reset"
            :title="t('coar.pageBuilder.quick.removeAssignment', { label: quickPropertyLabel(property) }, 'Remove the {label} assignment')"
            @click="resetQuickProperty(property)"
          >{{ t('coar.pageBuilder.quick.reset', undefined, 'Reset') }}</button>
        </div>
        </template>
      </section>

      <section
        v-if="inspector"
        class="pb-props__section pb-props__section--separated"
      >
        <h4 class="pb-props__section-title">{{ inspectorTitle }}</h4>
        <component :is="inspector" :node="node" :patch="patch" />
      </section>

    </div>
  </aside>
</template>

<style scoped>
.pb-props {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--coar-background-neutral-primary, #fff);
  font-family: var(--coar-body-base-family, sans-serif);
  font-weight: 400;
}

.pb-props__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 14px;
  height: var(--coar-page-builder-inspector-header-height, var(--coar-page-builder-header-height, 44px));
  box-sizing: border-box;
  border-bottom: 1px solid var(--coar-border-neutral, #e2e2e6);
  color: var(--coar-text-neutral-secondary, #5a5a60);
  flex-shrink: 0;
}

.pb-props__title {
  font-size: var(--coar-page-builder-label-font-size, 12px);
  font-weight: var(--coar-page-builder-label-font-weight, 500);
  letter-spacing: 0.01em;
  color: var(--coar-text-neutral-secondary, #5a5a60);
}

.pb-props__body {
  flex: 1;
  overflow: auto;
  padding: var(--coar-page-builder-inspector-padding, var(--coar-page-builder-panel-padding, 14px));
  display: flex;
  flex-direction: column;
}

.pb-props__section {
  display: flex;
  flex-direction: column;
  gap: var(--coar-page-builder-content-gap, 12px);
}

.pb-props__section--separated {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--coar-border-neutral-tertiary, #eeeef0);
}

.pb-props__section-title {
  margin: 0;
  font-size: var(--coar-page-builder-meta-font-size, 11px);
  font-weight: var(--coar-page-builder-label-font-weight, 500);
  letter-spacing: 0.01em;
  color: var(--coar-text-neutral-secondary, #666a72);
}

.pb-props__name-editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pb-props__quick-property {
  display: flex;
  align-items: center;
  gap: 6px;
}

/*
 * One row per property: label left, control right, on a shared column so the
 * controls line up down the whole panel. Stacked labels cost roughly twice the
 * height, which the inspector — the narrowest pane here — cannot spare. Only a
 * word longer than the column widens its row, so it is never broken.
 */
.pb-props :deep(.coar-form-field--inline) {
  width: 100%;
}
.pb-props :deep(.coar-form-field--inline .coar-form-field__body) {
  display: grid;
  grid-template-columns: minmax(84px, min-content) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}
.pb-props :deep(.coar-form-field--inline .coar-form-field__label-cluster),
.pb-props :deep(.coar-form-field--inline .coar-form-field__label) {
  min-width: 0;
  font-size: var(--coar-page-builder-label-font-size, 12px);
  line-height: 1.3;
  color: var(--coar-text-neutral-secondary, #5a5a60);
}
/* Checkboxes carry their own label, so they span both columns. */
.pb-props :deep(.coar-form-field--inline .coar-form-field__control) {
  min-width: 0;
}

.pb-props__quick-control {
  flex: 1;
  min-width: 0;
}

.pb-props__quick-from {
  flex: none;
  align-self: center;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--coar-background-neutral-secondary, #f2f2f4);
  color: var(--coar-text-neutral-tertiary, #8a8a90);
  font-size: var(--coar-page-builder-badge-font-size, 10px);
  white-space: nowrap;
  cursor: help;
}

.pb-props__quick-reset {
  flex: none;
  margin-bottom: 3px;
  padding: 2px 3px;
  border: 0;
  background: transparent;
  color: var(--coar-text-neutral-tertiary, #8a8a90);
  font: inherit;
  font-size: var(--coar-page-builder-badge-font-size, 10px);
  cursor: pointer;
}

.pb-props__quick-reset:hover {
  color: var(--coar-text-accent-primary, #1666cc);
}

.pb-props__translation-link {
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  margin-top: 3px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--coar-text-neutral-tertiary, #73737b);
  cursor: pointer;
  text-align: left;
}

.pb-props__translation-link:hover { color: var(--coar-text-accent-primary, #1666cc); }
.pb-props__translation-link code { overflow: hidden; font-size: var(--coar-page-builder-badge-font-size, 10px); text-overflow: ellipsis; white-space: nowrap; }

.pb-props__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.pb-props__section-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.pb-props__composition { border-bottom: 1px solid var(--coar-border-neutral, #e2e2e6); padding-bottom: 14px; }
.pb-props__composition-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.pb-props__composition-error { margin: 0; color: var(--coar-text-semantic-error-bold, #b42318); font-size: var(--coar-page-builder-meta-font-size, 11px); }

.pb-props__empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 32px 16px;
  color: var(--coar-icon-neutral-disabled, #b0b0b6);
  text-align: center;
}

.pb-props__empty-title {
  margin: 8px 0 0;
  font-size: var(--coar-body-small-base-size, 14px);
  font-weight: var(--coar-page-builder-label-font-weight, 500);
  color: var(--coar-text-neutral-secondary, #5a5a60);
}

.pb-props__empty-hint {
  margin: 0;
  font-size: var(--coar-body-caption-size, 12px);
  color: var(--coar-text-neutral-tertiary, #8a8a90);
}

.pb-props__hint {
  margin: 0;
  font-size: var(--coar-body-caption-size, 12px);
  color: var(--coar-text-neutral-tertiary, #8a8a90);
}

.pb-props__issues {
  list-style: none;
  padding: 0;
  margin: 0 0 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pb-props__issue {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--coar-page-builder-control-radius, 6px);
  font-size: var(--coar-page-builder-label-font-size, 12px);
  line-height: 1.4;
}

.pb-props__issue--warning {
  background: var(--coar-background-semantic-warning-subtle, #fef3c7);
  color: var(--coar-text-semantic-warning-bold, #92400e);
}

.pb-props__issue--error {
  background: var(--coar-background-semantic-error-subtle, #fde8e4);
  color: var(--coar-text-semantic-error-bold, #c0392b);
}
</style>
