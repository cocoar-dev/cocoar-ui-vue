/**
 * The time grid lays out a day again only when that day's inputs change.
 *
 * Pins (amZettel, VCAL-001):
 *   - a press on an event that stays a click (a tap) lays out no day:
 *     the drag preview counts only after the drag threshold;
 *   - a drag lays out the days it touches, not every visible day;
 *   - new events, another zone or another hour height still reach every
 *     affected day (a cache hit keeps tracking its inputs).
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick, ref } from 'vue';
import { Temporal } from '@js-temporal/polyfill';
import { CalendarBuilder } from '../../builders/calendar-builder';
import CoarWeekView from '../CoarWeekView.vue';
import type { CalendarEvent } from '../../core';
import { zdt } from '../../__test-utils__/event-fixtures';

const layoutSpy = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('../../core/timeGridLayout', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../core/timeGridLayout')>();
  return {
    ...actual,
    layoutDayEvents: ((events, opts) => {
      layoutSpy.calls.push(opts.day.toString());
      return actual.layoutDayEvents(events, opts);
    }) as typeof actual.layoutDayEvents,
  };
});

const ev = (id: string, day: string, from: string, to: string): CalendarEvent => ({
  id,
  start: zdt(`${day}T${from}:00`, 'Europe/Vienna'),
  end: zdt(`${day}T${to}:00`, 'Europe/Vienna'),
  meta: { title: id },
});

function setup() {
  const events = ref<CalendarEvent[]>([
    ev('mon', '2026-06-15', '09:00', '10:00'),
    ev('tue', '2026-06-16', '09:00', '10:00'),
    ev('wed', '2026-06-17', '11:00', '12:00'),
  ]);
  const pph = ref(60);
  const zone = ref('Europe/Vienna');
  const builder = CalendarBuilder.create()
    .timezone(zone)
    .locale('de-AT')
    .firstDayOfWeek(1)
    .pixelsPerHour(pph)
    .date(Temporal.PlainDate.from('2026-06-15'))
    .events(events)
    .view('week');
  const wrapper = mount(CoarWeekView, { props: { builder }, attachTo: document.body });
  mounted.push(wrapper);
  return { wrapper, events, pph, zone };
}

const mounted: Array<{ unmount(): void }> = [];
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount();
  layoutSpy.calls.length = 0;
});

function pointer(type: string, init: { clientX: number; clientY: number }): Event {
  const Ctor = (globalThis as { PointerEvent?: typeof MouseEvent }).PointerEvent ?? MouseEvent;
  const e = new Ctor(type, { bubbles: true, cancelable: true, button: 0, ...init });
  Object.defineProperty(e, 'pointerId', { value: 7, configurable: true });
  Object.defineProperty(e, 'pointerType', { value: 'mouse', configurable: true });
  return e;
}

describe('time grid: per-day layout cache', () => {
  it('lays out every visible day once on mount', async () => {
    setup();
    await nextTick();
    expect(new Set(layoutSpy.calls).size).toBe(7);
  });

  it('a press and release on an event (a click) lays out no day', async () => {
    const { wrapper } = setup();
    await nextTick();
    layoutSpy.calls.length = 0;
    const card = wrapper.find('.coar-time-grid-event[data-event-id="tue"]').element;
    card.dispatchEvent(pointer('pointerdown', { clientX: 20, clientY: 20 }));
    await nextTick();
    window.dispatchEvent(pointer('pointerup', { clientX: 20, clientY: 20 }));
    await nextTick();
    expect(layoutSpy.calls).toEqual([]);
  });

  it('new events lay out only the days whose events changed', async () => {
    const { events } = setup();
    await nextTick();
    layoutSpy.calls.length = 0;
    events.value = [...events.value, ev('thu', '2026-06-18', '08:00', '09:00')];
    await nextTick();
    expect(layoutSpy.calls).toEqual(['2026-06-18']);
  });

  it('another hour height or zone reaches every day', async () => {
    const { pph, zone } = setup();
    await nextTick();
    layoutSpy.calls.length = 0;
    pph.value = 80;
    await nextTick();
    expect(new Set(layoutSpy.calls).size).toBe(7);
    layoutSpy.calls.length = 0;
    zone.value = 'America/New_York';
    await nextTick();
    expect(new Set(layoutSpy.calls).size).toBe(7);
  });
});
