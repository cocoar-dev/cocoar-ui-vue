<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, useTemplateRef, watch, type Ref } from 'vue';
import CoarPaletteEditor from './CoarPaletteEditor.vue';
import { THEME_INPUTS, THEME_SECTIONS, type CoarThemeControlId, type CoarThemeInput } from './theme-controls';
import {
  CONTROL_REFS, PRESETS, SEMANTIC_PALETTE_LABELS, panelRequest, panelView,
  fieldPaddingXEnabled, fontBody, fontTitle, motionLabel, motionScale,
  isDark, themeName, activePalette, hasChanges,
  paletteOverridesFor, paletteSteps, previewRevision, editorTarget,
  schemeColorOverride, setSchemeColor, type PaletteKey, type PanelSection, type ThemePreset,
  applyPreset, reset, downloadCSS, setSemantic,
  hasEditorChanges, roleValue, setRoleValue, resetRoleValue,
} from './theme-editor-state';
import { inputChanged, readableValue, resetInput, semanticEntry, semanticValue, typedValue } from './theme-input-values';
import { editorLook } from './theme-editor-look';
import { cleanFontFamily, cssFontFamily, fontSources, type FontRole, type FontSource } from './font-preview';
import { readColorPairs, readColorPreviews, TEXT_ON_MIN_LC, type ColorPreview } from './color-preview';
import { schemePair } from './scheme-values';
import { checkpointItems, removeCheckpoint, renameCheckpoint } from './theme-editor-checkpoints';
import { currentCheckpoint, restoreCheckpoint, setCheckpoint } from './theme-editor-controller';

const props = defineProps<{ onClose?: () => void; hideDarkToggle?: boolean }>();
const scheme = computed(() => isDark.value ? 'dark' : 'light');

/** Where the page is made for touch (`.coar-mobile`), the panel keeps its look in sizes a finger hits. */
const panel = useTemplateRef<HTMLElement>('panel');
const touch = ref(false);
onMounted(() => {
  touch.value = Boolean(panel.value?.closest('.coar-mobile'));
});

// ── Presets and checkpoints: the two ways to get a whole theme ──
type StartTab = 'presets' | 'checkpoints';
const startTab = ref<StartTab>('presets');
const checkpoints = checkpointItems();
const shownCheckpoint = computed(() => currentCheckpoint()?.id ?? null);
const checkpointName = ref('');
const renaming = ref<string | null>(null);
const renamed = ref('');

function chooseTab(tab: StartTab) {
  startTab.value = tab;
  panelView.wholeThemesFolded = false;
}

/** A preset in small: its accent on a shape with the radius of its buttons. */
function presetSample(preset: ThemePreset) {
  const { accent, buttonRadius } = preset.values;
  const step = buttonRadius.match(/^var\(--coar-radius-([a-z]+)\)$/)?.[1];
  const scale: Record<string, number> = {
    xxs: preset.values.radiusXxs, xs: preset.values.radiusXs, s: preset.values.radiusS, m: preset.values.radiusM,
    l: preset.values.radiusL, xl: preset.values.radiusXl, full: 999,
  };
  return { background: accent, borderRadius: `${Math.min(step ? scale[step] ?? 0 : parseFloat(buttonRadius) || 0, 8)}px` };
}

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

// ── The sections, built from the list of inputs ───────────────
const query = ref('');
const onlyChanged = ref(false);
const words = computed(() => query.value.toLowerCase().split(/\s+/).filter(Boolean));
/** A search and "Changed" look through every input; browsing shows the basic ones unless Advanced is on. */
const filtering = computed(() => words.value.length > 0 || onlyChanged.value);

const SECTION_LABEL = new Map(THEME_SECTIONS.map((section) => [section.id, section.label]));
/** What an input is found by: its names, where it stands, its tokens and its keywords. */
const FOUND_BY = new Map(THEME_INPUTS.map((input) => [
  input.id,
  [input.label, input.group, SECTION_LABEL.get(input.section), input.id, ...input.tokens, ...input.keywords].join(' ').toLowerCase(),
]));

const changed = computed(() => new Set(THEME_INPUTS.filter((input) => inputChanged(input, scheme.value)).map((input) => input.id)));

const sections = computed(() => THEME_SECTIONS.map((section) => {
  const inputs = THEME_INPUTS.filter((input) => input.section === section.id);
  const wanted = (input: CoarThemeInput) => {
    if (words.value.length) return words.value.every((word) => FOUND_BY.get(input.id)!.includes(word));
    if (onlyChanged.value) return changed.value.has(input.id);
    return panelView.advanced || input.level === 'basic';
  };
  const shown = inputs.filter(wanted);
  const groups = [...new Set(shown.map((input) => input.group))]
    .map((label) => ({ label, inputs: shown.filter((input) => input.group === label) }));
  return {
    ...section, groups,
    shown: shown.length,
    changed: inputs.filter((input) => changed.value.has(input.id)).length,
    advancedHidden: filtering.value ? 0 : inputs.length - shown.length,
  };
}));
const found = computed(() => sections.value.reduce((sum, section) => sum + section.shown, 0));

/** The sections somebody opened; a search or "Changed" opens every section that has something to show. */
const open = reactive(new Set<PanelSection>(['brand']));
function toggled(id: PanelSection, event: Event) {
  if (filtering.value) return;
  if ((event.target as HTMLDetailsElement).open) open.add(id);
  else open.delete(id);
}

