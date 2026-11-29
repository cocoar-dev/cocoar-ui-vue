<script setup lang="ts" generic="TMeta extends Record<string, unknown> = Record<string, unknown>">
/**
 * `<CoarTimeGridEvent>` — internal presentational component for one
 * timed event card in the time-grid column.
 *
 * Four `variant`s, mirroring the month-view pieces:
 *
 *   - `live`     interactive (focusable, drag-startable, resize handles)
 *   - `preview`  the dnd ghost (dashed halo, pointer-events none)
 *   - `phantom`  source phantom at the original slot during a drag
 *   - `invalid`  red dashed + diagonal stripes, played back on
 *                snap-back when `snappingBack` is `true`
 *
 * Resize handles (`startResize` / `endResize` events) only emit for
 * `variant: 'live'`. The geometry (`top`, `height`, `left`, `width`,
 * `zIndex`) is computed by the parent column from `layoutDayEvents`.
 *
 * Point events (timed, no `end`) keep the parent's +30-min default
 * geometry but render distinguishably: a solid start edge in the
 * event color exactly on the start time, a semi-transparent body
 * (title stays fully opaque), and no resize handles — there is no
 * `end` to grab. Values match the SwiftUI port (`EventCard.swift`).
 *
 * Lives in `internal/` — NOT exported from the package barrel.
 */

import { computed } from 'vue';
import type { CalendarEvent, PositionedEvent, TimedCardAnatomy } from '../../../core';
import CoarEventDecorations from '../CoarEventDecorations.vue';
import CoarEventAssignees from '../CoarEventAssignees.vue';
import { eventTextColor } from '../../../core/eventTextContrast';

// Inlined defineProps argument to avoid vue-tsc TS4025 — see note in
// CoarMonthView.vue.
const props = withDefaults(
  defineProps<{
    event: CalendarEvent<TMeta>;
    positioned: PositionedEvent<TMeta>;
    variant?: 'live' | 'preview' | 'phantom' | 'invalid';
    bg: string;
    /** Text colour resolved by the parent (policy + `meta.textColor`). Falls back to WCAG on `bg`. */
    ink?: string;
    border: string;
    title: string;
    /** `meta.location`, rendered by the full anatomy only. */
    location?: string;
    /** Localised "start – end" (or start) for the time row of the full anatomy. */
    timeLabel?: string;
    /**
     * What the built-in card shows (`resolveTimedCardAnatomy`). Omitted
     * = the one-line title, as the phantom / invalid variants use.
     */
    anatomy?: TimedCardAnatomy;
    /** Display zone — surfaced on the default decoration layer (C3/C5 hints). */
    displayZone?: string;
    ariaLabel?: string;
    snappingBack?: boolean;
    density?: 'comfortable' | 'compact' | 'spacious';

    /** Pixel offset from the column's top edge. */
    top: number;
    /** Pixel height of the card. */
    height: number;
    /** CSS `left` (typically a `calc()` percentage expression). */
    left: string;
    /** CSS `width` (typically a `calc()` percentage expression). */
    width: string;
    /** Stacking order; preview gets bumped to 100 by the parent. */
    zIndex: number;

    clippedTop?: boolean;
    clippedBottom?: boolean;

    /**
     * `true` when the `preview` variant is being driven by an
     * IN-FLIGHT keyboard drag. Promotes the ghost from a passive
     * visual to a focusable interactive element so subsequent
     * arrow keystrokes keep landing on `keydown` (without this,
     * focus falls to `<body>` after the original event card
     * unmounts and the next arrow is dropped on the floor).
     *
     * No effect when variant is anything other than `preview`.
     */
    kbdActive?: boolean;
  }>(),
  {
    variant: 'live',
    location: undefined,
    timeLabel: undefined,
    anatomy: undefined,
    ink: undefined,
    displayZone: undefined,
    ariaLabel: undefined,
    snappingBack: false,
    density: 'comfortable',
    clippedTop: false,
    clippedBottom: false,
    kbdActive: false,
  },
);

const emit = defineEmits<{
  pointerdown: [native: PointerEvent];
  keydown: [native: KeyboardEvent];
  dblclick: [native: MouseEvent];
  startResize: [native: PointerEvent];
  endResize: [native: PointerEvent];
}>();

defineSlots<{
  default(props: { event: CalendarEvent<TMeta>; positioned: PositionedEvent<TMeta> }): unknown;
}>();

const isInteractive = computed(
  () => props.variant === 'live' || (props.variant === 'preview' && props.kbdActive),
);
// In the time grid every card is timed, so a missing `end` ⇒ point event.
const isPoint = computed(() => props.event.end == null);
const useCustomSlot = computed(() => props.variant === 'live' || props.variant === 'preview');
const eventInk = computed(() => props.ink ?? eventTextColor(props.bg));
const anatomy = computed<TimedCardAnatomy>(
  () => props.anatomy ?? { compact: false, titleLines: 1, showLocation: false, showTime: false },
);
const showLocation = computed(() => anatomy.value.showLocation && !!props.location);
const showTime = computed(() => anatomy.value.showTime && !!props.timeLabel);

