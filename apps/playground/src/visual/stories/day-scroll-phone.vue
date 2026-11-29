<script setup lang="ts">
/**
 * Two days that scroll sideways (`dayScroll`), at rest, on a phone: more days are rendered than fit
 * (a buffer on each side), header, all-day band and columns share one translate, and the hour axis
 * with its corners covers what lies to the left. Events, today and the display zone: ./calendar-events.ts.
 */
import { ref } from 'vue';
import { CoarDayView, useDayView } from '@cocoar/vue-calendar';
import { calendarEvents, displayZone, today } from './calendar-events';

const { builder } = useDayView();
builder
  .events(calendarEvents)
  .date(ref(today))
  .timezone(displayZone)
  .locale('en-US')
  .dayMode('multiDay')
  .timeGridRange({ anchor: 'cursor', span: 2, filter: 'all', step: 2 })
  .timeRange({ startMinutes: 7 * 60, endMinutes: 19 * 60 })
  .pixelsPerHour(54)
  .eventDrag(false)
  .dayScroll(true);
</script>

<template>
  <div style="height: 780px; overflow-y: auto">
    <CoarDayView :builder="builder" />
  </div>
</template>