// A part named by code (the controller's `open`) is shown: a tab is chosen, a section opened and brought into view.
const body = useTemplateRef<HTMLElement>('body');
watch([panelRequest, body], async ([request]) => {
  if (!request?.open || !request.section || !body.value) return;
  // Shown once: a panel somebody opens later starts where it always does.
  panelRequest.value = null;
  if (request.section === 'presets' || request.section === 'checkpoints') {
    chooseTab(request.section);
    body.value.scrollTop = 0;
    return;
  }
  // Nothing may hide the section: neither a search nor "Changed".
  query.value = '';
  onlyChanged.value = false;
  open.add(request.section);
  await nextTick();
  body.value?.querySelector<HTMLDetailsElement>(`[data-te-section="${request.section}"]`)?.scrollIntoView?.({ block: 'start' });
}, { immediate: true });

// ── One row per input ─────────────────────────────────────────
type Widget = 'base' | 'font' | 'slider' | 'steps' | 'select' | 'pair' | 'text' | 'role';
function widget(input: CoarThemeInput): Widget {
  if (input.source === 'semantic') return 'role';
  if (input.type === 'color') return 'base';
  if (input.type === 'font') return 'font';
  if (input.format === 'color-pair') return pairOf(input.id) ? 'pair' : 'text';
  // A few steps are chosen at a glance; more of them need a list.
  if (input.options) return input.options.length <= 8 ? 'steps' : 'select';
  if (input.type === 'number') return 'slider';
  // A length the page shows in pixels is turned with a slider; one written another way (a step
  // of a scale, rem) keeps its text.
  return input.max !== undefined && PIXELS.test(pageValues.value[input.id] ?? '') ? 'slider' : 'text';
}

const control = (input: CoarThemeInput) => CONTROL_REFS[input.id as CoarThemeControlId] as Ref<string | number>;
const PIXELS = /^-?\d+(\.\d+)?px$/;
/**
 * What the page resolves each value of the theme to: the pixels behind a step of a scale, and
 * the value of what the loaded theme leaves to the library.
 */
const pageValues = ref<Record<string, string>>({});
/** A value of the theme as it is now: what the theme says, or what the library has where the theme says nothing. */
const themeValue = (input: CoarThemeInput) => roleValue(input.id) || (pageValues.value[input.id] ?? '');

/** The value of an input that is turned with steps, a list or a slider. */
function current(input: CoarThemeInput): string | number {
  if (input.source === 'controls') return control(input).value;
  return input.options ? themeValue(input) : parseFloat(pageValues.value[input.id]);
}
function choose(input: CoarThemeInput, value: string | number) {
  if (input.source === 'controls') control(input).value = value;
  else setRoleValue(input.id, String(value));
}
function setNumber(input: CoarThemeInput, raw: string) {
  const value = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(value)) return;
  const within = Math.min(input.max!, Math.max(input.min!, value));
  choose(input, input.source === 'controls' ? within : `${within}px`);
}
/** Eight steps share a row: "None" is written as the nought it is. */
const stepText = (option: { label: string; value: string | number }) => (option.value === '0px' ? '0' : option.label);
/** The option of a list as the text of its `<option>`, and back. */
const optionOf = (input: CoarThemeInput, text: string) => input.options!.find((option) => String(option.value) === text)!.value;

/** The value of the theme whose field somebody is in: it shows as CSS there, by its name elsewhere. */
const editing = ref<string | null>(null);
function setText(input: CoarThemeInput, raw: string) {
  if (raw.trim() === '') return resetRoleValue(input.id);
  setRoleValue(input.id, typedValue(raw, input.format));
}

const PAIR = /^light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)$/i;
const PAIRS = THEME_INPUTS.filter((input) => input.format === 'color-pair');
const VALUES = THEME_INPUTS.filter((input) => input.source === 'roleValues');
/** What the page shows for the pairs a theme writes with tokens instead of two colours. */
const shownPairs = ref<Record<string, [string, string]>>({});

/** The colour of light and of dark of a value; null where it is not two plain colours (it follows the text colour, say). */
function pairOf(token: string): [string, string] | null {
  const match = roleValue(token).match(PAIR);
  return match ? [match[1], match[2]] : shownPairs.value[token] ?? null;
}

function setPair(token: string, index: 0 | 1, colour: string) {
  const pair = pairOf(token);
  if (!pair) return;
  pair[index] = colour;
  setRoleValue(token, `light-dark(${pair[0]}, ${pair[1]})`);
}

// ── Base colours: locks, the text on each fill, the palette ───
const paletteOverrides = computed(() => paletteOverridesFor(scheme.value));

const baseColor = (key: PaletteKey, id: CoarThemeControlId, label: string, palette: string) =>
  ({ key, label, palette, model: CONTROL_REFS[id] as Ref<string> });
const BASE_BY_ID: Record<string, ReturnType<typeof baseColor>> = {
  accent: baseColor('accent', 'accent', 'Accent', 'Accent'),
  success: baseColor('success', 'success', 'Success', 'Success (green)'),
  error: baseColor('error', 'error', 'Error', 'Error (red)'),
  warning: baseColor('warning', 'warning', 'Warning', 'Warning (amber)'),
  info: baseColor('info', 'info', 'Info', 'Info (slate)'),
};
const BASE_COLORS = Object.values(BASE_BY_ID);
type BaseColor = (typeof BASE_COLORS)[number];

