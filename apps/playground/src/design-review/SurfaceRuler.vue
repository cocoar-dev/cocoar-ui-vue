<script setup lang="ts">
// Control sample of the design guide with real components: ten single-line
// bookings, 22 px text line, 10 px above and below, 4 px joint, compared in the
// same 348 px window that starts at the top edge of the first row.
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import { CoarDataList, CoarTable } from '@cocoar/vue-ui';
import { bookings, formatAmount, ruler } from './surface-flow-data';

const tableBox = useTemplateRef<HTMLElement>('tableBox');
const listBox = useTemplateRef<HTMLElement>('listBox');
const counts = ref<{ table?: number; list?: number }>({});

function count(box: HTMLElement | null) {
  const entries = Array.from(box?.querySelectorAll<HTMLElement>('[data-entry]') ?? []);
  if (!entries.length) return 0;
  const top = entries[0].getBoundingClientRect().top;
  return entries.filter((entry) => entry.getBoundingClientRect().bottom <= top + ruler.window + 0.5)
    .length;
}
let frame = 0;
function measure() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    counts.value = { table: count(tableBox.value), list: count(listBox.value) };
  });
}
const observer = new ResizeObserver(measure);
onMounted(async () => {
  await document.fonts.ready;
  observer.observe(tableBox.value!);
  observer.observe(listBox.value!);
  measure();
});
onBeforeUnmount(() => {
  observer.disconnect();
  cancelAnimationFrame(frame);
});
const style = {
  '--ruler-window': ruler.window + 'px',
  '--ruler-line': ruler.line + 'px',
  '--ruler-pad': ruler.pad + 'px',
  '--ruler-joint': ruler.joint + 'px',
};
</script>

<template>
  <section class="ruler" :style="style" data-ruler>
    <header>
      <h2>Kontrollprobe · {{ ruler.window }} px</h2>
      <p>
        Zehn einzeilige Buchungen, {{ ruler.line }} px Textzeile, {{ ruler.pad }} px oben und unten,
        {{ ruler.joint }} px Fuge. Erwartet: {{ ruler.expected }} vollständig sichtbar. Der
        Ausschnitt beginnt an der Oberkante der ersten Zeile.
      </p>
    </header>
    <div class="probes">
      <div class="probe">
        <h3>
          CoarTable · <span data-ruler-count="table">{{ counts.table ?? '–' }}</span> vollständig
        </h3>
        <div ref="tableBox" class="frame" data-ruler-probe="table">
          <div class="scroll" role="region" tabindex="0" aria-label="Buchungen als Tabelle">
            <CoarTable separated :hover="false" class="ruler-table">
              <thead class="sr-only">
                <tr>
                  <th scope="col">Datum</th>
                  <th scope="col">Buchung</th>
                  <th scope="col">Betrag</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="booking in bookings" :key="booking.id" data-entry>
                  <td>{{ booking.date }}</td>
                  <td class="text" data-label>{{ booking.text }}</td>
                  <td class="text-right">{{ formatAmount(booking.amount) }}</td>
                </tr>
              </tbody>
            </CoarTable>
          </div>
          <div class="window" aria-hidden="true" />
        </div>
      </div>
      <div class="probe">
        <h3>
          CoarDataList · <span data-ruler-count="list">{{ counts.list ?? '–' }}</span> vollständig
        </h3>
        <div ref="listBox" class="frame" data-ruler-probe="list">
          <CoarDataList
            :items="bookings"
            :item-key="(booking) => booking.id"
            :height="ruler.window + 'px'"
            :gap="ruler.joint + 'px'"
            unstyled-items
            aria-label="Buchungen als Liste"
          >
            <template #item="{ item }">
              <div class="row" data-entry>
                <span>{{ item.date }}</span>
                <span class="text" data-label>{{ item.text }}</span>
                <span>{{ formatAmount(item.amount) }}</span>
              </div>
            </template>
          </CoarDataList>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ruler {
  container-type: inline-size;
  font-variant-numeric: tabular-nums;
  margin-top: var(--coar-spacing-l);
}
h2,
h3,
p {
  margin: 0;
}
h2,
h3 {
  font-size: 1rem;
}
header {
  display: grid;
  gap: 6px;
  margin-bottom: var(--coar-spacing-m);
}
header p {
  color: var(--coar-text-neutral-secondary);
}
.probes {
  display: grid;
  gap: var(--coar-spacing-l);
  grid-template-columns: minmax(0, 1fr);
}
@container (min-width: 48rem) {
  .probes {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.probe {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.frame {
  position: relative;
  min-width: 0;
}
/* The 348 px window from the first row's top edge, drawn over the table. */
.window {
  position: absolute;
  inset: 0 0 auto;
  height: var(--ruler-window);
  outline: 1px dashed var(--coar-border-neutral-secondary);
  pointer-events: none;
}
.scroll {
  overflow-x: auto;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
/* Rows, joint, tint and corners come from CoarTable separated; the
   ruler sets its parameters and starts the window at the first row's top edge. */
.ruler .ruler-table {
  --coar-table-row-gap: var(--ruler-joint);
  --coar-table-row-pad-y: var(--ruler-pad);
  margin-top: calc(-1 * var(--ruler-joint));
}
.ruler .ruler-table tbody td {
  padding-inline: var(--coar-spacing-s);
  line-height: var(--ruler-line);
  white-space: nowrap;
}
.ruler-table .text,
.row .text {
  width: 100%;
}
.row {
  box-sizing: border-box;
  display: flex;
  gap: var(--coar-spacing-s);
  padding: var(--ruler-pad) var(--coar-spacing-s);
  line-height: var(--ruler-line);
  white-space: nowrap;
  border-radius: var(--coar-radius-xl);
  background: var(--coar-background-neutral-secondary);
}
.row .text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
