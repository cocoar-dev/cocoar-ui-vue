<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef, watch, type Ref } from 'vue';
import CoarPaletteEditor from './CoarPaletteEditor.vue';
import CoarButton from '../button/CoarButton.vue';
import CoarSelect from '../select/CoarSelect.vue';
import CoarSwitch from '../switch/CoarSwitch.vue';
import CoarSegmentedControl from '../segmented-control/CoarSegmentedControl.vue';
import CoarFormField from '../form-field/CoarFormField.vue';
import TokenScaleEditor from './TokenScaleEditor.vue';
import {
  DEFAULTS, CONTROL_RANGES, panelRequest, RADIUS_OPTIONS, DROPDOWN_RADIUS_OPTIONS, SHADOW_OPTIONS, FONT_OPTIONS_BODY, FONT_OPTIONS_TITLE,
  DENSITY_OPTIONS, PRESETS, SEMANTIC_GROUPS, SEMANTIC_PAL_OPTIONS, SEMANTIC_STEP_OPTIONS,
  accent, success, errorColor, warning, info,
  radiusXxs, radiusXs, radiusS, radiusM, radiusL, radiusXl,
  spacingXs, spacingS, spacingM, spacingL, spacingXl,
  density, buttonRadius, inputRadius, fieldPaddingX, fieldPaddingXEnabled,
  tagRadius, badgeRadius, cardRadius, menuRadius, popoverRadius, dropdownRadius, dialogRadius, toastRadius,
  cardShadow, menuShadow, popoverShadow, dropdownShadow, dialogShadow, toastShadow,
  fontBody, fontTitle, motionScale, motionLabel,
  isDark, themeName, activePalette, hasChanges,
  paletteOverridesFor, semanticOverridesFor, paletteSteps, previewRevision, editorTarget,
  schemeColorOverride, setSchemeColor, type PaletteKey,
  applyPreset, reset, downloadCSS, setSemantic, resetSemantic,
  baseline, hasEditorChanges, roleOverrides, ROLE_VALUE_GROUPS,
  roleValue, setRoleValue, resetRoleValue, type RoleValueEntry,
} from './theme-editor-state';
import { cleanFontFamily, cssFontFamily, fontSources, type FontRole, type FontSource } from './font-preview';
import { readColorPreviews, TEXT_ON_MIN_LC, type ColorPreview } from './color-preview';
import { checkpointItems, removeCheckpoint, renameCheckpoint } from './theme-editor-checkpoints';
import { currentCheckpoint, restoreCheckpoint, setCheckpoint } from './theme-editor-controller';

const props = defineProps<{ onClose?: () => void; hideDarkToggle?: boolean }>();
const scheme = computed(() => isDark.value ? 'dark' : 'light');

// ── Presets and checkpoints: the two ways to get a whole theme ──
type StartTab = 'presets' | 'checkpoints';
const startTab = ref<StartTab>('presets');
const checkpoints = checkpointItems();
const shownCheckpoint = computed(() => currentCheckpoint()?.id ?? null);
const checkpointName = ref('');
const renaming = ref<string | null>(null);
const renamed = ref('');

function addCheckpoint() {
  setCheckpoint(checkpointName.value, 'user');
  checkpointName.value = '';
}
function startRename(id: string, name: string) {
  renaming.value = id;
  renamed.value = name;
}
const focusCheckpoint = (id: string) => nextTick(() =>
  body.value?.querySelector<HTMLElement>(`[data-te-checkpoint="${id}"] .te-checkpoint-main`)?.focus());
/** `back`: the keyboard ended it, so the focus returns to the entry; a click elsewhere keeps its own. */
function finishRename(back: boolean, keep = true) {
  const id = renaming.value;
  if (!id) return;
  renaming.value = null;
  // An emptied name keeps the one it had, and a checkpoint removed meanwhile has none.
  if (keep && renamed.value.trim() !== '' && checkpoints.value.some((checkpoint) => checkpoint.id === id)) {
    renameCheckpoint(id, renamed.value);
  }
  if (back) void focusCheckpoint(id);
}
function deleteCheckpoint(id: string) {
  const at = checkpoints.value.findIndex((checkpoint) => checkpoint.id === id);
  removeCheckpoint(id);
  // The focus goes to the entry that took its place, or to the one before it.
  void focusCheckpoint(checkpoints.value[at]?.id ?? checkpoints.value[at - 1]?.id ?? 'start');
}
/** A checkpoint that cannot be shown says why, where it was clicked. */
const checkpointProblem = ref<{ id: string; message: string } | null>(null);
function showCheckpoint(id: string) {
  checkpointProblem.value = null;
  try {
    restoreCheckpoint(id, 'user');
  } catch (error) {
    checkpointProblem.value = { id, message: error instanceof Error ? error.message : String(error) };
  }
}
const checkpointDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });

// A part named by code (the controller's `open`) is shown: a tab is chosen, a section opened and brought into view.
const body = useTemplateRef<HTMLElement>('body');
watch([panelRequest, body], async ([request]) => {
  if (!request?.open || !request.section || !body.value) return;
  // Shown once: a panel somebody opens later starts where it always does.
  panelRequest.value = null;
  if (request.section === 'presets' || request.section === 'checkpoints') {
    startTab.value = request.section;
    body.value.scrollTop = 0;
    return;
  }
  await nextTick();
  const section = body.value?.querySelector<HTMLDetailsElement>(`[data-te-section="${request.section}"]`);
  if (!section) return;
  section.open = true;
  section.scrollIntoView?.({ block: 'start' });
}, { immediate: true });
const paletteOverrides = computed(() => paletteOverridesFor(scheme.value));
const semanticOverrides = computed(() => semanticOverridesFor(scheme.value));

const BASE_COLORS: { key: PaletteKey; label: string; palette: string; model: Ref<string> }[] = [
  { key: 'accent', label: 'Accent', palette: 'Accent', model: accent },
  { key: 'success', label: 'Success', palette: 'Success (green)', model: success },
  { key: 'error', label: 'Error', palette: 'Error (red)', model: errorColor },
  { key: 'warning', label: 'Warning', palette: 'Warning (amber)', model: warning },
  { key: 'info', label: 'Info', palette: 'Info (slate)', model: info },
];
type BaseColor = (typeof BASE_COLORS)[number];
const BASE_GROUPS = [
  { label: 'Brand color', colors: BASE_COLORS.slice(0, 1) },
  { label: 'Status colors', colors: BASE_COLORS.slice(1) },
];

/** What the edited scope shows in the selected scheme: base, fill and the text on it. */
const previews = ref<Partial<Record<PaletteKey, ColorPreview>>>({});
watch([previewRevision, scheme], () => {
  previews.value = readColorPreviews(editorTarget(), scheme.value, BASE_COLORS.map((color) => color.key));
}, { immediate: true, flush: 'post' });

const baseToken = (color: BaseColor) => `--coar-theme-${color.key}`;
const inkToken = (color: BaseColor) => `--coar-text-on-${color.key}`;