/** What the edited scope shows in the selected scheme: base, fill and the text on it. */
const previews = ref<Partial<Record<PaletteKey, ColorPreview>>>({});
watch([previewRevision, scheme], () => {
  previews.value = readColorPreviews(editorTarget(), scheme.value, BASE_COLORS.map((color) => color.key));
  // A colour that is mixed from the text around it has no value of its own to show; one the
  // theme leaves to the library is read as the page has it.
  shownPairs.value = readColorPairs(editorTarget(), Object.fromEntries(PAIRS
    .map((input): [string, string] => [input.id, roleValue(input.id) || `var(${input.id})`])
    .filter(([, value]) => !PAIR.test(value) && !/currentcolor/i.test(value))
    .map(([id, value]) => [id, schemePair(value)])));
  const page = getComputedStyle(editorTarget());
  pageValues.value = Object.fromEntries(VALUES.map((input) => [input.id, page.getPropertyValue(input.id).trim()]));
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

// ── Fonts ─────────────────────────────────────────────────────
/** The entry of the font lists that opens a field for any other family name; no family is written like it. */
const OTHER_FONT = ':other';
const fontField = (role: FontRole, label: string, model: Ref<string>, id: CoarThemeControlId) => {
  const options = THEME_INPUTS.find((input) => input.id === id)!.suggestions!;
  return {
    role, label, model, options,
    select: [...options.map((name) => ({ value: name, label: name })), { value: OTHER_FONT, label: 'Other font…' }],
  };
};
const FONT_BY_ID: Record<string, ReturnType<typeof fontField>> = {
  fontBody: fontField('body', 'Body', fontBody, 'fontBody'),
  fontTitle: fontField('title', 'Title', fontTitle, 'fontTitle'),
};
const FONT_FIELDS = Object.values(FONT_BY_ID);
type FontField = (typeof FONT_FIELDS)[number];

/** Roles whose field for another name is open although the font is still one of the list. */
const otherFontOpen = reactive<Record<FontRole, boolean>>({ body: false, title: false });

// A font of the list, wherever it comes from (a preset, a checkpoint, or its name typed into
// the field), is shown as that entry again.
for (const font of FONT_FIELDS) {
  watch(font.model, (name) => {
    if (font.options.includes(name)) otherFontOpen[font.role] = false;
  });
}

function fontChoice(font: FontField): string {
  return otherFontOpen[font.role] || !font.options.includes(font.model.value) ? OTHER_FONT : font.model.value;
}

function chooseFont(font: FontField, value: string) {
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

const RESET_ICON = 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8';
</script>

<template>
  <aside ref="panel" class="te-panel" :class="{ 'te-panel--touch': touch }" :style="editorLook(isDark)">

    <header class="te-header">
      <svg class="te-header-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/>
        <circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/>
        <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>
      </svg>
      <span class="te-header-title">Theme Editor</span>
      <!-- Light or dark is what the page shows and what the colours below are edited for. -->
      <div v-if="!props.hideDarkToggle" class="te-steps" role="group" aria-label="Scheme" data-te-scheme>
        <button type="button" class="te-step" :aria-pressed="!isDark" @click="isDark = false">Light</button>
        <button type="button" class="te-step" :aria-pressed="isDark" @click="isDark = true">Dark</button>
      </div>
      <button class="te-icon-btn" type="button" title="Close" aria-label="Close" @click="props.onClose?.()">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
      </button>
    </header>

    <div ref="body" class="te-body">

      <!-- A whole theme at once: a preset of the library, or a checkpoint set here -->
      <div class="te-presets-section">
        <div class="te-tabs-row">
          <div class="te-tabs" role="tablist" aria-label="Whole themes">
            <button
              v-for="tab in (['presets', 'checkpoints'] as const)"
              :id="`te-tab-${tab}`" :key="tab"
              class="te-tab" :class="{ 'te-tab--active': startTab === tab }"
              role="tab" type="button" :aria-selected="startTab === tab" :aria-controls="startTab === tab ? `te-tabpanel-${tab}` : undefined"
              :tabindex="startTab === tab ? 0 : -1"
              @click="chooseTab(tab)"
              @keydown.left.right.prevent="chooseTab(tab === 'presets' ? 'checkpoints' : 'presets'); ($event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`#te-tab-${startTab}`)?.focus()"
            >
              {{ tab === 'presets' ? 'Presets' : 'Checkpoints' }}
              <span v-if="tab === 'checkpoints' && checkpoints.length" class="te-tab-count">{{ checkpoints.length }}</span>
            </button>
          </div>
          <button
            class="te-icon-btn" type="button" :aria-expanded="!panelView.wholeThemesFolded"
            :title="panelView.wholeThemesFolded ? 'Show' : 'Hide'" :aria-label="panelView.wholeThemesFolded ? 'Show presets and checkpoints' : 'Hide presets and checkpoints'"
            @click="panelView.wholeThemesFolded = !panelView.wholeThemesFolded"
          >
            <svg class="te-fold-arrow" :class="{ 'te-fold-arrow--folded': panelView.wholeThemesFolded }" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>
          </button>
        </div>

        <template v-if="!panelView.wholeThemesFolded">
        <div v-if="startTab === 'presets'" id="te-tabpanel-presets" class="te-preset-grid" role="tabpanel" aria-labelledby="te-tab-presets">
          <button
            v-for="preset in PRESETS"
            :key="preset.id"
            class="te-preset-card" :class="{ 'te-preset-card--default': preset.id === 'enterprise' }"
            type="button" :title="preset.description"
            @click="applyPreset(preset, { previewFonts: true })"
          >
            <span class="te-preset-sample" :style="presetSample(preset)" aria-hidden="true"></span>
            <span class="te-preset-name">{{ preset.label }}</span>
            <span v-if="preset.id === 'enterprise'" class="te-preset-note" aria-hidden="true">Library default</span>
            <span class="te-visually-hidden">{{ preset.description }}</span>
          </button>
        </div>

        <div v-else id="te-tabpanel-checkpoints" class="te-checkpoints" role="tabpanel" aria-labelledby="te-tab-checkpoints">
          <form class="te-checkpoint-new" @submit.prevent="addCheckpoint">
            <input
              v-model="checkpointName" class="te-checkpoint-input" type="text" maxlength="80"
              placeholder="Name (optional)" aria-label="Name of the new checkpoint"
            />
            <button class="te-button" type="submit">Set checkpoint</button>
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
        </template>
      </div>

      <!-- Finding a control: by what it is called, by the component it changes, by its token -->
      <div class="te-find">
        <input
          v-model="query" class="te-find-input" type="search" placeholder="Search controls, components, tokens"
          aria-label="Search controls" spellcheck="false" autocomplete="off"
        />
        <button class="te-chip" type="button" :aria-pressed="onlyChanged" title="Only what differs from the preset" @click="onlyChanged = !onlyChanged">
          Changed <span class="te-chip-count">{{ changed.size }}</span>
        </button>
        <button class="te-chip" type="button" :aria-pressed="panelView.advanced" title="Also single steps, single components and colour roles" @click="panelView.advanced = !panelView.advanced">
          Advanced
        </button>
      </div>
      <p v-if="filtering" class="te-found" role="status">
        <template v-if="words.length">{{ found }} of {{ THEME_INPUTS.length }} controls match “{{ query.trim() }}”</template>
        <template v-else>{{ found }} of {{ THEME_INPUTS.length }} controls differ from the preset</template>
      </p>

      <template v-for="section in sections" :key="section.id">
        <details
          v-if="section.shown > 0 || section.advancedHidden > 0"
          class="te-accordion" :data-te-section="section.id"
          :open="filtering ? section.shown > 0 : open.has(section.id)" @toggle="toggled(section.id, $event)"
        >
          <summary class="te-acc-summary">
            <svg class="te-acc-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
            <span class="te-acc-title">{{ section.label }}</span>
            <span class="te-acc-hint">{{ section.hint }}</span>
            <span v-if="section.changed" class="te-acc-changed">{{ section.changed }} changed</span>
          </summary>
          <div class="te-accordion-body">
            <p v-if="section.id === 'brand'" class="te-hint te-section">
              <template v-if="scheme === 'dark'">You edit the dark colors. A locked one follows the light color; unlock it to choose another.</template>
              <template v-else>You edit the light colors. Dark follows them until you unlock a dark color.</template>
              <template v-if="props.hideDarkToggle"> Switch light and dark in the app.</template>
            </p>

            <div v-for="group in section.groups" :key="group.label" class="te-section">
              <div v-if="group.label" class="te-section-label">{{ group.label }}</div>

              <template v-for="input in group.inputs" :key="input.id">
                <!-- A base colour: the colour of the scheme, the text on it, its palette -->
                <template v-if="widget(input) === 'base'">
                  <div v-for="color in [BASE_BY_ID[input.id]]" :key="color.key" class="te-base" :data-te-base="color.key" :data-te-input="input.id">
                    <div class="te-color-row" :class="{ 'te-row--changed': changed.has(input.id) }">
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
                      <button class="te-palette-btn" :class="{ 'te-palette-btn--active': activePalette === color.key }" type="button" :title="`Edit the ${scheme} 50–900 palette`" :aria-label="`Edit the ${scheme} palette of ${color.label}`" @click="activePalette = activePalette === color.key ? null : color.key">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>
                      </button>
                      <button
                        class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': changed.has(input.id) }" type="button"
                        :disabled="!changed.has(input.id)" title="Reset to the preset: the colour, its dark colour, the text on it and its palette" :aria-label="`Reset ${color.label}`"
                        @click="resetInput(input, scheme)"
                      ><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path :d="RESET_ICON"/><path d="M3 3v5h5"/></svg></button>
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
                </template>

                <!-- A font: one of the list, or any other family by name; a font the page lacks is previewed (font-preview.ts) -->
                <template v-else-if="widget(input) === 'font'">
                  <div v-for="font in [FONT_BY_ID[input.id]]" :key="font.role" class="te-font-field" :data-te-font="font.role" :data-te-input="input.id">
                    <div class="te-font-row">
                      <span class="te-font-label">{{ font.label }}</span>
                      <select
                        class="te-select te-select--wide" :value="fontChoice(font)" :aria-label="`${font.label} font`"
                        @change="chooseFont(font, ($event.target as HTMLSelectElement).value)"
                      >
                        <option v-for="option in font.select" :key="option.value" :value="option.value">{{ option.label }}</option>
                      </select>
                      <button
                        class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': changed.has(input.id) }" type="button"
                        :disabled="!changed.has(input.id)" title="Reset to the preset" :aria-label="`Reset ${font.label} font`"
                        @click="resetInput(input, scheme)"
                      ><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path :d="RESET_ICON"/><path d="M3 3v5h5"/></svg></button>
                    </div>
                    <input
                      v-if="fontChoice(font) === OTHER_FONT"
                      class="te-font-input" :value="font.options.includes(font.model.value) ? '' : font.model.value"
                      :aria-label="`${font.label} font, by name`" placeholder="e.g. Fraunces"
                      spellcheck="false" autocomplete="off" @change="setFont(font.model, $event)"
                    />
                    <p v-if="FONT_SOURCE_NOTES[fontSources[font.role]]" class="te-font-note" :data-te-font-source="fontSources[font.role]">
                      {{ FONT_SOURCE_NOTES[fontSources[font.role]] }}
                    </p>
                  </div>
                </template>

                <div
                  v-else class="te-row" :class="[`te-row--${widget(input)}`, { 'te-row--changed': changed.has(input.id), 'te-sem-row': input.source === 'semantic' }]"
                  :data-te-input="input.id" :data-te-role="input.source === 'roleValues' ? input.id : undefined" :title="input.tokens.join(', ')"
                >
                  <span class="te-row-name">
                    <span v-if="input.source === 'semantic'" class="te-sem-swatch" :style="{ background: `var(${input.id})` }"></span>
                    {{ input.label }}
                  </span>

                  <div class="te-row-control">
                    <template v-if="widget(input) === 'slider'">
                      <input
                        v-if="input.nullable" v-model="fieldPaddingXEnabled" type="checkbox" class="te-check"
                        :aria-label="`Set ${input.label}`" title="Off: every field keeps its own padding"
                      />
                      <input
                        type="range" class="te-slider" :min="input.min" :max="input.max" :step="input.step"
                        :value="current(input)" :disabled="input.nullable && !fieldPaddingXEnabled" :aria-label="input.label"
                        @input="setNumber(input, ($event.target as HTMLInputElement).value)"
                      />
                      <span v-if="input.nullable && !fieldPaddingXEnabled" class="te-auto">Auto</span>
                      <template v-else>
                        <input
                          type="number" class="te-num" :min="input.min" :max="input.max" :step="input.step"
                          :value="current(input)" :aria-label="`${input.label}, value`"
                          @change="setNumber(input, ($event.target as HTMLInputElement).value)"
                        />
                        <span class="te-unit">{{ input.unit === 'x' ? '×' : input.unit }}</span>
                      </template>
                    </template>

                    <div v-else-if="widget(input) === 'steps'" class="te-steps" role="group" :aria-label="input.label">
                      <button
                        v-for="option in input.options" :key="String(option.value)" type="button" class="te-step"
                        :aria-pressed="current(input) === option.value" :aria-label="option.label" :title="option.label"
                        @click="choose(input, option.value)"
                      >{{ stepText(option) }}</button>
                    </div>

                    <select
                      v-else-if="widget(input) === 'select'" class="te-select" :value="String(current(input))" :aria-label="input.label"
                      @change="choose(input, optionOf(input, ($event.target as HTMLSelectElement).value))"
                    >
                      <option v-for="option in input.options" :key="String(option.value)" :value="String(option.value)">{{ option.label }}</option>
                    </select>

                    <template v-else-if="widget(input) === 'pair'">
                      <input
                        type="color" class="te-color-swatch te-color-swatch--pair" :value="pairOf(input.id)![0]" :aria-label="`${input.label}, light`" title="Light"
                        @input="setPair(input.id, 0, ($event.target as HTMLInputElement).value)"
                      />
                      <input
                        type="color" class="te-color-swatch te-color-swatch--pair" :value="pairOf(input.id)![1]" :aria-label="`${input.label}, dark`" title="Dark"
                        @input="setPair(input.id, 1, ($event.target as HTMLInputElement).value)"
                      />
                    </template>

                    <input
                      v-else-if="widget(input) === 'text'"
                      class="te-role-input" :value="editing === input.id ? themeValue(input) : readableValue(themeValue(input))"
                      :aria-label="input.label" placeholder="from the preset" spellcheck="false" autocomplete="off"
                      @focus="editing = input.id" @blur="editing = null"
                      @change="setText(input, ($event.target as HTMLInputElement).value)"
                    />

                    <template v-else>
                      <select
                        class="te-select" :value="semanticValue(input, scheme).palette" :aria-label="`${input.label}, palette`"
                        @change="setSemantic(semanticEntry(input), 'palette', ($event.target as HTMLSelectElement).value, scheme)"
                      >
                        <option v-for="palette in input.palettes" :key="palette" :value="palette">{{ SEMANTIC_PALETTE_LABELS[palette] }}</option>
                      </select>
                      <select
                        class="te-select" :value="semanticValue(input, scheme).step" :aria-label="`${input.label}, step`"
                        @change="setSemantic(semanticEntry(input), 'step', Number(($event.target as HTMLSelectElement).value), scheme)"
                      >
                        <option v-for="step in input.steps" :key="step" :value="step">{{ step }}</option>
                      </select>
                    </template>
                  </div>

                  <button
                    class="te-icon-btn te-icon-btn--reset" :class="{ 'te-icon-btn--changed': changed.has(input.id) }" type="button"
                    :disabled="!changed.has(input.id)" title="Reset to the preset" :aria-label="`Reset ${input.label}`"
                    @click="resetInput(input, scheme)"
                  ><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path :d="RESET_ICON"/><path d="M3 3v5h5"/></svg></button>
                </div>
              </template>

              <template v-if="group.inputs.some((input) => input.type === 'font')">
                <p class="te-font-preview" :style="{ fontFamily: cssFontFamily(fontBody) + ', sans-serif' }">
                  The quick brown fox jumps over the lazy dog.
                </p>
                <p class="te-font-preview te-font-preview--title" :style="{ fontFamily: cssFontFamily(fontTitle) + ', sans-serif' }">
                  Heading Preview
                </p>
              </template>
              <p v-if="group.inputs.some((input) => input.id === 'motionScale')" class="te-hint">
                {{ motionLabel(motionScale) }}: scales all <code>--coar-duration-*</code> tokens (0 = instant, 3 = very slow).
              </p>
            </div>

            <button v-if="section.advancedHidden" class="te-more" type="button" @click="panelView.advanced = true">
              + {{ section.advancedHidden }} advanced
            </button>
          </div>
        </details>
      </template>
      <p v-if="filtering && found === 0" class="te-empty">
        <template v-if="words.length">No control is found by “{{ query.trim() }}”.</template>
        <template v-else>Nothing differs from the preset.</template>
      </p>

    </div>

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
      <button class="te-button te-button--primary" type="button" :disabled="!hasChanges" @click="downloadCSS">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
        Download CSS
      </button>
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
/* ── The look of the editor ───────────────────────────────────
   The custom properties (--te-*) come from theme-editor-look.ts, as the style of the panel.
   The outer positioning (.te-overlay-panel) lives in CoarThemeEditor.vue's global style. */
.te-panel {
  display: flex; flex-direction: column; height: 100%; box-sizing: border-box;
  background: var(--te-bg); color: var(--te-text);
  font: 400 12.5px/1.4 var(--te-font); letter-spacing: normal; text-align: left;
}
.te-panel :is(button, input, select) { font: inherit; letter-spacing: inherit; margin: 0; box-sizing: border-box; }
.te-panel :is(button, input, select, summary):focus-visible { outline: 2px solid var(--te-accent); outline-offset: 1px; }
.te-panel code { font-family: var(--te-mono); font-size: 11px; }
.te-visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* ── Header ──────────────────────────────────────────── */
.te-header {
  display: flex; align-items: center; gap: 8px; flex-shrink: 0;
  height: 44px; padding: 0 8px 0 12px; border-bottom: 1px solid var(--te-line);
}
.te-header-icon { color: var(--te-accent); flex-shrink: 0; }
.te-header-title { flex: 1; font-weight: 600; font-size: 13px; }

/* ── Small buttons ───────────────────────────────────── */
.te-icon-btn {
  display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  width: 26px; height: 26px; padding: 0; border: none; border-radius: 5px;
  background: transparent; color: var(--te-muted); cursor: pointer;
}
.te-icon-btn:hover { background: var(--te-sunk); color: var(--te-text); }
.te-icon-btn--reset { width: 20px; height: 20px; visibility: hidden; }
.te-icon-btn--reset:disabled { cursor: default; }
.te-icon-btn--changed { visibility: visible; color: var(--te-changed); }
.te-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex-shrink: 0;
  height: 26px; padding: 0 10px; border: 1px solid var(--te-line-strong); border-radius: 5px;
  background: var(--te-bg); color: var(--te-text); font-weight: 500; cursor: pointer; white-space: nowrap;
}
.te-button:hover { background: var(--te-sunk); }
.te-button--primary { width: 100%; height: 30px; border-color: var(--te-accent); background: var(--te-accent); color: var(--te-on-accent); font-weight: 600; }
.te-button--primary:hover { background: var(--te-accent); filter: brightness(1.08); }
.te-button:disabled { opacity: .5; cursor: default; }

/* ── Steps: a few values chosen at a glance ──────────── */
.te-steps { display: inline-flex; min-width: 0; border: 1px solid var(--te-line-strong); border-radius: 5px; overflow: hidden; }
.te-step {
  flex: 1 1 0; min-width: 0; height: 22px; padding: 0 5px; border: none; border-left: 1px solid var(--te-line);
  background: var(--te-bg); color: var(--te-text-2); font-size: 10.5px; cursor: pointer; white-space: nowrap;
}
.te-step:first-child { border-left: none; }
.te-step:hover { background: var(--te-sunk); }
.te-step[aria-pressed="true"] { background: var(--te-accent); color: var(--te-on-accent); font-weight: 600; }
.te-step:focus-visible { outline-offset: -2px; }
.te-row .te-steps { width: 100%; }
/* In a row the steps share its width by what each says: "Comfortable" needs more than "0". */
.te-row .te-step { flex: 1 1 auto; padding: 0 3px; }

/* ── Body ────────────────────────────────────────────── */
/* position: relative makes te-body the containing block for any absolutely positioned
   descendant, so its own overflow clip applies to it. */
.te-body { flex: 1; overflow-y: auto; position: relative; }

/* ── Whole themes: presets and checkpoints ───────────── */
.te-presets-section { padding: 8px 12px 10px; border-bottom: 1px solid var(--te-line); }
.te-tabs-row { display: flex; align-items: center; gap: 4px; }
.te-tabs { flex: 1; display: flex; gap: 2px; padding: 2px; border-radius: 6px; background: var(--te-sunk); }
.te-tab {
  flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 24px; padding: 0 8px; border: none; border-radius: 4px; background: transparent;
  color: var(--te-muted); font-weight: 600; cursor: pointer;
}
.te-tab:hover { color: var(--te-text); }
.te-tab--active { background: var(--te-bg); color: var(--te-text); box-shadow: 0 1px 2px rgb(0 0 0 / .14); }
.te-tab-count { font-weight: 500; color: var(--te-muted); }
.te-fold-arrow { transition: transform .15s; }
.te-fold-arrow--folded { transform: rotate(180deg); }

.te-preset-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
.te-preset-card {
  position: relative; display: flex; align-items: center; gap: 8px; min-width: 0; height: 32px; padding: 0 8px;
  border: 1px solid var(--te-line); border-radius: 6px; background: var(--te-bg); color: var(--te-text);
  text-align: left; cursor: pointer;
}
.te-preset-card:hover { border-color: var(--te-accent); background: var(--te-accent-soft); }
.te-preset-card--default { grid-column: 1 / -1; }
.te-preset-sample { width: 22px; height: 14px; flex-shrink: 0; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .12); }
.te-preset-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.te-preset-note { margin-left: auto; flex-shrink: 0; font-size: 11px; color: var(--te-muted); }
.te-preset-desc { font-size: 11px; color: var(--te-muted); }

.te-checkpoints { margin-top: 8px; }
.te-checkpoint-new { display: flex; gap: 6px; margin-bottom: 8px; }
.te-checkpoint-input {
  flex: 1; min-width: 0; height: 26px; padding: 0 8px; border: 1px solid var(--te-line-strong); border-radius: 5px;
  background: var(--te-bg); color: var(--te-text);
}
.te-checkpoint-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.te-checkpoint {
  display: flex; align-items: center; gap: 2px; padding-right: 4px;
  border: 1px solid var(--te-line); border-radius: 6px; background: var(--te-bg);
}
.te-checkpoint:hover { border-color: var(--te-accent); }
.te-checkpoint--shown { border-color: var(--te-accent); background: var(--te-accent-soft); }
.te-checkpoint-main {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; align-items: stretch; text-align: left;
  padding: 5px 8px; border: none; border-radius: 6px; background: transparent; color: inherit; cursor: pointer;
}
.te-checkpoint-problem { font-size: 11px; color: var(--te-error); }
.te-checkpoint-by { margin-right: 4px; padding: 0 5px; border-radius: 3px; font-weight: 600; background: var(--te-sunk-2); color: var(--te-text-2); }

/* ── Finding a control ───────────────────────────────── */
.te-find {
  position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 6px;
  padding: 8px 12px; border-bottom: 1px solid var(--te-line); background: var(--te-sunk);
}
.te-find-input {
  flex: 1; min-width: 0; height: 26px; padding: 0 8px; border: 1px solid var(--te-line-strong); border-radius: 5px;
  background: var(--te-bg); color: var(--te-text);
}
.te-chip {
  display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; height: 24px; padding: 0 8px;
  border: 1px solid var(--te-line-strong); border-radius: 12px; background: var(--te-bg); color: var(--te-text-2);
  cursor: pointer; white-space: nowrap;
}
.te-chip[aria-pressed="true"] { border-color: var(--te-accent); background: var(--te-accent-soft); color: var(--te-accent); font-weight: 600; }
.te-chip-count { font-variant-numeric: tabular-nums; }
.te-found, .te-empty { margin: 0; padding: 5px 12px; font-size: 11.5px; color: var(--te-muted); border-bottom: 1px solid var(--te-line); }
.te-empty { padding: 16px 12px; border-bottom: none; }

/* ── Sections ────────────────────────────────────────── */
.te-accordion { border-bottom: 1px solid var(--te-line); }
.te-acc-summary {
  display: flex; align-items: center; gap: 8px; padding: 9px 12px;
  cursor: pointer; list-style: none; user-select: none;
}
.te-acc-summary::-webkit-details-marker { display: none; }
.te-acc-summary:hover { background: var(--te-sunk); }
.te-acc-title { font-weight: 600; white-space: nowrap; }
.te-acc-hint { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--te-muted); }
.te-acc-changed { flex-shrink: 0; font-size: 11px; color: var(--te-changed); }
.te-acc-arrow { flex-shrink: 0; color: var(--te-muted); transition: transform .15s; }
.te-accordion[open] .te-acc-arrow { transform: rotate(90deg); }
.te-section { padding: 2px 12px 10px; }
.te-section-label {
  display: flex; align-items: center; gap: 6px; margin: 4px 0;
  font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; color: var(--te-muted);
}
.te-more { display: block; padding: 0 12px 10px; border: none; background: transparent; color: var(--te-accent); cursor: pointer; }
.te-more:hover { text-decoration: underline; }
.te-hint { margin: 0; font-size: 11px; line-height: 1.45; color: var(--te-muted); }

