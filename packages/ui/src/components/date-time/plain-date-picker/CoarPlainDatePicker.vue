<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
  markRaw,
} from 'vue';

import { Temporal } from '@js-temporal/polyfill';
import { Maskito } from '@maskito/core';

import { useI18n } from '@cocoar/vue-localization';

import CoarIcon from '../../icon/CoarIcon.vue';
import CoarInputFrame from '../../input-frame/CoarInputFrame.vue';
import type { CoarInputAppearance, CoarInputWidth } from '../../input-frame/types';
import CoarInputFrameButton from '../../input-frame/CoarInputFrameButton.vue';
import { getOverlayService } from '../../overlay/useOverlay';
import { datepickerPreset } from '../../overlay/overlay-presets';
import type { OverlayRef } from '../../overlay/overlay-types';
import { usePlainDatePicker } from '../_shared/use-plain-date-picker';
import { coarCreateDateMask } from '../_shared/maskito-config';
import type { DateFormatConfig, CoarDateMarker } from '../_shared/types';
import CoarPlainDatePickerPanel from './CoarPlainDatePickerPanel.vue';
import { FORM_FIELD_INJECTION_KEY } from '../../form-field/constants';

export type CoarPlainDatePickerSize = 'xs' | 's' | 'm' | 'l';

const props = withDefaults(
  defineProps<{
    /** Placeholder (defaults to format pattern) */
    placeholder?: string;
    /** Size variant */
    size?: CoarPlainDatePickerSize;
    /** `inline`: no border or surface until hovered or edited (Preview) */
    appearance?: CoarInputAppearance;
    /** `content`: as wide as the shown value or placeholder (Preview) */
    width?: CoarInputWidth;
    /** Disabled state */
    disabled?: boolean;
    /** Readonly state */
    readonly?: boolean;
    /** Required state */
    required?: boolean;
    /**
     * Error state (boolean for standalone use; auto-injected from CoarFormField).
     * The error/hint/warning message + status icon live on the wrapping
     * CoarFormField — this only flips the red border + aria-invalid.
     */
    error?: boolean;
    /** Explicit input id (else taken from CoarFormField, else auto). */
    id?: string;
    /** Whether the clear button is shown */
    clearable?: boolean;
    /** Whether to close the panel after date selection */
    closeOnSelect?: boolean;
    /** Show week numbers in calendar */
    showWeekNumbers?: boolean;
    /** Highlight weekend days */
    highlightWeekends?: boolean;
    /** Date markers */
    markers?: CoarDateMarker[];
    /** Locale override */
    locale?: string;
    /** Date format configuration override */
    dateFormat?: DateFormatConfig;
    /** Minimum selectable date */
    min?: Temporal.PlainDate | null;
    /** Maximum selectable date */
    max?: Temporal.PlainDate | null;
    /** Show today-month FAB */
    showTodayMonthButton?: boolean;
  }>(),
  {
    placeholder: '',
    size: 'm',
    appearance: 'outline',
    width: 'fill',
    disabled: false,
    readonly: false,
    required: false,
    error: false,
    id: '',
    clearable: false,
    closeOnSelect: false,
    showWeekNumbers: false,
    highlightWeekends: false,
    markers: () => [],
    locale: undefined,
    dateFormat: undefined,
    min: null,
    max: null,
    showTodayMonthButton: true,
  },
);

const modelValue = defineModel<Temporal.PlainDate | null>({ default: null });

const emit = defineEmits<{
  opened: [];
  closed: [];
  /** `true` when the field is left with text that is no value: it stays as an error and the model keeps its value; `false` once that ends. */
  'entry-refused': [refused: boolean];
}>();

// i18n
const { t } = useI18n();

// Value logic: state, formatting/parsing, navigation (shared with other presentations)
const picker = usePlainDatePicker(modelValue, props);
const { pickerBase, activeMonth, displayValue, inputPlaceholder } = picker;

// Form-field integration: label + status icon + message live on the wrapping
// CoarFormField. We only consume its id / error / describedby contract.
const formField = inject(FORM_FIELD_INJECTION_KEY, undefined);

// IDs
const uid = `coar-plain-date-picker-${crypto.randomUUID?.() ?? Date.now().toString(16)}`;
const inputId = computed(() => props.id || formField?.inputId.value || `${uid}-input`);
const panelId = `${uid}-panel`;

