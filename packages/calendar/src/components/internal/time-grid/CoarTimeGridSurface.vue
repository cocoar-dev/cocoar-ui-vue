<script setup lang="ts" generic="TMeta extends Record<string, unknown> = Record<string, unknown>">
/**
 * `<CoarTimeGridSurface>` — the ONE host behind `<CoarDayView>`,
 * `<CoarWeekView>` and `<CoarWorkWeekView>`.
 *
 * Resolves the builder's cursor to the rendered column dates through
 * `resolveTimeGridRange` (core), measures the container for the
 * responsive span, publishes the loader window via `useViewWindow`
 * and renders `<CoarTimeGrid>`. The three public views are presets
 * that pick a `view` and a root class; everything else — swipe,
 * hooks, all-day cap, slots — lives here exactly once.
 *
 * **Neighbour pages.** While the grid is being swiped, the previous
 * and next page (cursor ∓ / ± the spec's step) are mounted as ghost
 * grids left and right of the live one, sharing its translate, so
 * the gesture reads as paging between two visible pages. The ghosts
 * are visual only (`aria-hidden`, no pointer events) and read their
 * events through `api.getEventsForWindow`; the builder pre-warms
 * those windows (`prefetchNeighbours`) so they carry their events.
 *
 * **Day scroll** (`builder.dayScroll`). Instead of paging, the days
 * scroll sideways (`useDayScroll`). One number, the position in days
 * from the range's first day, drives both the window of rendered days
 * (the days in view plus a buffer on each side) and the translate the
 * grid's header, band and columns share; the window moves on under
 * the finger without a jump. No neighbour pages.
 *
 * Lives in `internal/` — NOT exported from the package barrel.
 */

import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  toValue,
  useTemplateRef,
  watch,
  watchPostEffect,
} from 'vue';
import { useLocalization } from '@cocoar/vue-localization';
import CoarTimeGrid from '../../CoarTimeGrid.vue';
import CoarTimeRows from '../time-rows/CoarTimeRows.vue';
import CoarResourceDayGrid from './CoarResourceDayGrid.vue';
import {
  Temporal,
  detectFirstDayOfWeekFromLocale,
  resolveTimeGridRange,
  responsiveDayColumnCount,
  timeGridRangeSpecFor,
  type AllDayBar,
  type CalendarEvent,
  type CalendarResource,
  type PositionedEvent,
  type TimeGridRange,
  type TimeGridView,
  type ViewWindow,
} from '../../../core';
import { CalendarBuilder } from '../../../builders/calendar-builder';
import type { CalendarDayOverlay, CalendarDraftSegment } from '../../../builders/types';
import { PREFETCH_WINDOWS } from '../../../builders/calendar-builder-internals';
import { useViewWindow } from '../../../composables/useViewWindow';
import type { TimeGridSwipeState } from '../../../composables/useTimeGridSwipe';
import { useDayScroll } from '../../../composables/useDayScroll';

const props = defineProps<{ builder: CalendarBuilder<TMeta>; view: TimeGridView }>();

defineSlots<{
  event?(props: { event: CalendarEvent<TMeta>; layout: PositionedEvent<TMeta> }): unknown;
  allDayEvent?(props: { event: CalendarEvent<TMeta>; layout: AllDayBar<TMeta> }): unknown;
  dayHeader?(props: { date: Temporal.PlainDate; isToday: boolean; isWeekend: boolean }): unknown;
  /** The host's draft (`builder.draft`), drawn yourself — one call per day it covers. */
  draft?(props: {
    start: Temporal.ZonedDateTime;
    end: Temporal.ZonedDateTime;
    segment: CalendarDraftSegment;
  }): unknown;
  resourceHeader?(props: { resource: CalendarResource | null; id: string }): unknown;
  overlay?(props: { overlay: CalendarDayOverlay }): unknown;
  hourLabel?(props: { hour: number; label: string }): unknown;
}>();

const localization = useLocalization();
const locale = computed<string>(
  () => toValue(props.builder.state.locale) ?? localization?.language.value ?? 'en-US',
);
const firstDayOfWeek = computed(
  () => toValue(props.builder.state.firstDayOfWeek) ?? detectFirstDayOfWeekFromLocale(locale.value),
);

const spec = computed(() =>
  timeGridRangeSpecFor(props.view, {
    dayMode: toValue(props.builder.state.dayMode),
    explicit: toValue(props.builder.state.timeGridRange),
  }),
);

