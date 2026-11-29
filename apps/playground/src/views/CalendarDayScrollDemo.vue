<script setup lang="ts">
/**
 * `builder.dayScroll` demo — two days of an hour grid that scroll
 * sideways and settle on the start of a day, as amZettel shows them on
 * a phone: `dayMode('multiDay')` with two columns, `eventDrag(false)`,
 * four events a day for four months. Every hook logs a line into
 * `[data-testid=log]`. Used by `e2e/calendar-day-scroll.spec.ts`.
 */

import { ref } from 'vue';
import { CoarCalendar, Temporal, useCalendar, type CalendarEvent } from '@cocoar/vue-calendar';

const ZONE = 'Europe/Vienna';
const START = Temporal.PlainDate.from('2026-10-19');

const events: CalendarEvent[] = [];
for (let d = -60; d < 60; d++) {
  const day = START.add({ days: d });
  const slots: Array<[string, string]> = [
    ['08:00', '09:30'],
    ['10:00', '11:00'],
    ['13:00', '14:30'],
    ['16:00', '17:00'],
  ];
  slots.forEach(([from, to], k) => {
    events.push({
      id: `${day}-${k}`,
      start: Temporal.ZonedDateTime.from(`${day}T${from}[${ZONE}]`),
      end: Temporal.ZonedDateTime.from(`${day}T${to}[${ZONE}]`),
      meta: { title: `${day.day}.${day.month}. #${k + 1}` },
    });
  });
}

const log = ref<string[]>([]);
function pushLog(line: string): void {
  log.value.unshift(line);
  if (log.value.length > 14) log.value.length = 14;
}

const { builder } = useCalendar();
builder
  .events(ref(events))
  .timezone(ZONE)
  .locale('de-AT')
  .firstDayOfWeek(1)
  .view('day')
  .dayMode('multiDay')
  .timeGridRange({ anchor: 'cursor', span: 2, filter: 'all', step: 2 })
  .timeRange({ startMinutes: 7 * 60, endMinutes: 19 * 60 })
  .pixelsPerHour(48)
  .date(START)
  .eventDrag(false)
  .dayScroll(true)
  .onVisibleDaysChange(({ first, last }) => pushLog(`visible: ${first}..${last}`))
  .onEventClick(({ event }) => pushLog(`click: ${(event.meta as { title: string }).title}`))
  .onTimeClick(({ date, time }) => pushLog(`timeClick: ${date} ${time.toString().slice(0, 5)}`))
  .onRangeChange((w) => pushLog(`range: ${w.start}..${w.end}`));

function scrollWeekAhead(): void {
  builder.api.scrollToDate(START.add({ days: 7 }));
}
</script>

<template>
  <div class="page">
    <header class="page__header">
      <h1>Calendar — day scroll</h1>
      <button type="button" data-testid="scroll-week" @click="scrollWeekAhead">+1 week</button>
      <button type="button" data-testid="today" @click="builder.api.goTo(START)">Start</button>
    </header>
    <div class="page__layout">
      <div class="page__calendar" data-testid="calendar">
        <CoarCalendar :builder="builder" />
      </div>
      <ul class="page__log" data-testid="log">
        <li v-for="(line, i) in log" :key="i">{{ line }}</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.page {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
}
.page__header {
  display: flex;
  align-items: center;
  gap: 12px;
}
.page__header h1 {
  margin: 0;
  font-size: 16px;
}
.page__layout {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.page__calendar {
  width: 360px;
  max-width: 100%;
  height: 560px;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  overflow: hidden;
}
.page__log {
  list-style: none;
  padding: 0;
  margin: 0;
  font-family: ui-monospace, monospace;
  font-size: 12px;
}
</style>
