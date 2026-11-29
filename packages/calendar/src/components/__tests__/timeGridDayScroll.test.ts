/**
 * `builder.dayScroll` on the time-grid surface.
 *
 * Pins:
 *   - the grid renders the days in view plus a buffer on each side,
 *     starting at the range's first day, without neighbour pages
 *   - loader mode: the grid reads its events through aligned windows of
 *     two chunks and warms the neighbouring ones, and shows the events
 *     of those windows (not only the cursor range's)
 *   - `api.scrollToDate` reaches the grid inside `<CoarCalendar>` and
 *     standalone, and reports the days in view; a new cursor date starts
 *     the days there again
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick, ref } from 'vue';
import { Temporal } from '@js-temporal/polyfill';
import { CalendarBuilder } from '../../builders/calendar-builder';
import CoarDayView from '../CoarDayView.vue';
import CoarCalendar from '../CoarCalendar.vue';
import type { CalendarEvent, ViewWindow } from '../../core';
import { zdt } from '../../__test-utils__/event-fixtures';

const START = Temporal.PlainDate.from('2026-06-15');

const newBuilder = () =>
  CalendarBuilder.create()
    .timezone('Europe/Vienna')
    .locale('de-AT')
    .firstDayOfWeek(1)
    .date(START)
    .view('day')
    .dayMode('multiDay')
    .timeGridRange({ anchor: 'cursor', span: 2, filter: 'all', step: 2 })
    .dayScroll(true);

const headerDates = (w: ReturnType<typeof mount>) =>
  w.findAll('.coar-time-grid-header__cell').map((c) => c.text());

beforeEach(() => {
  // No glide in tests: the days come to rest at once.
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') }));
});
afterEach(() => vi.unstubAllGlobals());

describe('dayScroll surface', () => {
  it('renders the days in view plus a buffer of twice as many on each side', () => {
    const w = mount(CoarDayView, { props: { builder: newBuilder().events(ref([])) } });
    // 2 in view + 4 on each side + 1 for a partly visible day.
    expect(w.findAll('.coar-time-grid-column')).toHaveLength(11);
    expect(w.find('.coar-time-grid--day-scroll').exists()).toBe(true);
    const style = w.find('.coar-time-grid').attributes('style') ?? '';
    // At rest the first day in view sits at the area's edge: 4 of 11 columns to the left.
    expect(style).toContain(`--coar-time-grid-swipe-x: ${(-4 / 11) * 100}%`);
    expect(style).toContain('--coar-i-day-scroll-span: 5.5');
    w.unmount();
  });

  it('loader mode: aligned windows of two chunks, the neighbours warmed, their events shown', async () => {
    const loader = vi.fn(
      async (window: ViewWindow): Promise<CalendarEvent[]> => [
        {
          id: `ev-${window.start}`,
          // The rendered days start 4 days before the cursor (2026-06-11).
          start: zdt('2026-06-12T09:00:00', 'Europe/Vienna'),
          end: zdt('2026-06-12T10:00:00', 'Europe/Vienna'),
          meta: { title: `from ${window.start}` },
        },
      ],
    );
    const w = mount(CoarDayView, { props: { builder: newBuilder().eventsLoader(loader) } });
    const starts = () => loader.mock.calls.map(([win]) => win.start);
    // Chunk -1 covers the rendered days (2026-06-11 … 06-21): it starts 11 days before the anchor.
    await vi.waitFor(() =>
      expect(starts()).toEqual(expect.arrayContaining(['2026-06-04', '2026-05-24', '2026-06-15'])),
    );
    const own = loader.mock.calls.find(([win]) => win.start === '2026-06-04')![0];
    expect(own.end).toBe('2026-06-26');
    await vi.waitFor(() => expect(w.text()).toContain('from 2026-06-04'));
    w.unmount();
  });

  it('api.scrollToDate inside CoarCalendar rests on the day and reports the days in view', async () => {
    const onVisibleDaysChange = vi.fn();
    const b = newBuilder().events(ref([])).onVisibleDaysChange(onVisibleDaysChange);
    const w = mount(CoarCalendar, { props: { builder: b }, attachTo: document.body });
    await nextTick();
    b.api.scrollToDate(Temporal.PlainDate.from('2026-06-22'));
    await nextTick();
    expect(onVisibleDaysChange).toHaveBeenCalledWith({
      first: Temporal.PlainDate.from('2026-06-22'),
      last: Temporal.PlainDate.from('2026-06-23'),
    });
    expect(headerDates(w).join(' ')).toContain('22');
    // The cursor date is not written back.
    expect(b.state.date.value.toString()).toBe('2026-06-15');
    w.unmount();
  });

  it('standalone: api.scrollToDate works without CoarCalendar; a new cursor date starts there', async () => {
    const onVisibleDaysChange = vi.fn();
    const b = newBuilder().events(ref([])).onVisibleDaysChange(onVisibleDaysChange);
    const w = mount(CoarDayView, { props: { builder: b } });
    b.api.scrollToDate(Temporal.PlainDate.from('2026-06-18'));
    await nextTick();
    expect(onVisibleDaysChange).toHaveBeenLastCalledWith({
      first: Temporal.PlainDate.from('2026-06-18'),
      last: Temporal.PlainDate.from('2026-06-19'),
    });
    b.api.goTo(Temporal.PlainDate.from('2026-07-01'));
    await nextTick();
    const style = w.find('.coar-time-grid').attributes('style') ?? '';
    expect(style).toContain(`--coar-time-grid-swipe-x: ${(-4 / 11) * 100}%`);
    // The day at the left edge of the view (the fifth rendered) is the new cursor date.
    const labels = headerDates(w);
    expect(labels[4]).toMatch(/\b1\.\s*Jul/);
    expect(labels[3]).toMatch(/\b30\.\s*Jun/);
    w.unmount();
  });
});