function onPointerdown(e: PointerEvent) {
  if (!isInteractive.value) return;
  emit('pointerdown', e);
}
function onKeydown(e: KeyboardEvent) {
  if (!isInteractive.value) return;
  emit('keydown', e);
}
function onDblclick(e: MouseEvent) {
  if (!isInteractive.value) return;
  e.stopPropagation();
  emit('dblclick', e);
}
function onStartResize(e: PointerEvent) {
  e.stopPropagation();
  emit('startResize', e);
}
function onEndResize(e: PointerEvent) {
  e.stopPropagation();
  emit('endResize', e);
}
</script>

<template>
  <div
    class="coar-time-grid-event"
    :class="{
      'coar-time-grid-event--clipped-top': clippedTop,
      'coar-time-grid-event--clipped-bottom': clippedBottom,
      'coar-time-grid-event--ghost': variant === 'preview',
      'coar-time-grid-event--source-phantom': variant === 'phantom',
      'coar-time-grid-event--invalid': variant === 'invalid',
      'coar-time-grid-event--snap-back': variant === 'invalid' && snappingBack,
      'coar-time-grid-event--density-compact': density === 'compact',
      'coar-time-grid-event--anatomy-compact': anatomy.compact,
      'coar-time-grid-event--point': isPoint,
    }"
    :style="{
      top: top + 'px',
      height: height + 'px',
      left,
      width,
      zIndex,
      '--event-bg': bg,
      '--event-border': border,
      '--event-ink': eventInk,
    }"
    :data-event-id="isInteractive ? event.id : undefined"
    :tabindex="isInteractive ? 0 : -1"
    :role="isInteractive ? 'button' : undefined"
    :aria-label="isInteractive ? ariaLabel : undefined"
    :aria-hidden="isInteractive ? undefined : 'true'"
    @pointerdown="onPointerdown"
    @keydown="onKeydown"
    @dblclick="onDblclick"
  >
    <!-- Start edge — the only "true" piece of duration geometry on a
         point card. Not drawn when clippedTop: the card's top edge is
         then the visible window, not the start time. -->
    <div
      v-if="isPoint && !clippedTop"
      class="coar-time-grid-event__point-edge"
      aria-hidden="true"
    />
    <div
      v-if="isInteractive && !isPoint"
      class="coar-time-grid-event__resize coar-time-grid-event__resize--top"
      aria-hidden="true"
      @pointerdown="onStartResize"
    />
    <slot v-if="useCustomSlot" :event="event" :positioned="positioned">
      <div class="coar-time-grid-event__default">
        <span class="coar-time-grid-event__title-row">
          <CoarEventDecorations :event="event" :display-zone="displayZone" size="s" />
          <span
            class="coar-time-grid-event__title"
            :class="{ 'coar-time-grid-event__title--two-lines': anatomy.titleLines === 2 }"
            >{{ title }}</span
          >
          <CoarEventAssignees :event="event" :max="2" size="xs" />
        </span>
        <span v-if="showLocation" class="coar-time-grid-event__location">{{ location }}</span>
        <span v-if="showTime" class="coar-time-grid-event__time">{{ timeLabel }}</span>
      </div>
    </slot>
    <div v-else class="coar-time-grid-event__default">
      <span class="coar-time-grid-event__title-row">
        <CoarEventDecorations :event="event" :display-zone="displayZone" size="s" />
        <span class="coar-time-grid-event__title">{{ title }}</span>
        <CoarEventAssignees :event="event" :max="2" size="xs" />
      </span>
    </div>
    <div
      v-if="isInteractive && !isPoint"
      class="coar-time-grid-event__resize coar-time-grid-event__resize--bottom"
      aria-hidden="true"
      @pointerdown="onEndResize"
    />
  </div>
</template>

<style scoped>
.coar-time-grid-event {
  position: absolute;
  box-sizing: border-box;
  border-radius: var(--coar-calendar-event-radius, 3px);
  font-size: var(--coar-calendar-event-font-size, var(--coar-font-size-xs, 11px));
  cursor: pointer;
  overflow: hidden;
  user-select: none;
  /* Touch on a timed event is a drag — empty grid slots still allow
     native scroll. With `eventDrag(false)` the grid sets `auto`, and
     the surface's own `touch-action` applies. */
  touch-action: var(--coar-i-event-touch-action, none);
  contain: layout paint;
  /* --event-bg / --event-border come in via the inline :style. */
  background: var(--coar-calendar-event-surface-bg, var(--event-bg));
  border-left: var(--coar-calendar-event-border-left, 3px solid var(--event-border));
}
/* Point events (no `end`) — the body is tap target + label carrier,
 * not a duration statement: fill AND leading bar mixed toward
 * transparent. Mixing the color (instead of `opacity` on the element)
 * keeps title + decorations opaque. Tokens are scheme-invariant and
 * value-matched to the SwiftUI port (`pointEventEdgeHeight` /
 * `pointEventBodyOpacity` in CalendarTheme.swift). */