/* ── One row per input: name, control, back to the preset ── */
.te-row { display: grid; grid-template-columns: 128px minmax(0, 1fr) 20px; align-items: center; gap: 6px; min-height: 28px; }
/* The names beside steps are short, and eight steps need the room. */
.te-row--steps { grid-template-columns: 100px minmax(0, 1fr) 20px; }
.te-row-name { display: flex; align-items: center; gap: 6px; min-width: 0; color: var(--te-text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.te-row--changed .te-row-name, .te-row--changed .te-color-name { color: var(--te-text); font-weight: 600; }
.te-row-control { display: flex; align-items: center; justify-content: flex-end; gap: 6px; min-width: 0; }
.te-slider { flex: 1; min-width: 40px; height: 16px; accent-color: var(--te-accent); cursor: pointer; }
.te-slider:disabled { opacity: .4; cursor: default; }
.te-check { flex-shrink: 0; accent-color: var(--te-accent); }
.te-num, .te-role-input, .te-select {
  height: 22px; border: 1px solid var(--te-line-strong); border-radius: 4px; background: var(--te-bg); color: var(--te-text);
}
.te-num { width: 48px; flex-shrink: 0; padding: 0 2px 0 5px; text-align: right; font-variant-numeric: tabular-nums; }
.te-unit { width: 12px; flex-shrink: 0; color: var(--te-muted); font-size: 11px; }
.te-auto { width: 66px; flex-shrink: 0; text-align: right; color: var(--te-muted); font-style: italic; }
.te-role-input { width: 100%; padding: 0 6px; }
.te-role-input::placeholder { color: var(--te-muted); font-style: italic; }
.te-select { min-width: 0; padding: 0 2px; }
.te-select--wide { flex: 1; height: 26px; }
.te-sem-row .te-select:first-child { flex: 1; }

/* ── Colours ─────────────────────────────────────────── */
.te-color-row { display: flex; align-items: center; gap: 8px; min-height: 28px; }
.te-color-swatch {
  width: 24px; height: 24px; flex-shrink: 0; padding: 0; overflow: hidden;
  border: 1px solid var(--te-line-strong); border-radius: 5px; background: none; cursor: pointer;
}
.te-color-swatch::-webkit-color-swatch-wrapper { padding: 0; }
.te-color-swatch::-webkit-color-swatch { border: none; }
.te-color-swatch:disabled { cursor: default; } /* the lock beside it says it is locked */
.te-color-swatch--s { width: 18px; height: 18px; border-radius: 4px; }
.te-color-swatch--pair { width: 28px; height: 22px; }
.te-color-swatch--pair:first-child { border-radius: 4px 0 0 4px; margin-right: -7px; }
.te-color-swatch--pair:last-child { border-radius: 0 4px 4px 0; }
.te-color-name { flex: 1; color: var(--te-text); }
.te-color-hex { font-family: var(--te-mono); font-size: 10.5px; color: var(--te-muted); }
.te-sem-swatch { width: 14px; height: 14px; flex-shrink: 0; border-radius: 3px; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .12); }

/* Base colours: locks and the text on each fill */
.te-base + .te-base { margin-top: 6px; }
.te-lock-btn, .te-palette-btn {
  display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  width: 22px; height: 22px; padding: 0; border: none; border-radius: 4px; background: transparent;
  color: var(--te-muted); cursor: pointer;
}
.te-lock-btn:hover, .te-palette-btn:hover { background: var(--te-sunk); color: var(--te-text); }
.te-lock-btn--open, .te-palette-btn--active { color: var(--te-accent); }
.te-palette-btn { border: 1px solid var(--te-line-strong); }
.te-palette-btn--active { border-color: var(--te-accent); background: var(--te-accent-soft); }
.te-ink-row { display: flex; align-items: center; gap: 7px; min-height: 22px; padding-left: 32px; }
.te-ink-sample {
  display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  width: 24px; height: 18px; border-radius: 4px; font-size: 10.5px; font-weight: 600; line-height: 1;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / .1);
}
.te-ink-name { flex: 1; font-size: 11.5px; color: var(--te-text-2); }
.te-ink-lc { font-family: var(--te-mono); font-size: 10.5px; color: var(--te-muted); }
.te-ink-lc--low { color: var(--te-warn); font-weight: 600; }
.te-ink-warning { margin: 2px 0 0 32px; font-size: 11px; line-height: 1.4; color: var(--te-warn); }

