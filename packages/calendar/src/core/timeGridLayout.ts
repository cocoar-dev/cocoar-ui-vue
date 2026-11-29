/**
 * Pure-function layout for time-grid views (Day, Week).
 *
 * Given a list of events on a single day, this layer:
 *
 *   1. Filters to those that intersect the day's visible time range.
 *   2. Clips events to the time range (a 23:00-25:00 event becomes a
 *      23:00-24:00 visible bar; the part past midnight belongs to the
 *      next day's column).
 *   3. Computes per-event start/end minute offsets from the day start.
 *   4. Runs `layoutOverlappingIntervals` on those minute intervals to
 *      produce lane assignments — overlapping events split the column
 *      width into equal slices.
 *
 * Output is a list of `PositionedEvent` records the component can
 * map directly to absolute-position transforms.
 *
 * ── Why minute-precision intervals into the interval-graph layout ──
 *
 * `overlapLayout` works on integer columns. We use minute-precision
 * (an event starting at 09:00 has start=540, ending 09:30 has end=569
 * — inclusive end). That's exactly granular enough for any calendar
 * UI (seconds don't matter for visual lane assignment); coarser
 * (e.g. quarter-hour) would coalesce near-misses incorrectly.
 *
 * ── No DOM, no Vue ──
 *
 * Pure TypeScript; the consumer maps minutes → pixels at render time
 * via a simple `pixelsPerMinute = pixelsPerHour / 60`.
 */

import type { CalendarEvent } from './types';
import { isAllDayEvent, isTimedEvent } from './types';
import {
  layoutOverlappingIntervals,
  type IntervalInput,
} from './overlapLayout';
import { Temporal, dateKey } from './temporal';

export interface PositionedEvent<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  /** The event itself (flyweight; consumer can render it). */
  event: CalendarEvent<TMeta>;
  /** Lane within the day column. 0 is leftmost. */
  lane: number;
  /** Total lanes used in this day. width per lane = 1 / laneCount. */
  laneCount: number;
  /**
   * Minutes from `dayStartHour * 60` to the event's visible start.
   * `0` = event begins at the top of the time range.
   */
  startMinutes: number;
  /**
   * Minutes from `dayStartHour * 60` to the event's visible end.
   * Strictly greater than `startMinutes`. Always within
   * `[0, (dayEndHour - dayStartHour) * 60]`.
   */
  endMinutes: number;
  /**
   * True when the event was clipped at the top of the day range
   * (its real start is before `dayStartHour`).
   */
  clippedTop: boolean;
  /**
   * True when the event was clipped at the bottom (real end is past
   * `dayEndHour`).
   */
  clippedBottom: boolean;
}

export interface DayLayoutOptions {
  /** The day this layout is for. */
  day: Temporal.PlainDate;
  /** Visible hour range. `[6, 22]` = 6 AM to 10 PM. */
  timeRange: readonly [number, number];
  /** IANA timezone for resolving timed events. */
  timezone: string;
  /**
   * Optional event id that should always be placed on the
   * RIGHTMOST lane (`laneCount - 1`) within its overlap component.
   * Used during drag-preview so the dragged ghost stays anchored
   * on the trailing edge regardless of which other events it
   * transitively overlaps — keeps it from jumping side-to-side as
   * the user moves the mouse across slots with different overlap
   * shapes. Other events in the same component shift down by one
   * lane to preserve the no-conflict invariant; events in
   * unrelated components are untouched.
   */
  priorityId?: string;
}

/**
 * Layout all timed events for a single day. Returns one
 * `PositionedEvent` per event that intersects the visible time
 * range, with lane assignments for overlap resolution.
 *
 * All-day events and events outside the time range are excluded;
 * those belong to a separate all-day band, rendered above the time
 * grid by week / day views.
 */