.coar-time-grid-event--point {
  background: color-mix(
    in srgb,
    var(--event-bg) calc(var(--coar-calendar-point-body-opacity, 0.38) * 100%),
    transparent
  );
  border-left-color: color-mix(
    in srgb,
    var(--event-border) calc(var(--coar-calendar-point-body-opacity, 0.38) * 100%),
    transparent
  );
}
.coar-time-grid-event--clipped-top {
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}
.coar-time-grid-event--clipped-bottom {
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}
/* Use `:focus` (not `:focus-visible`) so the ring shows after a
 * mouse click as well — without it, the user sees no feedback
 * that the event has been "picked up" for keyboard moves until
 * they press a key. The 2 px outline matches the ghost halo. */
.coar-time-grid-event:focus {
  outline: 2px solid var(--coar-calendar-focus-color, var(--coar-background-accent-primary, #2563eb));
  outline-offset: 1px;
}
.coar-time-grid-event--ghost {
  pointer-events: none;
  outline: 2px dashed var(--coar-calendar-drag-outline-color, var(--coar-background-accent-primary, #2563eb));
  outline-offset: 1px;
  box-shadow: var(--coar-calendar-drag-shadow, 0 4px 12px rgba(0, 0, 0, 0.12));
}
.coar-time-grid-event--source-phantom {
  opacity: 0.4;
  pointer-events: none;
  cursor: grabbing;
}
.coar-time-grid-event--invalid {
  pointer-events: none;
  cursor: not-allowed;
  opacity: 0.7;
  outline: 2px dashed var(--coar-calendar-invalid-color, var(--coar-color-danger, #dc2626));
  outline-offset: 1px;
  box-shadow: var(--coar-calendar-invalid-shadow, 0 4px 12px rgba(220, 38, 38, 0.15));
  background-image: repeating-linear-gradient(
    45deg,
    var(--coar-calendar-invalid-stripe, rgba(220, 38, 38, 0.18)) 0,
    var(--coar-calendar-invalid-stripe, rgba(220, 38, 38, 0.18)) 6px,
    transparent 6px,
    transparent 12px
  );
}
.coar-time-grid-event--snap-back {
  animation: coar-time-grid-event-snap-back 220ms ease-out forwards;
}
@keyframes coar-time-grid-event-snap-back {
  0% {
    opacity: 0.7;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: scale(0.96);
  }
}
@media (prefers-reduced-motion: reduce) {
  .coar-time-grid-event--snap-back {
    animation: none;
    opacity: 0;
  }
}

.coar-time-grid-event__default {
  padding: 2px 6px;
  height: 100%;
}
.coar-time-grid-event__title-row {
  display: flex;
  align-items: center;
  gap: 0;
  min-width: 0;
}
.coar-time-grid-event__title {
  color: var(--event-ink, var(--coar-text-base, #1a1c1f));
  font-weight: var(--coar-calendar-event-title-font-weight, 600);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
  min-width: 0;
}
/* Full anatomy with room: the title may wrap once. */
.coar-time-grid-event__title--two-lines {
  white-space: normal;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}
/* Location + time rows of the full anatomy (iOS 4.0 parity). The
   compact anatomy never renders them — see `resolveTimedCardAnatomy`. */
.coar-time-grid-event__location,
.coar-time-grid-event__time {
  display: block;
  color: var(--event-ink, var(--coar-text-base, #1a1c1f));
  opacity: var(--coar-calendar-event-meta-opacity, 0.8);
  font-size: var(--coar-calendar-event-meta-font-size, 10px);
  line-height: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Point events — solid start edge in the (undimmed) event color. */
.coar-time-grid-event__point-edge {
  background: var(--event-border);
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: var(--coar-calendar-point-edge-height, 3px);
  pointer-events: none;
  z-index: 1;
}

/* Resize handles — top edge for start, bottom edge for end. */
.coar-time-grid-event__resize {
  position: absolute;
  left: 0;
  right: 0;
  height: var(--coar-calendar-resize-target-size, 6px);
  width: var(--coar-calendar-resize-target-size, auto);
  cursor: ns-resize;
  user-select: none;
  pointer-events: auto;
  z-index: 2;
}
.coar-time-grid-event__resize--top {
  top: 0;
}
.coar-time-grid-event__resize--bottom {
  bottom: 0;
}
/* Enlarged resize targets leave the move area free: on short cards the
   start and end targets share the card instead of overlapping. Without the
   value nothing is declared (layer + `revert-layer`). */
@layer cocoar.components {
  .coar-time-grid-event__resize {
    max-height: var(--coar-calendar-resize-max-size, revert-layer);
    max-width: var(--coar-calendar-resize-max-size, revert-layer);
  }
}

/* Density */
.coar-time-grid-event--density-compact {
  font-size: var(--coar-calendar-event-font-size-dense, 10px);
}
.coar-time-grid-event--density-compact .coar-time-grid-event__default {
  padding: 1px 4px;
}
</style>