// Refs — the trigger IS the CoarInputFrame root; reach its DOM node via $el for
// overlay anchoring.
const triggerRef = ref<{ $el?: HTMLElement } | null>(null);
// A function ref, not `ref="triggerRef"`: vue-tsc writes the instance type of a string
// ref into the component's public type, and with it types an app cannot resolve (#65).
const setTriggerRef = (instance: unknown) => {
  triggerRef.value = instance as { $el?: HTMLElement } | null;
};
const triggerEl = (): HTMLElement | undefined => triggerRef.value?.$el ?? undefined;
const dateInputRef = ref<HTMLInputElement | null>(null);

// Overlay
let overlayRef: OverlayRef | null = null;

// Maskito
let maskitoInstance: Maskito | undefined;

function initMaskito() {
  maskitoInstance?.destroy();
  if (!dateInputRef.value) return;
  const mask = coarCreateDateMask(pickerBase.effectiveDateFormat.value.pattern, picker.refuseInput);
  maskitoInstance = new Maskito(dateInputRef.value, mask);
}

// Init maskito when input is available and format changes
watch(
  [dateInputRef, () => pickerBase.effectiveDateFormat.value],
  () => {
    nextTick(() => initMaskito());
  },
);

onBeforeUnmount(() => {
  maskitoInstance?.destroy();
  if (overlayRef && !overlayRef.isClosed) {
    overlayRef.close();
    overlayRef = null;
  }
});

// Computed
const hasError = computed(() => props.error || picker.refused.value || (formField?.hasError.value ?? false));
watch(picker.refused, (refused) => emit('entry-refused', refused));
const describedBy = computed(() => formField?.messageId.value || undefined);
const isDisabled = computed(() => props.disabled);
const showClearButton = computed(
  () => props.clearable && modelValue.value !== null && !isDisabled.value && !props.readonly,
);
// Render (and reserve the leading slot for) the clear button only when clearable —
// hidden-not-removed while empty so the field doesn't resize. Not clearable → no
// button and no reserved left gap.
const clearSlotActive = computed(
  () => props.clearable && !isDisabled.value && !props.readonly,
);

// Open/close
function openPanel() {
  if (isDisabled.value || props.readonly) return;
  if (pickerBase.isOpen.value) return;

  // Reset activeMonth to current value or today
  if (modelValue.value) {
    activeMonth.value = modelValue.value.toPlainYearMonth();
  }

  const trigger = triggerEl();
  if (!trigger) return;

  const panelInputs = reactive({
    modelValue: modelValue.value,
    activeMonth: activeMonth.value,
    min: props.min,
    max: props.max,
    locale: pickerBase.effectiveLocale.value,
    dateFormatConfig: pickerBase.effectiveDateFormat.value,
    showWeekNumbers: props.showWeekNumbers,
    highlightWeekends: props.highlightWeekends,
    markers: props.markers,
    showTodayMonthButton: props.showTodayMonthButton,
    onDateSelected: (date: Temporal.PlainDate) => {
      picker.selectDate(date);
      if (props.closeOnSelect) {
        closePanel();
      }
    },
    onActiveMonthChanged: picker.selectMonth,
    onSelectMonth: picker.selectMonth,
    onPreviousYear: picker.previousYear,
    onNextYear: picker.nextYear,
    onScrollToTodayMonth: picker.scrollToTodayMonth,
  });

  // Sync parent state → panel inputs
  const stopWatchers: Array<() => void> = [];
  stopWatchers.push(watch(modelValue, (v) => { panelInputs.modelValue = v; }));
  stopWatchers.push(watch(activeMonth, (v) => { panelInputs.activeMonth = v; }));
  stopWatchers.push(watch(() => props.min, (v) => { panelInputs.min = v; }));
  stopWatchers.push(watch(() => props.max, (v) => { panelInputs.max = v; }));
  stopWatchers.push(watch(() => pickerBase.effectiveLocale.value, (v) => { panelInputs.locale = v; }));
  stopWatchers.push(watch(() => pickerBase.effectiveDateFormat.value, (v) => { panelInputs.dateFormatConfig = v; }));
  stopWatchers.push(watch(() => props.showWeekNumbers, (v) => { panelInputs.showWeekNumbers = v; }));
  stopWatchers.push(watch(() => props.highlightWeekends, (v) => { panelInputs.highlightWeekends = v; }));
  stopWatchers.push(watch(() => props.markers, (v) => { panelInputs.markers = v; }));
  stopWatchers.push(watch(() => props.showTodayMonthButton, (v) => { panelInputs.showTodayMonthButton = v; }));

  overlayRef = getOverlayService().open({
    spec: {
      ...datepickerPreset,
      anchor: { kind: 'element', element: trigger },
      a11y: { role: 'dialog', label: t('coar.ui.datePicker.dialog', undefined, 'Date picker') },
    },
    content: { kind: 'component', component: markRaw(CoarPlainDatePickerPanel) },
    inputs: panelInputs,
  });

  pickerBase.open();
  emit('opened');

  overlayRef.afterClosed.then(() => {
    stopWatchers.forEach((stop) => stop());
    overlayRef = null;
    if (pickerBase.isOpen.value) {
      pickerBase.close();
      emit('closed');
    }
  });
}