// Container width → responsive column count. Web deliberately omits
// iOS's clipped peek column: every derived column is fully usable,
// capped at one week.
/** Days as rows on a horizontal time axis (`builder.timeGridOrientation`). */
const horizontal = computed(
  () => toValue(props.builder.state.timeGridOrientation) === 'horizontal',
);

const root = useTemplateRef<HTMLElement>('root');
const availableWidth = ref(0);
let resizeObserver: ResizeObserver | null = null;
// Horizontal: days are rows, so the container width says nothing about
// how many fit — a responsive span shows `dayColumnCount`, at least 3.
const responsiveColumns = computed(() =>
  horizontal.value
    ? Math.min(7, Math.max(3, toValue(props.builder.state.dayColumnCount)))
    : responsiveDayColumnCount(
        availableWidth.value,
        toValue(props.builder.state.dayColumnCount),
        toValue(props.builder.state.dayColumnMinWidth),
        64,
        7,
      ),
);

function rangeAt(cursor: Temporal.PlainDate): TimeGridRange {
  return resolveTimeGridRange({
    spec: spec.value,
    cursor,
    firstDayOfWeek: firstDayOfWeek.value,
    workDays: toValue(props.builder.state.workDays),
    responsiveColumns: responsiveColumns.value,
  });
}
const range = computed(() => rangeAt(props.builder.state.date.value));
const days = computed<Temporal.PlainDate[]>(() => range.value.days);

// The resolved spec + span feed the loader window and page navigation
// (`useViewWindow` → `computeViewWindow` uses the same resolver).
useViewWindow(props.builder, {
  view: props.view,
  timeGridRange: spec,
  dayColumnCount: () => range.value.spanDays,
});

/** A day with resources has its own surface. */
const hasResources = computed(() => toValue(props.builder.state.resources).length > 0);
const resourceDay = computed(
  () => props.view === 'day' && hasResources.value && !horizontal.value && days.value.length === 1,
);
watch(
  () => props.view === 'day' && hasResources.value && !resourceDay.value,
  (ignored) => {
    if (ignored && typeof console !== 'undefined') {
      console.warn(
        '[CoarDayView] builder.resources() applies to a single day on the vertical grid; showing the regular grid.',
      );
    }
  },
  { immediate: true },
);

/** `builder.dayScroll`: the days scroll sideways (vertical grid, no resources). */
const dayScrollOn = computed(
  () => toValue(props.builder.state.dayScroll) && !horizontal.value && !resourceDay.value,
);

// ─── Neighbour pages ─────────────────────────────────────────────

const swipeState = ref<TimeGridSwipeState>({
  engaged: false,
  swiping: false,
  settling: false,
  offsetX: '0px',
});
const showNeighbours = computed(
  () =>
    !horizontal.value &&
    !resourceDay.value &&
    (swipeState.value.engaged || swipeState.value.swiping || swipeState.value.settling),
);
/**
 * Heights of the live grid's sticky top (header + all-day band) and
 * of its all-day band alone, measured when a gesture starts. The
 * ghosts pin theirs to them so the hour rows of all three pages line
 * up while they move together — an empty band of the same height
 * when the ghost page has no all-day events.
 */
const liveTopPx = ref(0);
const liveBandPx = ref(0);
watch(showNeighbours, (on) => {
  if (!on) return;
  const live = ':scope > .coar-time-grid:not(.coar-time-grid--ghost)';
  const find = (selector: string) =>
    root.value?.querySelector<HTMLElement>(`${live} ${selector}`) ?? null;
  const top = find('.coar-time-grid__sticky-top');
  liveTopPx.value = top ? Math.round(top.getBoundingClientRect().height) : 0;
  // `clientHeight`: the band's `min-height` excludes its bottom border.
  liveBandPx.value = find('.coar-time-grid-all-day-band')?.clientHeight ?? 0;
});

/** The page one step before / after the live one — same resolver, cursor ∓/± step. */
const prevRange = computed(() =>
  rangeAt(props.builder.state.date.value.subtract({ days: range.value.stepDays })),
);
const nextRange = computed(() =>
  rangeAt(props.builder.state.date.value.add({ days: range.value.stepDays })),
);
function windowFor(r: TimeGridRange): ViewWindow {
  // Identical to what `computeViewWindow` produces for these views:
  // the unfiltered span in the display zone.
  return {
    view: props.view,
    start: r.start.toString(),
    end: r.start.add({ days: r.spanDays }).toString(),
    timezone: toValue(props.builder.state.timezone),
  };
}
const prevWindow = computed(() => windowFor(prevRange.value));
const nextWindow = computed(() => windowFor(nextRange.value));