/* ── Fonts ───────────────────────────────────────────── */
.te-font-field { margin-bottom: 6px; }
.te-font-row { display: flex; align-items: center; gap: 6px; }
.te-font-label { width: 128px; flex-shrink: 0; color: var(--te-text-2); }
.te-font-field .te-font-input {
  display: block; width: calc(100% - 160px); height: 26px; margin: 4px 0 0 134px; padding: 0 8px;
  border: 1px solid var(--te-line-strong); border-radius: 4px; background: var(--te-bg); color: var(--te-text);
}
.te-font-input::placeholder { color: var(--te-muted); }
.te-font-note { margin: 4px 0 0 134px; font-size: 11px; line-height: 1.4; color: var(--te-text-2); }
.te-font-preview { margin: 8px 0 0; font-size: 12px; line-height: 1.5; color: var(--te-text-2); }
.te-font-preview--title { margin-top: 2px; font-size: 15px; font-weight: 700; color: var(--te-text); }

/* ── Footer ──────────────────────────────────────────── */
.te-footer { flex-shrink: 0; padding: 10px 12px; border-top: 1px solid var(--te-line); background: var(--te-sunk); }
.te-theme-name-row {
  display: flex; align-items: center; margin-bottom: 8px; overflow: hidden;
  border: 1px solid var(--te-line-strong); border-radius: 5px; background: var(--te-bg);
  font-family: var(--te-mono); font-size: 11px;
}
.te-theme-name-prefix { padding: 5px 6px; border-right: 1px solid var(--te-line); background: var(--te-sunk-2); color: var(--te-muted); white-space: nowrap; user-select: none; }
.te-theme-name-input { flex: 1; min-width: 0; padding: 5px 6px; border: none; outline: none; background: transparent; color: var(--te-text); }
.te-theme-name-input::placeholder { color: var(--te-muted); }
.te-footer-hint { margin: 8px 0 0; font-size: 11px; line-height: 1.4; color: var(--te-muted); }