function closePanel() {
  if (!pickerBase.isOpen.value) return;
  overlayRef?.close();
  // afterClosed handler will do the rest
}

function togglePanel() {
  if (pickerBase.isOpen.value) {
    closePanel();
  } else {
    openPanel();
  }
}

onMounted(() => {
  nextTick(() => initMaskito());
});

// Keyboard
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !pickerBase.isOpen.value
    && picker.displayValue.value !== (modelValue.value ? picker.formatValue(modelValue.value) : '')) {
    event.preventDefault();
    picker.restoreInput();
    return;
  }
  if ((event.key === 'Enter' || event.key === 'ArrowDown') && !pickerBase.isOpen.value) {
    event.preventDefault();
    openPanel();
  }
}

// Actions
function clearValue(event: Event) {
  event.stopPropagation();
  picker.clearValue();
}

function onInputChange(event: Event) {
  picker.changeInput((event.target as HTMLInputElement).value);
}

function onInputBlur() {
  picker.blurInput();
}
</script>

<template>
  <div
    class="coar-plain-date-picker-wrapper"
    :class="[
      `coar-plain-date-picker--${size}`,
      {
        'coar-plain-date-picker--disabled': isDisabled,
        'coar-plain-date-picker--readonly': readonly,
        'coar-plain-date-picker--error': hasError,
        'coar-plain-date-picker--open': pickerBase.isOpen.value,
        'coar-plain-date-picker--content': width === 'content',
      },
    ]"
  >
    <!-- Trigger = the shared input shell. combobox role/aria fall through to its
         root; focus lives on the inner input (frame styles via :focus-within). -->
    <CoarInputFrame
      :ref="setTriggerRef"
      class="coar-plain-date-picker-trigger"
      mobile-sizing
      :size="size"
      :error="hasError"
      :appearance="appearance"
      :disabled="isDisabled"
      :readonly="readonly"
      :active="pickerBase.isOpen.value"
      :aria-expanded="pickerBase.isOpen.value"
      aria-haspopup="dialog"
      :aria-controls="pickerBase.isOpen.value ? panelId : undefined"
      role="combobox"
    >
      <!-- Clear Button → leading affix (only when clearable) -->
      <template v-if="clearSlotActive" #leading>
        <button
          type="button"
          class="coar-plain-date-picker-clear"
          :class="{ 'coar-plain-date-picker-clear--hidden': !showClearButton }"
          tabindex="-1"
          :aria-label="t('coar.ui.datePicker.clearDate', undefined, 'Clear date')"
          @click="clearValue($event)"
        >
          <CoarIcon name="x" size="auto" />
        </button>
      </template>

      <!-- Input -->
      <input
        :id="inputId"
        ref="dateInputRef"
        type="text"
        class="coar-plain-date-picker-input"
        :value="displayValue"
        :placeholder="inputPlaceholder"
        :size="width === 'content' ? Math.max(1, (displayValue || inputPlaceholder).length) : undefined"
        :disabled="isDisabled"
        :readonly="readonly"
        :required="required"
        :aria-invalid="hasError"
        :aria-describedby="describedBy"
        autocomplete="off"
        @input="onInputChange"
        @blur="onInputBlur"
        @keydown="onKeydown"
      />

      <!-- Calendar trigger → Type-B edge button (#actions) -->
      <template #actions>
        <CoarInputFrameButton
          class="coar-plain-date-picker-btn"
          :plain="appearance === 'inline'"
          :aria-label="t('coar.ui.datePicker.openPicker', undefined, 'Open picker')"
          :disabled="isDisabled || readonly"
          @click="togglePanel"
        >
          <CoarIcon name="calendar" size="s" />
        </CoarInputFrameButton>
      </template>
    </CoarInputFrame>
  </div>
</template>

<style scoped>
.coar-plain-date-picker-wrapper {
  display: flex;
  flex-direction: column;
  width: 100%;
}

/* Content width: the field is as wide as the shown value or placeholder (the
   `size` attribute is the fallback without field-sizing), the box at most the line. */
.coar-plain-date-picker--content {
  display: inline-flex;
  inline-size: max-content;
  max-inline-size: 100%;
}
.coar-plain-date-picker--content .coar-plain-date-picker-input {
  field-sizing: content;
  min-inline-size: 2ch;
}

/* Label + status icon + message are owned by the wrapping CoarFormField. */

/* ========================================
   TRIGGER
   ======================================== */

/* Box / radius / size / states are owned by CoarInputFrame; only the pointer
   affordance lives here (the calendar segment + clear come via slots). */
.coar-plain-date-picker-trigger:not(.coar-input-frame--disabled):not(.coar-input-frame--readonly) {
  cursor: pointer;
}

/* ========================================
   INPUT
   ======================================== */

.coar-plain-date-picker-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: none;
  background: transparent;
  font-family: var(--coar-body-small-base-family);
  font-size: max(var(--coar-field-font-size, var(--coar-body-small-base-size)), var(--coar-control-min-font-size, 0px), var(--coar-field-min-font-size, 0px));
  font-weight: var(--coar-body-small-base-weight);
  color: var(--coar-text-neutral-primary);
  outline: none;
  cursor: text;
  text-align: right;
}