// Warm the neighbour windows shortly after the live window settled,
// so a quick run of next-next-next doesn't fan out fetches for pages
// that were never shown.
const PREFETCH_DELAY_MS = 200;
let prefetchTimer: ReturnType<typeof setTimeout> | null = null;
watch(
  () => ({
    on:
      toValue(props.builder.state.prefetchNeighbours) &&
      toValue(props.builder.state.swipeNavigation) &&
      !dayScrollOn.value,
    windows: [prevWindow.value, nextWindow.value],
  }),
  ({ on, windows }) => {
    if (prefetchTimer) clearTimeout(prefetchTimer);
    if (!on) return;
    prefetchTimer = setTimeout(() => {
      prefetchTimer = null;
      props.builder[PREFETCH_WINDOWS](windows);
    }, PREFETCH_DELAY_MS);
  },
  { immediate: true, flush: 'post' },
);

// ─── Day scroll ──────────────────────────────────────────────────

/** Days in view: the range's span (`dayColumnCount` for `multiDay`). */
const scrollVisible = computed(() => Math.max(1, range.value.days.length));
/** Rendered days on each side of the ones in view. */
const scrollBuffer = computed(() => 2 * scrollVisible.value);
const scrollRendered = computed(() => scrollVisible.value + 2 * scrollBuffer.value + 1);
/** Position 0: the range's first day. A new range (host navigation) starts there again. */
const scrollAnchor = computed(() => range.value.start);

const dayScroll = useDayScroll({
  enabled: () => dayScrollOn.value,
  columnWidth: () => {
    const columns = root.value?.querySelector<HTMLElement>(
      ':scope > .coar-time-grid:not(.coar-time-grid--ghost) .coar-time-grid__columns',
    );
    return columns ? columns.getBoundingClientRect().width / scrollRendered.value : 0;
  },
  onSettle: (position) => reportVisibleDays(position),
});
// By value: `range` recomputes (a resize) without the first day changing.
watch(
  () => scrollAnchor.value.toString(),
  () => dayScroll.jumpTo(0),
);

/** Whole days between the anchor and the first rendered day. */
const scrollFirstOffset = computed(
  () => Math.floor(dayScroll.position.value) - scrollBuffer.value,
);
const scrollDays = computed<Temporal.PlainDate[]>(() => {
  const first = scrollAnchor.value.add({ days: scrollFirstOffset.value });
  return Array.from({ length: scrollRendered.value }, (_, i) => first.add({ days: i }));
});
/**
 * The translate of header, band and columns, in percent of their own
 * width (`scrollRendered` columns): no measuring, the same for all three.
 */
const scrollOffset = computed(() => {
  const shift = dayScroll.position.value - scrollFirstOffset.value;
  return `${(-shift / scrollRendered.value) * 100}%`;
});
/**
 * Written straight onto the live grid's root, not passed as a prop: it
 * changes every frame, and a render of the grid (all its events) per
 * frame is what a phone cannot afford. The grid leaves the property
 * alone in this mode.
 */
watchPostEffect(() => {
  const offset = scrollOffset.value;
  const on = dayScrollOn.value;
  const grid = root.value?.querySelector<HTMLElement>(
    ':scope > .coar-time-grid:not(.coar-time-grid--ghost)',
  );
  if (!grid) return;
  if (on) grid.style.setProperty('--coar-time-grid-swipe-x', offset);
});
/**
 * The events window: aligned chunks of `scrollRendered` days, two of
 * them, so it covers the rendered days and changes (a loader fetch, an
 * expansion of series) only once per chunk, not with every day.
 */
const scrollChunk = computed(() =>
  Math.floor(scrollFirstOffset.value / scrollRendered.value),
);
function scrollWindowAt(chunk: number): ViewWindow {
  const start = scrollAnchor.value.add({ days: chunk * scrollRendered.value });
  return {
    view: props.view,
    start: start.toString(),
    end: start.add({ days: 2 * scrollRendered.value }).toString(),
    timezone: toValue(props.builder.state.timezone),
  };
}
const scrollWindow = computed(() => scrollWindowAt(scrollChunk.value));
watch(
  () => (dayScrollOn.value ? scrollChunk.value : null),
  (chunk) => {
    if (chunk === null) return;
    props.builder[PREFETCH_WINDOWS]([
      scrollWindowAt(chunk),
      scrollWindowAt(chunk - 1),
      scrollWindowAt(chunk + 1),
    ]);
  },
  { immediate: true },
);