export function layoutDayEvents<TMeta extends Record<string, unknown> = Record<string, unknown>>(
  events: ReadonlyArray<CalendarEvent<TMeta>>,
  opts: DayLayoutOptions,
): PositionedEvent<TMeta>[] {
  const { day, timeRange, timezone } = opts;
  const [startHour, endHour] = timeRange;
  const dayStartMin = startHour * 60;
  const dayEndMin = endHour * 60;
  const totalMin = dayEndMin - dayStartMin;

  if (totalMin <= 0) return [];

  // Filter + project to visible-on-this-day intervals.
  type Projection<M extends Record<string, unknown>> = {
    event: CalendarEvent<M>;
    startMinutes: number;
    endMinutes: number;
    clippedTop: boolean;
    clippedBottom: boolean;
  };
  const projections: Projection<TMeta>[] = [];

  // Dedupe by id — the EventIndex enforces uniqueness upstream, but
  // we don't want duplicate inputs to silently mis-color (the
  // `Map<id, lane>` we build below is last-write-wins, which would
  // pin both copies to one lane).
  const seenIds = new Set<string>();
  // The day's bounds once per call, not once per event: resolving a
  // wall time in a zone is the expensive part of Temporal.
  const bounds = dayBounds(day, timezone);
  for (const event of events) {
    if (seenIds.has(event.id)) continue;
    seenIds.add(event.id);

    if (!isTimedEvent(event)) continue; // all-day handled elsewhere

    // Events that miss the day entirely, by instant alone. The checks
    // below would drop them too, after projecting both ends.
    const startNs = event.start.epochNanoseconds;
    if (startNs >= bounds.endNs) continue;
    if (event.end ? event.end.epochNanoseconds <= bounds.startNs : startNs < bounds.startNs) continue;

    // Resolve start and end as minute-of-day-on-`day`.
    // `projectToDayMinute` returns -1 (before this day) or 24*60+1
    // (after this day) for multi-day events that pass through `day`.
    const startMin = projectToDayMinute(event.start, bounds, timezone);
    let endMin: number;
    if (event.end) {
      endMin = projectToDayMinute(event.end, bounds, timezone);
    } else {
      // Default 30-min slot — but only on the event's START day. On a
      // later day the start projects to the before-this-day sentinel
      // (-1), and -1 + 30 = 29 would survive clipping as a phantom
      // 0:00-0:29 card on every following day of the window.
      if (startMin < 0) continue;
      endMin = startMin + 30;
    }

    const onDayStart = startMin;
    const onDayEnd = endMin;

    // Clip to visible time range.
    let visStart = Math.max(onDayStart, dayStartMin);
    let visEnd = Math.min(onDayEnd, dayEndMin);

    // For multi-day events that extend past midnight, the "next-day"
    // portion belongs to the next day's column. Cap at midnight.
    if (visEnd > 24 * 60) visEnd = Math.min(visEnd, 24 * 60);
    if (visStart < 0) visStart = 0;

    // Skip if no visible portion remains.
    if (visEnd <= visStart) continue;
    if (visEnd <= dayStartMin || visStart >= dayEndMin) continue;

    projections.push({
      event,
      startMinutes: visStart - dayStartMin,
      endMinutes: visEnd - dayStartMin,
      clippedTop: onDayStart < dayStartMin,
      clippedBottom: onDayEnd > dayEndMin,
    });
  }

  if (projections.length === 0) return [];

  // Group events into connected overlap components. An event that
  // doesn't transitively overlap with any other event ends up in
  // its own component → full width (laneCount 1). A 3-deep overlap
  // cluster gets laneCount 3 only for the events INSIDE it; events
  // earlier or later in the day stay full-width.
  //
  // This matches Google / Outlook behaviour: width is local to the
  // overlap, not global to the day.
  //
  // Algorithm: sort by start, walk forward. A new component starts
  // when the next event's start is at or past the running max-end
  // of the current component. We use `>=` (not `>`) because events
  // touching at a shared boundary (a.end === b.start) do NOT
  // overlap and should land in different components.
  const sorted = projections
    .map((p, idx) => ({ ...p, idx }))
    .sort((a, b) => {
      if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
      // Tie-break by end DESC (matches the lane-coloring sort, keeps
      // long events visually anchored).
      return b.endMinutes - a.endMinutes;
    });

  type Component = typeof sorted;
  const components: Component[] = [];
  let current: Component = [];
  let maxEnd = -Infinity;
  for (const p of sorted) {
    if (p.startMinutes >= maxEnd) {
      if (current.length > 0) components.push(current);
      current = [p];
      maxEnd = p.endMinutes;
    } else {
      current.push(p);
      if (p.endMinutes > maxEnd) maxEnd = p.endMinutes;
    }
  }
  if (current.length > 0) components.push(current);

  // Run overlap layout per component. `overlapLayout` uses
  // INCLUSIVE-end columns; for the time grid we want HALF-OPEN
  // (an event ending at 09:30 doesn't conflict with one starting
  // at 09:30). Use `endMinutes - 1` as the inclusive end.
  const laneById = new Map<string, { lane: number; laneCount: number }>();
  for (const comp of components) {
    const intervals: IntervalInput[] = comp.map((p) => ({
      id: p.event.id,
      start: p.startMinutes,
      end: Math.max(p.startMinutes, p.endMinutes - 1),
    }));
    const result = layoutOverlappingIntervals(intervals);
    // If `priorityId` lives in this component, rotate the
    // assignment so it lands on the RIGHTMOST lane (laneCount-1).
    // Lanes priorityLane+1..laneCount-1 shift down by one; lanes
    // < priorityLane stay. This is a valid permutation: any two
    // events that didn't share a lane before still don't after.
    let priorityLane = -1;
    if (opts.priorityId !== undefined) {
      for (const bar of result.bars) {
        if (bar.id === opts.priorityId) {
          priorityLane = bar.lane;
          break;
        }
      }
    }
    const lastLane = result.laneCount - 1;
    for (const bar of result.bars) {
      let lane = bar.lane;
      if (priorityLane >= 0 && priorityLane < lastLane) {
        if (lane === priorityLane) lane = lastLane;
        else if (lane > priorityLane) lane = lane - 1;
      }
      laneById.set(bar.id, { lane, laneCount: result.laneCount });
    }
  }

  return projections.map((p) => {
    const placement = laneById.get(p.event.id) ?? { lane: 0, laneCount: 1 };
    return {
      event: p.event,
      lane: placement.lane,
      laneCount: placement.laneCount,
      startMinutes: p.startMinutes,
      endMinutes: p.endMinutes,
      clippedTop: p.clippedTop,
      clippedBottom: p.clippedBottom,
    };
  });
}