/** Light is the control itself; a dark base follows it until it is unlocked. */
function baseLocked(color: BaseColor) {
  return scheme.value === 'dark' && schemeColorOverride(baseToken(color), 'dark') === undefined;
}
function baseValue(color: BaseColor) {
  if (scheme.value === 'light') return color.model.value;
  return schemeColorOverride(baseToken(color), 'dark') ?? previews.value[color.key]?.base ?? color.model.value;
}
function setBase(color: BaseColor, value: string) {
  setSchemeColor(baseToken(color), scheme.value, value);
}
function toggleBaseLock(color: BaseColor) {
  // Unlocking starts from the color dark shows now; locking drops it again.
  setSchemeColor(baseToken(color), 'dark', baseLocked(color) ? baseValue(color) : undefined);
}

/** The text on a fill is calculated in both schemes until it is unlocked. */
function inkLocked(color: BaseColor) {
  return schemeColorOverride(inkToken(color), scheme.value) === undefined;
}
function inkValue(color: BaseColor) {
  return schemeColorOverride(inkToken(color), scheme.value) ?? previews.value[color.key]?.ink ?? '#ffffff';
}
function setInk(color: BaseColor, value: string) {
  setSchemeColor(inkToken(color), scheme.value, value);
}
function toggleInkLock(color: BaseColor) {
  setSchemeColor(inkToken(color), scheme.value, inkLocked(color) ? inkValue(color) : undefined);
}
function lowContrast(color: BaseColor) {
  const preview = previews.value[color.key];
  return !!preview && Math.abs(preview.contrast) < TEXT_ON_MIN_LC;
}

/** The entry of the font lists that opens a field for any other family name. */
const OTHER_FONT = '\u0000other';
const fontField = (role: FontRole, label: string, model: Ref<string>, options: string[]) => ({
  role, label, model, options,
  select: [...options.map((name) => ({ value: name, label: name })), { value: OTHER_FONT, label: 'Other font…' }],
});
const FONT_FIELDS = [
  fontField('body', 'Body', fontBody, FONT_OPTIONS_BODY),
  fontField('title', 'Title', fontTitle, FONT_OPTIONS_TITLE),
];
type FontField = (typeof FONT_FIELDS)[number];

/** Roles whose field for another name is open although the font is still one of the list. */
const otherFontOpen = reactive<Record<FontRole, boolean>>({ body: false, title: false });

// A font of the list, wherever it comes from (a preset, Reset, or its name typed into
// the field), is shown as that entry again.
for (const font of FONT_FIELDS) {
  watch(font.model, (name) => {
    if (font.options.includes(name)) otherFontOpen[font.role] = false;
  });
}

function fontChoice(font: FontField): string {
  return otherFontOpen[font.role] || !font.options.includes(font.model.value) ? OTHER_FONT : font.model.value;
}

function chooseFont(font: FontField, value: string | null) {
  if (value === null) return;
  // "Other font…" opens the field; the font changes once a name is entered.
  otherFontOpen[font.role] = value === OTHER_FONT;
  if (value !== OTHER_FONT) font.model.value = value;
}

/** What the editor says under a font field; nothing where there is nothing to do. */
const FONT_SOURCE_NOTES: Record<FontSource, string> = {
  generic: '',
  page: '',
  loading: 'Loading a preview from Google Fonts…',
  google: 'Preview from Google Fonts. The downloaded theme only names this font: load it in your app.',
  unknown: 'Not on Google Fonts. It shows only where this font is installed.',
  off: 'This page does not load this font: you see the fallback.',
};

function setFont(model: Ref<string>, event: Event) {
  const input = event.target as HTMLInputElement;
  // An emptied field keeps the font it had.
  const name = cleanFontFamily(input.value);
  if (name) model.value = name;
  else input.value = '';
}

const PAIR = /^light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)$/i;

/** The two colours of a `light-dark()` value; null when the value is written another way. */
function pairOf(token: string): [string, string] | null {
  const match = roleValue(token).match(PAIR);
  return match ? [match[1], match[2]] : null;
}

function setPair(token: string, index: 0 | 1, colour: string) {
  const pair = pairOf(token);
  if (!pair) return;
  pair[index] = colour;
  setRoleValue(token, `light-dark(${pair[0]}, ${pair[1]})`);
}

function setLength(entry: RoleValueEntry, raw: string) {
  const value = raw.trim();
  if (value === '') return resetRoleValue(entry.token);
  setRoleValue(entry.token, entry.kind === 'length' && /^-?[\d.]+$/.test(value) ? `${value}px` : value);
}
</script>