let reportedFirst: string | null = null;
function reportVisibleDays(position: number): void {
  const first = scrollAnchor.value.add({ days: position });
  if (first.toString() === reportedFirst) return;
  reportedFirst = first.toString();
  props.builder.state.onVisibleDaysChange?.({
    first,
    last: first.add({ days: scrollVisible.value - 1 }),
  });
}
watch(
  () => scrollAnchor.value.toString(),
  (anchor) => {
    reportedFirst = anchor;
  },
  { immediate: true },
);

watch(
  dayScrollOn,
  (on) => {
    props.builder._setDayScrollToDate(
      on
        ? (date) =>
            dayScroll.scrollTo(scrollAnchor.value.until(date, { largestUnit: 'days' }).days, true)
        : undefined,
    );
  },
  { immediate: true },
);

const gridDayScroll = computed(() =>
  dayScrollOn.value
    ? { runtime: dayScroll, span: scrollRendered.value / scrollVisible.value }
    : undefined,
);

onMounted(() => {
  if (!root.value || typeof ResizeObserver === 'undefined') return;
  resizeObserver = new ResizeObserver(([entry]) => {
    availableWidth.value = entry.contentRect.width;
  });
  resizeObserver.observe(root.value);
  availableWidth.value = root.value.getBoundingClientRect().width;
});
onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  if (prefetchTimer) clearTimeout(prefetchTimer);
  if (dayScrollOn.value) props.builder._setDayScrollToDate(undefined);
});

defineExpose({
  /** First and last rendered date (inclusive); `null` when nothing renders. */
  getVisibleRange(): { start: Temporal.PlainDate; end: Temporal.PlainDate } | null {
    if (dayScrollOn.value) {
      const start = scrollAnchor.value.add({ days: Math.round(dayScroll.position.value) });
      return { start, end: start.add({ days: scrollVisible.value - 1 }) };
    }
    const ds = days.value;
    if (ds.length === 0) return null;
    return { start: ds[0], end: ds[ds.length - 1] };
  },
});
</script>