// ─── Helpers ─────────────────────────────────────────────────────────

// ─── All-day band layout ─────────────────────────────────────────────

/**
 * An all-day event positioned within a visible-day-range. Used by
 * the time grid's all-day band (above the hour grid) to render
 * multi-day events as horizontal bars spanning multiple day-columns.
 */
export interface AllDayBar<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  /** Lane (vertical row inside the band). 0 = topmost. */
  lane: number;
  /** Total lanes used. Caller picks the band height from this. */
  laneCount: number;
  /** First column the bar covers, 0-indexed. Inclusive. */
  startCol: number;
  /** Last column the bar covers, 0-indexed. Inclusive. */
  endCol: number;
  /** True when the event extends earlier than `days[0]`. */
  clippedStart: boolean;
  /** True when the event extends later than `days[days.length-1]`. */
  clippedEnd: boolean;
}

export interface AllDayBandOptions {
  /** Days to render (one column each). Length = number of columns. */
  days: ReadonlyArray<Temporal.PlainDate>;
  /**
   * Timezone used to bucket date-time events by local day. Date-only
   * events are timezone-independent.
   */
  timezone: string;
}

/**
 * Lay out all-day + multi-day events for a week / day view's
 * all-day band.
 *
 * Includes:
 *   - Events with `allDay: true`
 *   - Events with date-only `start` (no time component)
 *
 * Excludes (these go in the time grid):
 *   - Timed events that start AND end within a single visible day
 *   - Timed events with end-after-midnight (handled per-column by
 *     the time grid via clipping)
 *
 * For each included event, computes `[startCol, endCol]` clipped to
 * the visible day range, runs `layoutOverlappingIntervals`, returns
 * one `AllDayBar` per event.
 */
export function layoutAllDayBand<TMeta extends Record<string, unknown> = Record<string, unknown>>(
  events: ReadonlyArray<CalendarEvent<TMeta>>,
  opts: AllDayBandOptions,
): AllDayBar<TMeta>[] {
  const { days } = opts;
  // `timezone` is reserved for future use when timed-multi-day events
  // get bucketed by local day; for now all-day events are date-only
  // and timezone-independent.
  void opts.timezone;
  if (days.length === 0) return [];

  // Map each visible day to its column index for O(1) lookup.
  const dayToCol = new Map<string, number>();
  for (let i = 0; i < days.length; i++) {
    dayToCol.set(dateKey(days[i]), i);
  }
  const lastDayKey = dateKey(days[days.length - 1]);

  type Projection<M extends Record<string, unknown>> = {
    event: CalendarEvent<M>;
    startCol: number;
    endCol: number;
    clippedStart: boolean;
    clippedEnd: boolean;
  };
  const projections: Projection<TMeta>[] = [];
  const seenIds = new Set<string>();

  for (const event of events) {
    if (seenIds.has(event.id)) continue;
    seenIds.add(event.id);

    if (!isAllDayEvent(event)) continue;

    // Compute the event's first-day and last-day-inclusive in
    // calendar-day terms.
    const firstDay = event.start;
    let lastDayInclusive: Temporal.PlainDate;
    if (event.end) {
      // RFC 5545: end is exclusive for date-only events.
      const endExcl = event.end;
      lastDayInclusive = endExcl.subtract({ days: 1 });
      if (Temporal.PlainDate.compare(lastDayInclusive, firstDay) < 0) {
        lastDayInclusive = firstDay;
      }
    } else {
      lastDayInclusive = firstDay;
    }

    // Intersect with the visible window.
    const firstVisible = days[0];
    const lastVisible = days[days.length - 1];
    if (
      Temporal.PlainDate.compare(lastDayInclusive, firstVisible) < 0 ||
      Temporal.PlainDate.compare(firstDay, lastVisible) > 0
    ) {
      continue; // entirely outside the visible week
    }

    const visibleStart = Temporal.PlainDate.compare(firstDay, firstVisible) < 0 ? firstVisible : firstDay;
    const visibleEnd = Temporal.PlainDate.compare(lastDayInclusive, lastVisible) > 0 ? lastVisible : lastDayInclusive;

    const startCol = dayToCol.get(dateKey(visibleStart));
    const endCol = dayToCol.get(dateKey(visibleEnd));
    if (startCol === undefined || endCol === undefined) continue;

    projections.push({
      event,
      startCol,
      endCol,
      clippedStart: Temporal.PlainDate.compare(firstDay, firstVisible) < 0,
      clippedEnd: Temporal.PlainDate.compare(lastDayInclusive, lastVisible) > 0,
    });
  }

  if (projections.length === 0) return [];

  const intervals: IntervalInput[] = projections.map((p) => ({
    id: p.event.id,
    start: p.startCol,
    end: p.endCol,
  }));
  const layoutResult = layoutOverlappingIntervals(intervals);

  const laneById = new Map<string, number>();
  for (const bar of layoutResult.bars) laneById.set(bar.id, bar.lane);

  // Use lastDayKey to silence unused-var lint (it's referenced below
  // semantically but no direct read).
  void lastDayKey;

  return projections.map((p) => ({
    event: p.event,
    lane: laneById.get(p.event.id) ?? 0,
    laneCount: layoutResult.laneCount,
    startCol: p.startCol,
    endCol: p.endCol,
    clippedStart: p.clippedStart,
    clippedEnd: p.clippedEnd,
  }));
}