<template>
  <aside class="te-panel">

    <!-- Header -->
    <header class="te-header">
      <svg class="te-header-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/>
        <circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/>
        <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>
      </svg>
      <span class="te-header-title">Theme Editor</span>
      <div class="te-header-actions">
        <button class="te-icon-btn" @click="props.onClose?.()" title="Close">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      </div>
    </header>

    <!-- Scrollable body -->
    <div ref="body" class="te-body">

      <!-- A whole theme at once: a preset of the library, or a checkpoint set here -->
      <div class="te-presets-section">
        <div class="te-tabs" role="tablist" aria-label="Whole themes">
          <button
            v-for="tab in (['presets', 'checkpoints'] as const)"
            :id="`te-tab-${tab}`" :key="tab"
            class="te-tab" :class="{ 'te-tab--active': startTab === tab }"
            role="tab" type="button" :aria-selected="startTab === tab" :aria-controls="startTab === tab ? `te-tabpanel-${tab}` : undefined"
            :tabindex="startTab === tab ? 0 : -1"
            @click="startTab = tab"
            @keydown.left.right.prevent="startTab = tab === 'presets' ? 'checkpoints' : 'presets'; ($event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`#te-tab-${startTab}`)?.focus()"
          >
            {{ tab === 'presets' ? 'Presets' : 'Checkpoints' }}
            <span v-if="tab === 'checkpoints' && checkpoints.length" class="te-tab-count">{{ checkpoints.length }}</span>
          </button>
        </div>

        <div v-if="startTab === 'presets'" id="te-tabpanel-presets" class="te-preset-grid" role="tabpanel" aria-labelledby="te-tab-presets">
          <button
            v-for="preset in PRESETS"
            :key="preset.id"
            class="te-preset-card"
            @click="applyPreset(preset)"
          >
            <span class="te-preset-name">{{ preset.label }}</span>
            <span class="te-preset-desc">{{ preset.description }}</span>
          </button>
        </div>

        <div v-else id="te-tabpanel-checkpoints" class="te-checkpoints" role="tabpanel" aria-labelledby="te-tab-checkpoints">
          <form class="te-checkpoint-new" @submit.prevent="addCheckpoint">
            <input
              v-model="checkpointName" class="te-checkpoint-input" type="text" maxlength="80"
              placeholder="Name (optional)" aria-label="Name of the new checkpoint"
            />
            <CoarButton type="submit" variant="secondary" size="xs">Set checkpoint</CoarButton>
          </form>
          <ul class="te-checkpoint-list">
            <li class="te-checkpoint" :class="{ 'te-checkpoint--shown': !hasEditorChanges }" data-te-checkpoint="start">
              <button class="te-checkpoint-main" type="button" :aria-current="!hasEditorChanges ? 'true' : undefined" @click="reset">
                <span class="te-preset-name">Starting point</span>
                <span class="te-preset-desc">The page without the editor's changes</span>
              </button>
            </li>
            <li
              v-for="checkpoint in checkpoints" :key="checkpoint.id"
              class="te-checkpoint" :class="{ 'te-checkpoint--shown': shownCheckpoint === checkpoint.id }"
              :data-te-checkpoint="checkpoint.id"
            >
              <form v-if="renaming === checkpoint.id" class="te-checkpoint-main" @submit.prevent="finishRename(true)">
                <input
                  :ref="(el) => (el as HTMLInputElement | null)?.focus()"
                  v-model="renamed" class="te-checkpoint-input" type="text" maxlength="80" aria-label="Name of the checkpoint"
                  @blur="finishRename(false)" @keydown.esc.stop="finishRename(true, false)"
                />
              </form>
              <button
                v-else class="te-checkpoint-main" type="button"
                :aria-current="shownCheckpoint === checkpoint.id ? 'true' : undefined"
                @click="showCheckpoint(checkpoint.id)"
              >
                <span class="te-preset-name">{{ checkpoint.name }}</span>
                <span class="te-preset-desc">
                  <span v-if="checkpoint.by !== 'user'" class="te-checkpoint-by">{{ checkpoint.by === 'agent' ? 'Agent' : 'Automatic' }}</span>
                  {{ checkpointDate(checkpoint.createdAt) }}
                </span>
                <span v-if="checkpointProblem?.id === checkpoint.id" class="te-checkpoint-problem" role="alert">{{ checkpointProblem.message }}</span>
              </button>
              <button class="te-icon-btn" type="button" title="Rename" :aria-label="`Rename ${checkpoint.name}`" @click="startRename(checkpoint.id, checkpoint.name)">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
              </button>
              <button class="te-icon-btn" type="button" title="Delete" :aria-label="`Delete ${checkpoint.name}`" @click="deleteCheckpoint(checkpoint.id)">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/></svg>
              </button>
            </li>
          </ul>
        </div>
      </div>

      <!-- Values of the loaded role theme -->
      <details class="te-accordion" data-te-section="theme-values" data-te-role-values>
        <summary class="te-acc-summary">
          <span class="te-acc-title">Values of this theme</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div v-for="group in ROLE_VALUE_GROUPS" :key="group.label" class="te-section">
            <div class="te-section-label">{{ group.label }}</div>
            <div v-for="entry in group.entries" :key="entry.token" class="te-role-row" :data-te-role="entry.token">
              <span class="te-role-name" :title="entry.token">{{ entry.label }}</span>
              <template v-if="entry.kind === 'pair' && pairOf(entry.token)">
                <input
                  type="color" class="te-color-swatch" :value="pairOf(entry.token)![0]" :aria-label="`${entry.label}, light`"
                  @input="setPair(entry.token, 0, ($event.target as HTMLInputElement).value)"
                />
                <input
                  type="color" class="te-color-swatch" :value="pairOf(entry.token)![1]" :aria-label="`${entry.label}, dark`"
                  @input="setPair(entry.token, 1, ($event.target as HTMLInputElement).value)"
                />
              </template>
              <input
                v-else
                class="te-role-input" :value="roleValue(entry.token)" :aria-label="entry.label" spellcheck="false"
                @change="setLength(entry, ($event.target as HTMLInputElement).value)"
              />
              <button
                class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': entry.token in roleOverrides }"
                :disabled="!(entry.token in roleOverrides)" title="Reset to the preset" @click="resetRoleValue(entry.token)"
              ><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
          </div>
        </div>
      </details>

      <!-- Brand -->
      <details class="te-accordion" data-te-section="brand" open>
        <summary class="te-acc-summary">
          <span class="te-acc-title">Brand</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">

          <div class="te-section" data-te-scheme>
            <div class="te-section-label">Appearance</div>
            <CoarSegmentedControl
              v-if="!props.hideDarkToggle"
              v-model="isDark"
              :options="[{ value: false, label: 'Light' }, { value: true, label: 'Dark' }]"
              size="s"
              full-width
            />
            <p class="te-hint">
              <template v-if="scheme === 'dark'">You edit the dark colors. A locked one follows the light color; unlock it to choose another.</template>
              <template v-else>You edit the light colors. Dark follows them until you unlock a dark color.</template>
              <template v-if="props.hideDarkToggle"> Switch light and dark in the app.</template>
            </p>
          </div>

          <div v-for="group in BASE_GROUPS" :key="group.label" class="te-section">
            <div class="te-section-label">{{ group.label }}</div>
            <div v-for="color in group.colors" :key="color.key" class="te-base" :data-te-base="color.key">
              <div class="te-color-row">
                <input
                  type="color" class="te-color-swatch" :value="baseValue(color)" :disabled="baseLocked(color)"
                  :aria-label="`${color.label}, ${scheme}`"
                  @input="setBase(color, ($event.target as HTMLInputElement).value)"
                />
                <span class="te-color-name">{{ color.label }}</span>
                <code class="te-color-hex">{{ baseValue(color) }}</code>
                <button
                  v-if="scheme === 'dark'"
                  class="te-lock-btn" :class="{ 'te-lock-btn--open': !baseLocked(color) }"
                  :aria-label="baseLocked(color) ? `Unlock dark ${color.label}` : `Lock dark ${color.label} to light`"
                  :title="baseLocked(color) ? 'Follows the light color. Unlock to choose a dark one.' : 'Chosen for dark. Lock to follow the light color again.'"
                  @click="toggleBaseLock(color)"
                ><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path v-if="baseLocked(color)" d="M7 11V7a5 5 0 0 1 10 0v4"/><path v-else d="M7 11V7a5 5 0 0 1 9.9-1"/></svg></button>
                <button class="te-palette-btn" :class="{ 'te-palette-btn--active': activePalette === color.key }" @click="activePalette = activePalette === color.key ? null : color.key" :title="`Edit the ${scheme} 50–900 palette`">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>
                </button>
              </div>
              <div class="te-ink-row">
                <span class="te-ink-sample" :style="{ background: previews[color.key]?.fill, color: previews[color.key]?.ink }" aria-hidden="true">Aa</span>
                <span class="te-ink-name">Text on {{ color.label }}</span>
                <input
                  v-if="!inkLocked(color)"
                  type="color" class="te-color-swatch te-color-swatch--s" :value="inkValue(color)"
                  :aria-label="`Text on ${color.label}, ${scheme}`"
                  @input="setInk(color, ($event.target as HTMLInputElement).value)"
                />
                <span
                  v-if="previews[color.key]" class="te-ink-lc" :class="{ 'te-ink-lc--low': lowContrast(color) }"
                  title="APCA contrast of the text on this color"
                >Lc {{ Math.round(Math.abs(previews[color.key]!.contrast)) }}</span>
                <button
                  class="te-lock-btn" :class="{ 'te-lock-btn--open': !inkLocked(color) }"
                  :aria-label="inkLocked(color) ? `Unlock text on ${color.label}` : `Lock text on ${color.label}`"
                  :title="inkLocked(color) ? 'Calculated for the best contrast. Unlock to choose it.' : 'Chosen. Lock to calculate it again.'"
                  @click="toggleInkLock(color)"
                ><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path v-if="inkLocked(color)" d="M7 11V7a5 5 0 0 1 10 0v4"/><path v-else d="M7 11V7a5 5 0 0 1 9.9-1"/></svg></button>
              </div>
              <p v-if="lowContrast(color)" class="te-ink-warning" role="status">
                Text on {{ color.label }} is hard to read: APCA Lc {{ Math.round(Math.abs(previews[color.key]!.contrast)) }}, below {{ TEXT_ON_MIN_LC }}.
              </p>
            </div>
          </div>

        </div>
      </details>

      <!-- Semantic colors -->
      <details class="te-accordion" data-te-section="semantic">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Semantic colors</span>
          <span class="te-badge">Advanced</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div v-for="group in SEMANTIC_GROUPS" :key="group.label" class="te-section">
            <div class="te-section-label">{{ group.label }}</div>
            <div v-for="entry in group.entries" :key="entry.token" class="te-sem-row">
              <span class="te-sem-swatch" :style="{ background: `var(${entry.token})` }"></span>
              <span class="te-sem-label">{{ entry.label }}</span>
              <CoarSelect
                :model-value="semanticOverrides[entry.token]?.palette ?? entry.defaultPalette"
                @update:model-value="setSemantic(entry, 'palette', $event as string, scheme)"
                :options="SEMANTIC_PAL_OPTIONS"
                size="xs"
                style="width:80px;flex-shrink:0"
              />
              <CoarSelect
                :model-value="semanticOverrides[entry.token]?.step ?? entry.defaultStep"
                @update:model-value="setSemantic(entry, 'step', $event as number, scheme)"
                :options="SEMANTIC_STEP_OPTIONS"
                size="xs"
                style="width:58px;flex-shrink:0"
              />
              <button
                class="te-icon-btn te-icon-btn--reset"
                :class="{ 'te-icon-btn--changed': !!semanticOverrides[entry.token] }"
                :disabled="!semanticOverrides[entry.token]"
                @click="resetSemantic(entry.token, scheme)"
                title="Reset"
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
              </button>
            </div>
          </div>
        </div>
      </details>

      <!-- Typography -->
      <details class="te-accordion" data-te-section="typography">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Typography</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <div class="te-section-label">Font families</div>
            <!-- The fonts the list offers, or any other family by name: a font the page lacks is previewed (font-preview.ts). -->
            <div v-for="font in FONT_FIELDS" :key="font.role" class="te-font-field" :data-te-font="font.role">
              <div class="te-font-row">
                <span class="te-font-label">{{ font.label }}</span>
                <CoarSelect
                  :model-value="fontChoice(font)" :options="font.select" size="s" style="flex:1"
                  :aria-label="`${font.label} font`" @update:model-value="chooseFont(font, $event)"
                />
              </div>
              <input
                v-if="fontChoice(font) === OTHER_FONT"
                class="te-font-input" :value="font.options.includes(font.model.value) ? '' : font.model.value"
                :aria-label="`${font.label} font, by name`" placeholder="Font family, e.g. Fraunces"
                spellcheck="false" autocomplete="off" @change="setFont(font.model, $event)"
              />
              <p v-if="FONT_SOURCE_NOTES[fontSources[font.role]]" class="te-font-note" :data-te-font-source="fontSources[font.role]">
                {{ FONT_SOURCE_NOTES[fontSources[font.role]] }}
              </p>
            </div>
            <p class="te-font-preview" :style="{ fontFamily: cssFontFamily(fontBody) + ', sans-serif' }">
              The quick brown fox jumps over the lazy dog.
            </p>
            <p class="te-font-preview te-font-preview--title" :style="{ fontFamily: cssFontFamily(fontTitle) + ', sans-serif' }">
              Heading Preview
            </p>
          </div>
        </div>
      </details>

      <!-- Radius scale -->
      <details class="te-accordion" data-te-section="radius">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Radius scale</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <div class="te-scale-row">
              <span class="te-scale-name">XXS</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.radius" v-model.number="radiusXxs" />
              <span class="te-scale-val">{{ radiusXxs }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': radiusXxs !== baseline.radiusXxs }" :disabled="radiusXxs === baseline.radiusXxs" @click="radiusXxs = baseline.radiusXxs" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div class="te-scale-row">
              <span class="te-scale-name">XS</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.radius" v-model.number="radiusXs" />
              <span class="te-scale-val">{{ radiusXs }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': radiusXs !== baseline.radiusXs }" :disabled="radiusXs === baseline.radiusXs" @click="radiusXs = baseline.radiusXs" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div class="te-scale-row">
              <span class="te-scale-name">S</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.radius" v-model.number="radiusS" />
              <span class="te-scale-val">{{ radiusS }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': radiusS !== baseline.radiusS }" :disabled="radiusS === baseline.radiusS" @click="radiusS = baseline.radiusS" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div class="te-scale-row">
              <span class="te-scale-name">M</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.radius" v-model.number="radiusM" />
              <span class="te-scale-val">{{ radiusM }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': radiusM !== baseline.radiusM }" :disabled="radiusM === baseline.radiusM" @click="radiusM = baseline.radiusM" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div class="te-scale-row">
              <span class="te-scale-name">L</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.radius" v-model.number="radiusL" />
              <span class="te-scale-val">{{ radiusL }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': radiusL !== baseline.radiusL }" :disabled="radiusL === baseline.radiusL" @click="radiusL = baseline.radiusL" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div class="te-scale-row">
              <span class="te-scale-name">XL</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.radius" v-model.number="radiusXl" />
              <span class="te-scale-val">{{ radiusXl }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': radiusXl !== baseline.radiusXl }" :disabled="radiusXl === baseline.radiusXl" @click="radiusXl = baseline.radiusXl" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
          </div>
        </div>
      </details>

      <!-- Spacing scale -->
      <details class="te-accordion" data-te-section="spacing">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Spacing scale</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <div class="te-scale-row">
              <span class="te-scale-name">XS</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.spacing" v-model.number="spacingXs" />
              <span class="te-scale-val">{{ spacingXs }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': spacingXs !== baseline.spacingXs }" :disabled="spacingXs === baseline.spacingXs" @click="spacingXs = baseline.spacingXs" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div class="te-scale-row">
              <span class="te-scale-name">S</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.spacing" v-model.number="spacingS" />
              <span class="te-scale-val">{{ spacingS }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': spacingS !== baseline.spacingS }" :disabled="spacingS === baseline.spacingS" @click="spacingS = baseline.spacingS" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div class="te-scale-row">
              <span class="te-scale-name">M</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.spacing" v-model.number="spacingM" />
              <span class="te-scale-val">{{ spacingM }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': spacingM !== baseline.spacingM }" :disabled="spacingM === baseline.spacingM" @click="spacingM = baseline.spacingM" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div class="te-scale-row">
              <span class="te-scale-name">L</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.spacing" v-model.number="spacingL" />
              <span class="te-scale-val">{{ spacingL }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': spacingL !== baseline.spacingL }" :disabled="spacingL === baseline.spacingL" @click="spacingL = baseline.spacingL" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div class="te-scale-row">
              <span class="te-scale-name">XL</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.spacing" v-model.number="spacingXl" />
              <span class="te-scale-val">{{ spacingXl }}px</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': spacingXl !== baseline.spacingXl }" :disabled="spacingXl === baseline.spacingXl" @click="spacingXl = baseline.spacingXl" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
          </div>
          <div class="te-section">
            <div class="te-section-label">Component density</div>
            <CoarSegmentedControl v-model="density" :options="DENSITY_OPTIONS" size="s" full-width />
          </div>
        </div>
      </details>

      <!-- Motion -->
      <details class="te-accordion" data-te-section="motion">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Motion</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <div class="te-section-label">
              Animation speed
              <span class="te-badge">{{ motionLabel(motionScale) }}</span>
            </div>
            <div class="te-scale-row" style="margin-top:4px">
              <span class="te-scale-name" style="font-size:14px;width:20px">⚡</span>
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.motionScale" v-model.number="motionScale" />
              <span class="te-scale-name" style="font-size:14px;width:20px;text-align:right">🐢</span>
            </div>
            <p class="te-hint" style="margin-top:8px">Scales all <code>--coar-duration-*</code> tokens (0 = instant, 3 = very slow).</p>
          </div>
        </div>
      </details>

      <!-- Components divider -->
      <div class="te-components-divider">Components</div>

      <!-- Inputs -->
      <details class="te-accordion" data-te-section="inputs">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Inputs</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <CoarFormField label="Corner radius" class="te-field">
              <TokenScaleEditor v-model="inputRadius" category="radius" />
            </CoarFormField>
          </div>
          <div class="te-section">
            <div class="te-section-label">
              Field padding
              <CoarSwitch v-model="fieldPaddingXEnabled" label="Override" size="s" style="margin-left:auto" />
            </div>
            <div class="te-scale-row" :class="{ 'te-scale-row--disabled': !fieldPaddingXEnabled }">
              <input type="range" class="te-slider" v-bind="CONTROL_RANGES.fieldPaddingX" v-model.number="fieldPaddingX" :disabled="!fieldPaddingXEnabled" />
              <span class="te-scale-val">{{ fieldPaddingXEnabled ? fieldPaddingX + 'px' : 'Auto' }}</span>
              <button class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': fieldPaddingXEnabled }" :disabled="!fieldPaddingXEnabled" @click="fieldPaddingX = baseline.fieldPaddingX; fieldPaddingXEnabled = baseline.fieldPaddingX !== DEFAULTS.fieldPaddingX" title="Reset"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <p class="te-hint">
              <template v-if="fieldPaddingXEnabled">Fixed override through <code>--coar-field-padding-x</code>.</template>
              <template v-else>Shared by text/password/number/select fields. Tight affixes use half this value.</template>
            </p>
          </div>
        </div>
      </details>

      <!-- Buttons -->
      <details class="te-accordion" data-te-section="buttons">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Buttons</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <CoarFormField label="Corner radius" class="te-field">
              <CoarSelect v-model="buttonRadius" :options="RADIUS_OPTIONS" size="s" />
            </CoarFormField>
          </div>
        </div>
      </details>

      <!-- Tags & Badges -->
      <details class="te-accordion" data-te-section="tags">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Tags &amp; Badges</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <div class="te-section-label">Corner radius</div>
            <div class="te-radius-row">
              <span class="te-radius-label">Tag</span>
              <CoarSelect v-model="tagRadius" :options="RADIUS_OPTIONS" size="s" style="flex:1" />
            </div>
            <div class="te-radius-row" style="margin-top:8px">
              <span class="te-radius-label">Badge</span>
              <CoarSelect v-model="badgeRadius" :options="RADIUS_OPTIONS" size="s" style="flex:1" />
            </div>
          </div>
        </div>
      </details>

      <!-- Cards -->
      <details class="te-accordion" data-te-section="cards">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Cards</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <CoarFormField label="Corner radius" class="te-field">
              <CoarSelect v-model="cardRadius" :options="RADIUS_OPTIONS" size="s" />
            </CoarFormField>
          </div>
          <div class="te-section">
            <CoarFormField label="Shadow" class="te-field">
              <CoarSelect v-model="cardShadow" :options="SHADOW_OPTIONS" size="s" />
            </CoarFormField>
          </div>
        </div>
      </details>

      <!-- Overlays -->
      <details class="te-accordion" data-te-section="overlays">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Overlays</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <div class="te-section-label">Corner radius</div>
            <div v-for="row in [{ label:'Menu', v: menuRadius, set:(v:string)=>menuRadius=v, opts: RADIUS_OPTIONS }, { label:'Popover', v: popoverRadius, set:(v:string)=>popoverRadius=v, opts: RADIUS_OPTIONS }, { label:'Dropdown', v: dropdownRadius, set:(v:string)=>dropdownRadius=v, opts: DROPDOWN_RADIUS_OPTIONS }]" :key="row.label" class="te-radius-row">
              <span class="te-radius-label">{{ row.label }}</span>
              <CoarSelect :model-value="row.v" @update:model-value="row.set($event as string)" :options="row.opts" size="s" style="flex:1" />
            </div>
          </div>
          <div class="te-section">
            <div class="te-section-label">Shadow</div>
            <div v-for="row in [{ label:'Menu', v: menuShadow, set:(v:string)=>menuShadow=v }, { label:'Popover', v: popoverShadow, set:(v:string)=>popoverShadow=v }, { label:'Dropdown', v: dropdownShadow, set:(v:string)=>dropdownShadow=v }]" :key="row.label" class="te-radius-row">
              <span class="te-radius-label">{{ row.label }}</span>
              <CoarSelect :model-value="row.v" @update:model-value="row.set($event as string)" :options="SHADOW_OPTIONS" size="s" style="flex:1" />
            </div>
          </div>
        </div>
      </details>

      <!-- Dialogs & Toasts -->
      <details class="te-accordion" data-te-section="dialogs">
        <summary class="te-acc-summary">
          <span class="te-acc-title">Dialogs &amp; Toasts</span>
          <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </summary>
        <div class="te-accordion-body">
          <div class="te-section">
            <div class="te-section-label">Corner radius</div>
            <div v-for="row in [{ label:'Dialog', v: dialogRadius, set:(v:string)=>dialogRadius=v }, { label:'Toast', v: toastRadius, set:(v:string)=>toastRadius=v }]" :key="row.label" class="te-radius-row">
              <span class="te-radius-label">{{ row.label }}</span>
              <CoarSelect :model-value="row.v" @update:model-value="row.set($event as string)" :options="RADIUS_OPTIONS" size="s" style="flex:1" />
            </div>
          </div>
          <div class="te-section">
            <div class="te-section-label">Shadow</div>
            <div v-for="row in [{ label:'Dialog', v: dialogShadow, set:(v:string)=>dialogShadow=v }, { label:'Toast', v: toastShadow, set:(v:string)=>toastShadow=v }]" :key="row.label" class="te-radius-row">
              <span class="te-radius-label">{{ row.label }}</span>
              <CoarSelect :model-value="row.v" @update:model-value="row.set($event as string)" :options="SHADOW_OPTIONS" size="s" style="flex:1" />
            </div>
          </div>
        </div>
      </details>

    </div>

    <!-- Footer -->
    <footer class="te-footer">
      <div class="te-theme-name-row">
        <span class="te-theme-name-prefix">.coar-theme--</span>
        <input
          v-model="themeName"
          class="te-theme-name-input"
          placeholder="custom"
          maxlength="40"
          spellcheck="false"
          aria-label="Theme class name"
        />
      </div>
      <CoarButton variant="primary" size="m" full-width :disabled="!hasChanges" @click="downloadCSS">
        <template #prefix><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg></template>
        Download CSS
      </CoarButton>
      <p class="te-footer-hint">Apply with <code>&lt;html class="coar-theme--{{ themeName || 'custom' }}"&gt;</code></p>
    </footer>

    <!-- Palette editor of the selected scheme -->
    <template v-for="color in BASE_COLORS" :key="color.key">
      <CoarPaletteEditor
        v-if="activePalette === color.key"
        :label="color.palette" :base-color="baseValue(color)" :scheme="scheme" :steps="paletteSteps(color.key, scheme)"
        :model-value="paletteOverrides[color.key]" @update:model-value="paletteOverrides[color.key] = $event"
        @close="activePalette = null"
      />
    </template>

  </aside>
</template>

<style scoped>
/* ── Panel frame ──────────────────────────────────────────────
   The outer positioning (.te-overlay-panel) lives in CoarThemeEditor.vue's global style.
   These are the interior panel styles. */
.te-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-family: var(--coar-body-base-family, Poppins, sans-serif);
  font-size: var(--coar-ui-font-size, 13px);
  color: var(--coar-text-neutral-primary, #1a1a1a);
}

/* ── Header ──────────────────────────────────────────── */
.te-header {
  display: flex; align-items: center; gap: 8px;
  padding: 0 12px 0 16px; height: 52px;
  border-bottom: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8);
  flex-shrink: 0;
  background: var(--coar-background-neutral-primary, #fff);
}
.te-header-icon { color: var(--coar-background-accent-primary, #1183CD); flex-shrink: 0; }
.te-header-title { flex: 1; font-weight: 600; font-size: 13px; color: var(--coar-text-neutral-primary, #1a1a1a); }
.te-header-actions { display: flex; align-items: center; gap: 2px; }

/* ── Icon buttons ────────────────────────────────────── */
.te-icon-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  border: none; background: transparent; cursor: pointer;
  color: var(--coar-text-neutral-tertiary, #8c8c8c);
  border-radius: 6px; padding: 0; width: 28px; height: 28px;
  font-size: 12px; font-weight: 500;
  transition: background 0.12s, color 0.12s;
}
.te-icon-btn:hover { background: var(--coar-background-neutral-secondary, #f5f5f5); color: var(--coar-text-neutral-primary, #1a1a1a); }
.te-icon-btn--reset { width: 22px; height: 22px; flex-shrink: 0; color: var(--coar-border-neutral-tertiary, #ccc); }
.te-icon-btn--reset:disabled { cursor: default; }
.te-icon-btn--reset:not(:disabled):hover { background: var(--coar-background-neutral-secondary, #f0f0f0); color: var(--coar-text-neutral-secondary, #555); }
.te-icon-btn--changed { color: var(--coar-background-accent-primary, #1183CD) !important; }

/* ── Body ────────────────────────────────────────────── */
/* position: relative makes te-body the containing block for any absolutely
   positioned descendant (e.g. a control's visually-hidden input), so its own
   overflow clip applies to them — otherwise such elements escape to a higher
   positioned ancestor and inflate the outer panel's scrollHeight. */
.te-body { flex: 1; overflow-y: auto; position: relative; }

/* ── Presets section ─────────────────────────────────── */
.te-presets-section {
  padding: 14px 16px;
  border-bottom: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8);
}

.te-tabs {
  display: flex; gap: 2px; padding: 2px; margin-bottom: 10px;
  border-radius: 8px; background: var(--coar-background-neutral-secondary, #f5f5f5);
}
.te-tab {
  flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border: none; background: transparent; cursor: pointer; border-radius: 6px; padding: 5px 8px;
  font: inherit; font-size: 12px; font-weight: 600;
  color: var(--coar-text-neutral-tertiary, #8c8c8c);
}
.te-tab:hover { color: var(--coar-text-neutral-primary, #1a1a1a); }
.te-tab--active {
  background: var(--coar-background-neutral-primary, #fff); color: var(--coar-text-neutral-primary, #1a1a1a);
  box-shadow: 0 1px 2px rgb(0 0 0 / .12);
}
.te-tab-count { font-weight: 500; color: var(--coar-text-neutral-tertiary, #8c8c8c); }

/* ── Checkpoints ─────────────────────────────────────── */
.te-checkpoint-new { display: flex; gap: 6px; margin-bottom: 8px; }
.te-checkpoint-input {
  flex: 1; min-width: 0; height: 26px; padding: 0 8px; font: inherit; font-size: 12px;
  color: var(--coar-text-neutral-primary, #1a1a1a); background: var(--coar-background-neutral-primary, #fff);
  border: 1px solid var(--coar-border-neutral-secondary, #d0d0d0); border-radius: 6px;
}
.te-checkpoint-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.te-checkpoint {
  display: flex; align-items: center; gap: 2px; padding-right: 4px;
  border: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8); border-radius: 8px;
  background: var(--coar-background-neutral-primary, #fff);
}
.te-checkpoint:hover { border-color: var(--coar-border-accent-primary, #1183CD); }
.te-checkpoint--shown { border-color: var(--coar-border-accent-primary, #1183CD); background: var(--coar-background-accent-tertiary, #f0f8fd); }
.te-checkpoint-main {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; align-items: stretch; text-align: left;
  border: none; background: transparent; cursor: pointer; padding: 7px 10px; font: inherit; color: inherit; border-radius: 8px;
}
.te-checkpoint-problem { font-size: var(--coar-caption-font-size, 11px); color: var(--coar-text-semantic-error-bold, #b3261e); }
.te-checkpoint-by {
  margin-right: 4px; padding: 0 5px; border-radius: 4px; font-weight: 600;
  background: var(--coar-background-neutral-secondary, #f0f0f0); color: var(--coar-text-neutral-secondary, #555);
}

/* ── Accordion ───────────────────────────────────────── */
.te-accordion {
  border-bottom: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8);
}
.te-acc-summary {
  display: flex; align-items: center; gap: 6px;
  padding: 11px 16px;
  cursor: pointer;
  list-style: none;
  user-select: none;
  font-size: var(--coar-ui-font-size, 12px); font-weight: var(--coar-label-font-weight, 600);
  color: var(--coar-text-neutral-primary, #1a1a1a);
  transition: background 0.1s;
}
.te-acc-summary::-webkit-details-marker { display: none; }
.te-acc-summary:hover { background: var(--coar-background-neutral-secondary, #f8f8f8); }
.te-acc-title { flex: 1; }
.te-acc-arrow {
  flex-shrink: 0;
  color: var(--coar-text-neutral-tertiary, #8c8c8c);
  transition: transform 0.18s;
}
.te-accordion[open] .te-acc-arrow { transform: rotate(90deg); }

/* ── Accordion body & inner sections ─────────────────── */
.te-accordion-body .te-section { border-bottom: none; }
.te-accordion-body .te-section + .te-section {
  border-top: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8);
}

/* ── Components divider ──────────────────────────────── */
.te-components-divider {
  padding: 7px 16px;
  font-size: var(--coar-caption-font-size, 10px); font-weight: var(--coar-label-font-weight, 700); text-transform: uppercase; letter-spacing: .08em;
  color: var(--coar-text-neutral-tertiary, #8c8c8c);
  background: var(--coar-background-neutral-secondary, #f8f8f8);
  border-top: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8);
  border-bottom: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8);
}

/* ── Section ─────────────────────────────────────────── */
.te-section {
  padding: 14px 16px;
  border-bottom: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8);
}
.te-section:last-child { border-bottom: none; }
.te-section-label {
  display: flex; align-items: center; gap: 6px;
  font-size: var(--coar-caption-font-size, 11px); font-weight: var(--coar-label-font-weight, 600); text-transform: uppercase; letter-spacing: .05em;
  color: var(--coar-text-neutral-tertiary, #8c8c8c); margin-bottom: 10px;
}

/* CoarFormField used as a single-field label for the radius/shadow selects.
   The primitive doesn't add its own label→control gap, so restore the
   standard one here (same token the date-time pickers use). */
.te-field :deep(.coar-form-field__label) {
  margin-bottom: var(--coar-component-s-label-margin, 6px);
}
.te-badge {
  text-transform: none; letter-spacing: 0; font-weight: 500; font-size: 10px;
  background: var(--coar-background-neutral-secondary, #f0f0f0);
  color: var(--coar-text-neutral-secondary, #595959);
  padding: 1px 7px; border-radius: 99px;
}

/* ── Values of a role theme ──────────────────────────── */
.te-role-row { display: flex; align-items: center; gap: 6px; min-height: 28px; }
.te-role-name { flex: 1; min-width: 0; font-size: var(--coar-caption-font-size, 12px); color: var(--coar-text-neutral-secondary, #555); }
.te-role-input {
  width: 84px; height: 24px; padding: 0 6px; box-sizing: border-box;
  border: 1px solid var(--coar-border-input, #d6d6d6); border-radius: var(--coar-control-radius, 3px);
  background: var(--coar-surface-input, #fff); color: var(--coar-text-neutral-primary, #1a1a1a);
  font-family: inherit; font-size: var(--coar-caption-font-size, 12px);
}

/* ── Presets ─────────────────────────────────────────── */
.te-preset-grid { display: flex; flex-direction: column; gap: 6px; }
.te-preset-card {
  display: flex; flex-direction: column; gap: 2px; text-align: left;
  padding: 10px 12px; border-radius: var(--coar-card-radius, 6px);
  border: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8);
  background: var(--coar-background-neutral-secondary, #fafafa);
  cursor: pointer; transition: border-color 0.15s, background 0.15s;
  font-family: inherit;
}
.te-preset-card:hover {
  border-color: var(--coar-background-accent-primary, #1183CD);
  background: color-mix(in srgb, var(--coar-background-accent-primary, #1183CD) 6%, transparent);
}
.te-preset-name { font-size: 13px; font-weight: 600; color: var(--coar-text-neutral-primary, #1a1a1a); }
.te-preset-desc { font-size: var(--coar-caption-font-size, 11px); color: var(--coar-text-neutral-tertiary, #8c8c8c); }

/* ── Color rows ──────────────────────────────────────── */
.te-color-row { display: flex; align-items: center; gap: 9px; margin-bottom: 7px; }
.te-color-row:last-child { margin-bottom: 0; }
.te-color-swatch {
  width: 26px; height: 26px; border-radius: 6px;
  border: 1px solid var(--coar-border-neutral-tertiary, #e0e0e0);
  padding: 0; cursor: pointer; flex-shrink: 0; overflow: hidden;
  outline: none;
}
.te-color-swatch::-webkit-color-swatch-wrapper { padding: 0; }
.te-color-swatch::-webkit-color-swatch { border: none; }
.te-color-name { flex: 1; font-size: 13px; color: var(--coar-text-neutral-primary, #1a1a1a); }
.te-color-hex {
  font-size: 10px; font-family: ui-monospace, monospace;
  color: var(--coar-text-neutral-tertiary, #8c8c8c);
  background: var(--coar-background-neutral-secondary, #f5f5f5);
  padding: 1px 5px; border-radius: 3px;
}

/* ── Base colors: locks and the text on each fill ───── */
.te-base + .te-base { margin-top: 10px; }
.te-base .te-color-row { margin-bottom: 4px; }
.te-color-swatch:disabled { cursor: default; } /* the lock beside it says it is locked */
.te-color-swatch--s { width: 20px; height: 20px; border-radius: 4px; }
.te-lock-btn {
  width: 22px; height: 22px; flex-shrink: 0; padding: 0;
  display: inline-flex; align-items: center; justify-content: center;
  border: none; border-radius: 4px; background: transparent; cursor: pointer;
  color: var(--coar-text-neutral-tertiary, #8c8c8c);
}
.te-lock-btn:hover { background: var(--coar-background-neutral-secondary, #f0f0f0); color: var(--coar-text-neutral-primary, #1a1a1a); }
.te-lock-btn--open { color: var(--coar-background-accent-primary, #1183CD); }
.te-ink-row { display: flex; align-items: center; gap: 7px; padding-left: 35px; }
.te-ink-sample {
  width: 26px; height: 20px; flex-shrink: 0; border-radius: 4px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 11px; font-weight: 600; line-height: 1;
  box-shadow: inset 0 0 0 1px rgba(0,0,0,.08);
}
.te-ink-name { flex: 1; font-size: var(--coar-caption-font-size, 11px); color: var(--coar-text-neutral-secondary, #595959); }
.te-ink-lc {
  font-size: 10px; font-family: ui-monospace, monospace;
  color: var(--coar-text-neutral-tertiary, #8c8c8c);
}
.te-ink-lc--low { color: var(--coar-text-semantic-warning-bold, #a15c00); font-weight: 600; }
.te-ink-warning {
  margin: 4px 0 0 35px;
  font-size: var(--coar-caption-font-size, 11px); line-height: 1.4;
  color: var(--coar-text-semantic-warning-bold, #a15c00);
}

/* ── Palette button ──────────────────────────────────── */
.te-palette-btn {
  width: 26px; height: 26px;
  border: 1px solid var(--coar-border-neutral-tertiary, #e0e0e0);
  background: var(--coar-background-neutral-primary, #fff);
  border-radius: 6px;
  color: var(--coar-text-neutral-tertiary, #bbb); cursor: pointer; padding: 0; flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center;
  transition: color 0.12s, border-color 0.12s, background 0.12s;
}
.te-palette-btn:hover { color: var(--coar-background-accent-primary, #1183CD); border-color: var(--coar-background-accent-primary, #1183CD); }
.te-palette-btn--active {
  color: var(--coar-background-accent-primary, #1183CD);
  border-color: var(--coar-background-accent-primary, #1183CD);
  background: color-mix(in srgb, var(--coar-background-accent-primary, #1183CD) 8%, transparent);
}

/* ── Radius rows ─────────────────────────────────────── */
.te-radius-row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.te-radius-row:last-child { margin-bottom: 0; }
.te-radius-label { width: 56px; flex-shrink: 0; font-size: 12px; color: var(--coar-text-neutral-secondary, #595959); }

/* ── Typography ──────────────────────────────────────── */
.te-font-field { margin-bottom: 8px; }
.te-font-row { display: flex; align-items: center; gap: 10px; }
.te-font-input {
  display: block; width: calc(100% - 46px); margin: 6px 0 0 46px; height: 28px; padding: 0 8px; box-sizing: border-box;
  border: 1px solid var(--coar-border-input, #d6d6d6); border-radius: var(--coar-control-radius, 3px);
  background: var(--coar-surface-input, #fff); color: var(--coar-text-neutral-primary, #1a1a1a);
  font-family: inherit; font-size: 12px;
}
.te-font-input:focus-visible { outline: 2px solid var(--coar-border-accent-primary, #1183cd); outline-offset: -1px; }
.te-font-note { margin: 4px 0 0 46px; font-size: var(--coar-caption-font-size, 11px); line-height: 1.4; color: var(--coar-text-neutral-secondary, #595959); }
.te-font-label { width: 36px; flex-shrink: 0; font-size: 12px; color: var(--coar-text-neutral-secondary, #595959); }
.te-font-preview { margin: 10px 0 0; font-size: 12px; color: var(--coar-text-neutral-secondary, #595959); line-height: 1.5; }
.te-font-preview--title { font-size: 15px; font-weight: 700; margin-top: 4px; color: var(--coar-text-neutral-primary, #1a1a1a); }

/* ── Scale rows (sliders) ────────────────────────────── */
.te-scale-row { display: flex; align-items: center; gap: 8px; margin-bottom: 5px; }
.te-scale-row:last-child { margin-bottom: 0; }
.te-scale-name {
  width: 26px; flex-shrink: 0;
  font-size: 11px; font-weight: 600; color: var(--coar-text-neutral-tertiary, #8c8c8c);
  text-transform: uppercase; letter-spacing: .03em;
}
.te-scale-val {
  width: 34px; flex-shrink: 0; text-align: right;
  font-size: 10px; font-family: ui-monospace, monospace;
  color: var(--coar-text-neutral-secondary, #595959);
}
.te-slider {
  flex: 1; accent-color: var(--coar-background-accent-primary, #1183CD);
  cursor: pointer; height: 16px; border: none; background: transparent; outline: none;
}

/* ── Hint text ───────────────────────────────────────── */
.te-hint { font-size: var(--coar-caption-font-size, 11px); color: var(--coar-text-neutral-tertiary, #8c8c8c); line-height: 1.45; margin: 0; }
.te-hint code { font-family: ui-monospace, monospace; font-size: 10px; }

/* ── Disabled scale row ──────────────────────────────── */
.te-scale-row--disabled { opacity: 0.4; pointer-events: none; }

/* ── Semantic rows ───────────────────────────────────── */
.te-sem-row { display: flex; align-items: center; gap: 7px; margin-bottom: 6px; }
.te-sem-row:last-child { margin-bottom: 0; }
.te-sem-swatch { width: 18px; height: 18px; border-radius: 4px; flex-shrink: 0; box-shadow: inset 0 0 0 1px rgba(0,0,0,.08); }
.te-sem-label { flex: 1; font-size: 12px; color: var(--coar-text-neutral-primary, #1a1a1a); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* ── Footer ──────────────────────────────────────────── */
.te-theme-name-row {
  display: flex; align-items: center; gap: 0;
  background: var(--coar-background-neutral-secondary, #f5f5f5);
  border: 1px solid var(--coar-border-neutral-tertiary, #e0e0e0);
  border-radius: 6px; overflow: hidden;
  font-size: 11px; font-family: ui-monospace, monospace;
  margin-bottom: 8px;
}
.te-theme-name-prefix {
  padding: 5px 6px; color: var(--coar-text-neutral-tertiary, #8c8c8c);
  white-space: nowrap; user-select: none;
  border-right: 1px solid var(--coar-border-neutral-tertiary, #e0e0e0);
  background: var(--coar-background-neutral-tertiary, #ebebeb);
}
.te-theme-name-input {
  flex: 1; border: none; outline: none; background: transparent;
  padding: 5px 6px; font-size: 11px; font-family: ui-monospace, monospace;
  color: var(--coar-text-neutral-primary, #1a1a1a); min-width: 0;
}
.te-theme-name-input::placeholder { color: var(--coar-text-neutral-tertiary, #8c8c8c); }
.te-footer {
  padding: 14px 16px;
  border-top: 1px solid var(--coar-border-neutral-tertiary, #e8e8e8);
  flex-shrink: 0;
  background: var(--coar-background-neutral-primary, #fff);
}
.te-footer-hint { margin: 8px 0 0; font-size: var(--coar-caption-font-size, 11px); color: var(--coar-text-neutral-tertiary, #8c8c8c); line-height: 1.4; }
.te-footer-hint code { font-family: ui-monospace, monospace; font-size: 10px; }
</style>