/* ── For touch ───────────────────────────────────────
   The same look in sizes a finger hits; text fields at 16px, below which a phone zooms in. */
.te-panel--touch { font-size: 14px; }
.te-panel--touch .te-header { height: 52px; }
.te-panel--touch .te-header-title { font-size: 15px; }
.te-panel--touch .te-icon-btn { width: 40px; height: 40px; }
.te-panel--touch .te-icon-btn--reset { width: 32px; height: 32px; }
.te-panel--touch :is(.te-tab, .te-step, .te-chip, .te-button) { height: 36px; }
.te-panel--touch .te-step { font-size: 11.5px; }
.te-panel--touch .te-chip { border-radius: 18px; padding: 0 12px; }
.te-panel--touch .te-button--primary { height: 44px; }
.te-panel--touch .te-preset-card { height: 44px; }
.te-panel--touch :is(.te-row, .te-color-row, .te-font-row) { min-height: 44px; }
.te-panel--touch .te-row { grid-template-columns: 112px minmax(0, 1fr) 32px; }
.te-panel--touch .te-row--steps { grid-template-columns: 84px minmax(0, 1fr) 32px; }
.te-panel--touch :is(.te-num, .te-role-input, .te-select, .te-find-input, .te-checkpoint-input, .te-font-input) { height: 36px; font-size: 16px; }
.te-panel--touch .te-num { width: 64px; }
.te-panel--touch .te-theme-name-row { font-size: 14px; }
.te-panel--touch .te-acc-summary { padding-block: 13px; }
.te-panel--touch .te-checkpoint-main { padding-block: 9px; }
.te-panel--touch .te-slider { height: 28px; }
.te-panel--touch .te-check { width: 20px; height: 20px; }
.te-panel--touch .te-color-swatch { width: 32px; height: 32px; }
.te-panel--touch .te-color-swatch--pair { width: 36px; }
.te-panel--touch :is(.te-lock-btn, .te-palette-btn) { width: 36px; height: 36px; }
.te-panel--touch .te-ink-row { min-height: 36px; padding-left: 40px; }
.te-panel--touch .te-ink-warning { margin-left: 40px; }
.te-panel--touch .te-font-label { width: 112px; }
.te-panel--touch .te-font-input { width: calc(100% - 156px); margin-left: 118px; }
.te-panel--touch .te-font-note { margin-left: 118px; }
.te-panel--touch :is(.te-hint, .te-found, .te-footer-hint, .te-section-label) { font-size: 12px; }
</style>