// ─── Internal helper for time-grid ───────────────────────────────────

/**
 * Project a `ZonedDateTime` (event start/end) to a minute-of-day for
 * a specific calendar day in the DISPLAY timezone.
 *
 * The event's source-zone is honoured by re-zoning into the display
 * zone first, so cross-zone events render at the correct visual slot.
 *
 * Returns `-1` when the instant is before `day`'s start in the display
 * zone (caller clips to top), or `24*60+1` when after the day ends
 * (caller clips to bottom).
 */
/**
 * The timed events that touch each of `days` in `timezone`, by
 * instant only: a superset of what `layoutDayEvents` places on that
 * day, in input order. Lets a view lay out a day again only when its
 * own events change. All-day events are left out.
 */
export function timedEventsByDay<TMeta extends Record<string, unknown> = Record<string, unknown>>(
  events: ReadonlyArray<CalendarEvent<TMeta>>,
  days: ReadonlyArray<Temporal.PlainDate>,
  timezone: string,
): CalendarEvent<TMeta>[][] {
  const bounds = days.map((day) => dayBounds(day, timezone));
  const buckets: CalendarEvent<TMeta>[][] = days.map(() => []);
  for (const event of events) {
    if (!isTimedEvent(event)) continue;
    const startNs = event.start.epochNanoseconds;
    const endNs = event.end?.epochNanoseconds;
    for (let i = 0; i < bounds.length; i++) {
      const b = bounds[i]!;
      if (startNs >= b.endNs) continue;
      if (endNs !== undefined ? endNs <= b.startNs : startNs < b.startNs) continue;
      buckets[i]!.push(event);
    }
  }
  return buckets;
}

/** A day's first and next day's first instant in `timezone`. */
interface DayBounds {
  startNs: bigint;
  endNs: bigint;
}

function dayBounds(day: Temporal.PlainDate, timezone: string): DayBounds {
  // Audit Session 3 #8 fix — explicit disambiguation. Polyfill default
  // for `PlainDate.toZonedDateTime({ plainTime: undefined })` is
  // 'compatible'; making it explicit guards against future zones with
  // non-midnight DST gaps (Casey, hypothetical Lord_Howe variants)
  // shifting day-start away from 00:00.
  const dayStart = Temporal.PlainDateTime.from({
    year: day.year, month: day.month, day: day.day, hour: 0, minute: 0,
  }).toZonedDateTime(timezone, { disambiguation: 'compatible' });
  return {
    startNs: dayStart.epochNanoseconds,
    endNs: dayStart.add({ days: 1 }).epochNanoseconds,
  };
}

function projectToDayMinute(
  at: Temporal.ZonedDateTime,
  bounds: DayBounds,
  timezone: string,
): number {
  const ns = at.epochNanoseconds;
  if (ns < bounds.startNs) return -1;
  if (ns >= bounds.endNs) return 24 * 60 + 1;

  const zdt = at.withTimeZone(timezone);
  return zdt.hour * 60 + zdt.minute + zdt.second / 60;
}