<template>
  <div
    ref="root"
    class="coar-time-grid-surface"
    :class="{
      'coar-time-grid--settling': swipeState.settling,
      'coar-time-grid--swiping': swipeState.swiping,
      'coar-time-grid-surface--horizontal': horizontal,
    }"
    :style="{
      '--coar-time-grid-swipe-x': swipeState.offsetX,
      '--coar-time-grid-day-count': dayScrollOn ? scrollVisible : days.length,
    }"
    :data-day-count="days.length"
    @wheel="dayScrollOn ? dayScroll.onWheel($event) : undefined"
  >
    <CoarTimeGrid
      v-if="showNeighbours"
      ghost
      class="coar-time-grid-surface__ghost coar-time-grid-surface__ghost--prev"
      :builder="builder"
      :dates="prevRange.days"
      :window="prevWindow"
      :ghost-top-px="liveTopPx"
      :ghost-band-px="liveBandPx"
    >
      <template v-if="$slots.event" #event="slotProps">
        <slot name="event" v-bind="slotProps" />
      </template>
      <template v-if="$slots.allDayEvent" #allDayEvent="slotProps">
        <slot name="allDayEvent" v-bind="slotProps" />
      </template>
      <template v-if="$slots.dayHeader" #dayHeader="slotProps">
        <slot name="dayHeader" v-bind="slotProps" />
      </template>
      <template v-if="$slots.draft" #draft="slotProps">
        <slot name="draft" v-bind="slotProps" />
      </template>
    </CoarTimeGrid>

    <CoarResourceDayGrid v-if="resourceDay" :builder="builder" :date="days[0]">
      <template v-if="$slots.event" #event="slotProps">
        <slot name="event" v-bind="slotProps" />
      </template>
      <template v-if="$slots.allDayEvent" #allDayEvent="slotProps">
        <slot name="allDayEvent" v-bind="slotProps" />
      </template>
      <template v-if="$slots.resourceHeader" #resourceHeader="slotProps">
        <slot name="resourceHeader" v-bind="slotProps" />
      </template>
      <template v-if="$slots.overlay" #overlay="slotProps">
        <slot name="overlay" v-bind="slotProps" />
      </template>
      <template v-if="$slots.hourLabel" #hourLabel="slotProps">
        <slot name="hourLabel" v-bind="slotProps" />
      </template>
    </CoarResourceDayGrid>

    <CoarTimeRows v-else-if="horizontal" :builder="builder" :dates="days">
      <template v-if="$slots.event" #event="slotProps">
        <slot name="event" v-bind="slotProps" />
      </template>
      <template v-if="$slots.dayHeader" #dayHeader="slotProps">
        <slot name="dayHeader" v-bind="slotProps" />
      </template>
      <template v-if="$slots.draft" #draft="slotProps">
        <slot name="draft" v-bind="slotProps" />
      </template>
    </CoarTimeRows>

    <CoarTimeGrid
      v-else
      :builder="builder"
      :dates="dayScrollOn ? scrollDays : days"
      :window="dayScrollOn ? scrollWindow : undefined"
      :day-scroll="gridDayScroll"
      @swipe-state="swipeState = $event"
    >
      <template v-if="$slots.event" #event="slotProps">
        <slot name="event" v-bind="slotProps" />
      </template>
      <template v-if="$slots.allDayEvent" #allDayEvent="slotProps">
        <slot name="allDayEvent" v-bind="slotProps" />
      </template>
      <template v-if="$slots.dayHeader" #dayHeader="slotProps">
        <slot name="dayHeader" v-bind="slotProps" />
      </template>
      <template v-if="$slots.draft" #draft="slotProps">
        <slot name="draft" v-bind="slotProps" />
      </template>
    </CoarTimeGrid>

    <CoarTimeGrid
      v-if="showNeighbours"
      ghost
      class="coar-time-grid-surface__ghost coar-time-grid-surface__ghost--next"
      :builder="builder"
      :dates="nextRange.days"
      :window="nextWindow"
      :ghost-top-px="liveTopPx"
      :ghost-band-px="liveBandPx"
    >
      <template v-if="$slots.event" #event="slotProps">
        <slot name="event" v-bind="slotProps" />
      </template>
      <template v-if="$slots.allDayEvent" #allDayEvent="slotProps">
        <slot name="allDayEvent" v-bind="slotProps" />
      </template>
      <template v-if="$slots.dayHeader" #dayHeader="slotProps">
        <slot name="dayHeader" v-bind="slotProps" />
      </template>
      <template v-if="$slots.draft" #draft="slotProps">
        <slot name="draft" v-bind="slotProps" />
      </template>
    </CoarTimeGrid>
  </div>
</template>

<style scoped>
.coar-time-grid-surface {
  display: block;
  width: 100%;
  position: relative;
  /* Neighbour pages sit outside the surface until the pan brings
     them in; never widen the scroll surface. */
  overflow-x: clip;
}
/* A ghost is a full grid placed one page to the side, its (hidden)
   hour axis keeping the width so its columns line up with ours:
   columns start at `axis`, one page is `100% - axis` wide. */
.coar-time-grid-surface--horizontal {
  /* The rows own their scroller (both axes); fill the host's height. */
  height: 100%;
}
/* A theme may give day columns a floor, so fixed week spans do not squeeze
   overlapping events into unreadable slivers; the shell then scrolls
   sideways. Without the value nothing is declared (layer + `revert-layer`). */
@layer cocoar.components {
  .coar-time-grid-surface:not(.coar-time-grid-surface--horizontal) {
    --coar-i-time-grid-surface-min-width: calc(
      var(--coar-time-grid-axis-width, 80px) + var(--coar-time-grid-day-count, 1) *
        var(--coar-calendar-time-grid-day-min-width)
    );
    min-width: var(--coar-i-time-grid-surface-min-width, revert-layer);
  }
}
.coar-time-grid-surface__ghost {
  position: absolute;
  top: 0;
  width: 100%;
}
.coar-time-grid-surface__ghost--prev {
  left: calc(-1 * (100% - var(--coar-time-grid-axis-width, 80px)));
}
.coar-time-grid-surface__ghost--next {
  left: calc(100% - var(--coar-time-grid-axis-width, 80px));
}
</style>