.coar-plain-date-picker-input::placeholder {
  color: var(--coar-text-placeholder);
}

.coar-plain-date-picker-input:disabled {
  cursor: not-allowed;
  color: var(--coar-text-neutral-disabled);
}

.coar-plain-date-picker-input:read-only {
  cursor: default;
}

.coar-plain-date-picker--xs .coar-plain-date-picker-input {
  font-size: max(var(--coar-field-xs-font-size, var(--coar-field-xs-default-font-size, var(--coar-field-font-size, var(--coar-component-xs-font-size)))), var(--coar-control-min-font-size, 0px), var(--coar-field-min-font-size, 0px));
}

.coar-plain-date-picker--s .coar-plain-date-picker-input {
  font-size: max(var(--coar-field-s-font-size, var(--coar-field-s-default-font-size, var(--coar-field-font-size, var(--coar-component-s-font-size)))), var(--coar-control-min-font-size, 0px), var(--coar-field-min-font-size, 0px));
}

.coar-plain-date-picker--l .coar-plain-date-picker-input {
  font-size: max(var(--coar-field-l-font-size, var(--coar-field-l-default-font-size, var(--coar-field-font-size, var(--coar-component-l-font-size)))), var(--coar-control-min-font-size, 0px), var(--coar-field-min-font-size, 0px));
}

/* ========================================
   CLEAR BUTTON
   ======================================== */

.coar-plain-date-picker-clear {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: var(--coar-control-min-target-size, auto);
  min-height: var(--coar-control-min-target-size, auto);
  background: none;
  border: none;
  padding: 0;
  color: var(--coar-icon-neutral-disabled);
  cursor: pointer;
  transition:
    color var(--coar-duration-fast) var(--coar-ease-out),
    opacity var(--coar-duration-fast) var(--coar-ease-out);
  opacity: var(--coar-control-clear-opacity, 0.4);
}

.coar-plain-date-picker-clear--hidden {
  opacity: 0;
  pointer-events: none;
}

.coar-plain-date-picker-trigger:hover .coar-plain-date-picker-clear:not(.coar-plain-date-picker-clear--hidden) {
  opacity: 1;
  color: var(--coar-icon-neutral-tertiary);
}

.coar-plain-date-picker-clear:hover {
  color: var(--coar-icon-neutral-primary);
}

/* The calendar segment button is a CoarInputFrameButton (Type-B edge button);
   its appearance — separator, surface, icon inset by --coar-field-pad, corner
   clipped to the frame radius — is owned by that primitive. */

@media (prefers-reduced-motion: reduce) {
  .coar-plain-date-picker-trigger,
  .coar-plain-date-picker-clear,
  .coar-plain-date-picker-btn {
    transition: none;
  }
}
</style>
