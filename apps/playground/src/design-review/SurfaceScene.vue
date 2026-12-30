<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, useTemplateRef, watch } from 'vue';
import { measureSurface, type SurfaceMeasure } from './surface-measure';
import {
  CoarButton,
  CoarCard,
  CoarCheckbox,
  CoarDataList,
  CoarFormField,
  CoarProgressBar,
  CoarSelect,
  CoarSwitch,
  CoarTable,
  CoarTag,
  CoarTextInput,
} from '@cocoar/vue-ui';
import SurfaceOrderWorkspace from './SurfaceOrderWorkspace.vue';
import {
  metrics,
  orders,
  probeMetrics,
  production,
  type OrderContext,
  type Probe,
  type ReviewData,
  type Scene,
} from './surface-data';

const props = defineProps<{
  scene: Scene;
  probe?: Probe;
  readingId?: string;
  subset?: string;
  context: OrderContext;
  layout: 'list' | 'grid';
  separated: boolean;
  inset: boolean;
  gap: string;
  pad: string;
  referenceAnchor?: number;
}>();
const emit = defineEmits<{ measured: [SurfaceMeasure] }>();
const data = defineModel<ReviewData>({ required: true });
const shifts = [
  { label: 'Frühschicht', value: 'early' },
  { label: 'Spätschicht', value: 'late' },
];
const single = computed(() => props.probe === 'single');
const readings = computed(() => {
  if (single.value) return probeMetrics.filter((reading) => reading.id === props.readingId);
  if (props.subset === 'production') return production;
  return props.probe ? probeMetrics : metrics;
});
const itemKey = (order: (typeof orders)[number]) => order.id;

const root = useTemplateRef<HTMLElement>('root');
const table = useTemplateRef<HTMLElement>('table');
const list = useTemplateRef<{
  scrollToKey(key: number, align: 'start' | 'center'): void;
  focusKey(key: number): void;
  scrollToIndex(index: number): void;
}>('list');
const gap = computed(() => (props.separated ? 'var(--coar-spacing-' + props.gap + ')' : '0px'));
const indent = computed(() => (props.inset ? 'var(--coar-spacing-' + props.pad + ')' : '0px'));
const customItems = computed(() => props.separated || props.inset);
let frame = 0;
let restoreFrame = 0;
let anchor = 1;
let width = 0;
let ready = false;
let restoring = false;

function contentWidth(element: HTMLElement) {
  const { paddingLeft, paddingRight } = getComputedStyle(element);
  return element.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
}

function measure() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!root.value || !ready) return;
    if (restoring) return;
    // Resized, but the observer has not reported it yet: its restore needs the
    // record that was visible before.
    if (width && contentWidth(root.value) !== width) return;
    const result = measureSurface(table.value ?? root.value);
    if (result.anchor) anchor = result.anchor;
    emit('measured', result);
  });
}

// Keep the visible record, not a pixel offset, when grid columns or gaps change.
// A change during a restore starts it again: it moves the record once more.
function restore() {
  if (!list.value) return;
  cancelAnimationFrame(restoreFrame);
  restoring = true;
  // The virtualizer resolves column count first, then measures wrapped rows.
  const align = () =>
    list.value?.scrollToKey(anchor, data.value.selected.includes(anchor) ? 'center' : 'start');
  restoreFrame = requestAnimationFrame(() => {
    align();
    restoreFrame = requestAnimationFrame(() => {
      align();
      restoring = false;
      measure();
    });
  });
}
watch(
  [() => props.layout, () => props.separated, () => props.inset, () => props.gap, () => props.pad],
  restore,
);
watch(
  () => props.referenceAnchor,
  (key) => {
    if (key !== undefined) {
      anchor = key;
      restore();
    }
  },
);
watch(
  () => data.value.search,
  (search) => {
    if (search) {
      list.value?.scrollToIndex(0);
      return;
    }
    if (data.value.selected.length) {
      anchor = Number(data.value.selected[0]);
      list.value?.focusKey(anchor);
    } else anchor = 1;
    restore();
  },
);
// Filtering can change the rows without resizing the surrounding dashboard.
watch([() => data.value.orderSearch, () => data.value.orderStatus], measure);
watch(
  () => props.scene,
  (scene) => {
    if (scene !== 'cards') return;
    list.value?.focusKey(anchor);
    restore();
  },
  { flush: 'post' },
);
watch(data, () => {
  anchor = 1;
  list.value?.focusKey(anchor);
  restore();
});
const observer = new ResizeObserver(() => {
  const next = contentWidth(root.value!);
  if (width && next !== width) restore();
  width = next;
  measure();
});
onMounted(async () => {
  observer.observe(root.value!);
  await document.fonts.ready;
  ready = true;
  if (root.value) measure();
});
onUpdated(measure);
onBeforeUnmount(() => {
  observer.disconnect();
  cancelAnimationFrame(frame);
  cancelAnimationFrame(restoreFrame);
});
</script>

<template>
  <div
    ref="root"
    class="sample"
    :data-scene="scene"
    :class="{ separated, inset }"
    :style="{ '--joint': gap, '--indent': indent }"
    @scroll.capture="measure"
  >
    <section v-if="scene === 'metrics'" :class="{ group: !single }">
      <header v-if="!single">
        <h2>Rösterei · Tagesbilanz</h2>
        <CoarTag variant="warning">1 Freigabe</CoarTag>
      </header>
      <component
        :is="probe ? 'div' : CoarCard"
        v-bind="probe ? {} : { padding: 'none' }"
        :class="{ sheet: !single }"
      >
        <dl :class="{ tiles: !single, readings: probe }">
          <div
            v-for="reading in readings"
            :key="reading.id"
            :class="{ entry: !single }"
            :data-reading="reading.id"
            data-entry
          >
            <dt data-label>{{ reading.label }}</dt>
            <dd>
              <span v-if="reading.text !== null" class="amount">{{ reading.text }}</span>
              <template v-else>–<small> nicht erfasst</small></template>
              <small v-if="probe && reading.comparison" class="comparison">{{
                ' ' + reading.comparison
              }}</small>
            </dd>
          </div>
        </dl>
        <div v-if="!single" class="progress">
          <CoarProgressBar label="Tagesziel" :value="30" show-value />
        </div>
      </component>
    </section>

    <SurfaceOrderWorkspace
      v-else-if="scene === 'table'"
      v-slot="{ rows, detail, open }"
      v-model="data"
      :context="context"
    >
      <section ref="table" class="group" data-order-table>
        <header>
          <h2>Auftragsbuch</h2>
          <span>{{ Object.values(data.checked).filter(Boolean).length }} ausgewählt</span>
        </header>
        <div class="sheet scroll" tabindex="0" role="region" aria-label="Auftragstabelle">
          <CoarTable variant="plain" :separated="separated" class="orders">
            <caption>
              Röstaufträge · 12. bis 16. Dezember
            </caption>
            <thead>
              <tr>
                <th scope="col">Auswahl</th>
                <th scope="col">Auftraggeber</th>
                <th scope="col">Termin</th>
                <th scope="col">Status</th>
                <th scope="col" class="text-right">Betrag</th>
                <th scope="col">Aktion</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="order in rows"
                :key="order.id"
                data-entry
                :class="{ inspected: context === 'review' && detail?.id === order.id }"
              >
                <td><CoarCheckbox v-model="data.checked[order.id]" :label="order.number" /></td>
                <td>
                  <span data-label>{{ order.customer }}</span>
                </td>
                <td class="nowrap">{{ order.date }}</td>
                <td class="nowrap">{{ order.status }}</td>
                <td class="text-right nowrap">{{ order.price }}</td>
                <td>
                  <CoarButton
                    :variant="
                      context === 'review' && detail?.id === order.id ? 'primary' : 'secondary'
                    "
                    :aria-label="'Details ' + order.number"
                    :data-order-action="order.id"
                    :aria-expanded="context === 'review' ? undefined : detail?.id === order.id"
                    :aria-pressed="context === 'review' ? detail?.id === order.id : undefined"
                    @click="open(order.id)"
                    >Details</CoarButton
                  >
                </td>
              </tr>
            </tbody>
          </CoarTable>
        </div>
      </section>
    </SurfaceOrderWorkspace>

    <section v-else-if="scene === 'cards'" class="group">
      <header><h2>Röstaufträge · Vorschau</h2></header>
      <div class="tiles preview">
        <CoarCard v-for="order in orders.slice(0, 3)" :key="order.id" padding="s" class="entry">
          <b>{{ order.number }} · {{ order.customer }}</b>
          <p>{{ order.date }} · {{ order.status }}</p>
        </CoarCard>
      </div>
      <header>
        <h2>Alle {{ orders.length }} Aufträge</h2>
        <span>{{
          data.selected.length
            ? 'Auswahl: ' + orders[Number(data.selected[0]) - 1].number
            : 'Keine Auswahl'
        }}</span>
      </header>
      <div class="sheet collection">
        <CoarDataList
          ref="list"
          v-model:selected="data.selected"
          v-model:search="data.search"
          :items="orders"
          :item-key="itemKey"
          selection="single"
          :layout="layout"
          tile-min-width="14rem"
          :gap="customItems ? gap : layout === 'grid' ? 'var(--coar-spacing-s)' : 0"
          :tile-cards="layout === 'grid' && !customItems"
          :unstyled-items="customItems"
          height="18rem"
          aria-label="Röstaufträge"
          show-search
          :search-by="['number', 'customer']"
          search-placeholder="Auftrag suchen"
          empty-text="Keine Treffer"
        >
          <template #item="{ item, selected, focused }">
            <div class="order" :class="{ selected, focused }" :data-order="item.id" data-entry>
              <b data-label>{{ item.number }} · {{ item.customer }}</b>
              <p>{{ item.date }} · {{ item.status }} · {{ item.price }}</p>
            </div>
          </template>
        </CoarDataList>
      </div>
    </section>

    <template v-else>
      <section class="group">
        <header><h2>Schichtübergabe</h2></header>
        <div class="sheet">
          <div class="setting entry" data-entry>
            <p data-label>Bei einer ausstehenden Freigabe die nächste Schicht informieren.</p>
            <CoarSwitch v-model="data.notify" label="Benachrichtigen" />
          </div>
          <div class="setting entry" data-entry>
            <p data-label>Die gewählte Schicht übernimmt die offenen Röstungen.</p>
            <CoarFormField label="Übergabe an"
              ><CoarSelect v-model="data.shift" :options="shifts"
            /></CoarFormField>
          </div>
          <div class="setting entry" data-entry>
            <p data-label>Die Notiz steht auf dem nächsten Arbeitsblatt.</p>
            <CoarFormField label="Notiz"
              ><CoarTextInput v-model="data.note" :rows="3"
            /></CoarFormField>
          </div>
        </div>
      </section>
      <section class="group">
        <header><h2>Qualitätsprüfung</h2></header>
        <div class="sheet">
          <div class="setting entry" data-entry>
            <p data-label>Abweichungen müssen vor der Freigabe begründet werden.</p>
            <CoarFormField
              label="Begründung"
              required
              :error="data.correction.trim() ? '' : 'Bitte Abweichung erklären.'"
              ><CoarTextInput v-model="data.correction" :rows="3"
            /></CoarFormField>
          </div>
          <div class="setting entry" data-entry>
            <p data-label>Die Prüfstelle wird zentral zugewiesen.</p>
            <CoarFormField label="Prüfstelle"
              ><CoarTextInput model-value="Labor Nord" readonly
            /></CoarFormField>
          </div>
          <div class="setting entry" data-entry>
            <p data-label>Nur die Schichtleitung kann die Sperre aufheben.</p>
            <CoarSwitch disabled label="Freigabe erteilen" />
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.sample {
  container-type: inline-size;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
}
.group + .group {
  margin-top: var(--coar-spacing-m);
}
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--coar-spacing-s);
  padding-block: var(--coar-spacing-s);
}
h2,
p,
dl,
dd {
  margin: 0;
}
h2 {
  font-size: 1rem;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.preview {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--coar-spacing-s);
}
dl .entry,
.progress,
.setting {
  padding: var(--coar-spacing-m);
}
dl .entry {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
dt,
.order p,
.preview p {
  color: var(--coar-text-neutral-secondary);
}
dd {
  font-size: 1.5rem;
  font-weight: 600;
}
small {
  font-size: var(--coar-ui-font-size);
  font-weight: 400;
}
.readings .amount {
  white-space: nowrap;
}
.readings .entry {
  gap: var(--coar-spacing-xs);
}
/* Align values even when a neighbour has no comparable reading. */
.readings .entry dd {
  min-block-size: calc(1lh + 1.5 * var(--coar-ui-font-size));
}
.comparison {
  display: block;
  color: var(--coar-text-neutral-secondary);
}
.scroll {
  overflow-x: auto;
}
.orders {
  min-width: 48rem;
}
.orders td {
  vertical-align: middle;
}
.orders td:first-child {
  white-space: nowrap;
}
.orders .inspected td:first-child {
  box-shadow: inset 3px 0 var(--coar-border-accent-primary);
}
caption {
  text-align: left;
  padding: var(--coar-spacing-s);
}
.setting {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: var(--coar-spacing-s);
}
@container (max-width: 56rem) {
  .tiles {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container (max-width: 36rem) {
  .tiles:not(.readings),
  .setting {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* A pair of reading columns still fits in a split card at 16rem each. */
@container (max-width: 32rem) {
  .readings.tiles {
    grid-template-columns: minmax(0, 1fr);
  }
}

.sample {
  --paper: var(--coar-background-neutral-primary);
  --coar-data-list-surface: var(--paper);
  --tint: var(--coar-background-neutral-secondary);
  --rule: var(--coar-border-neutral-tertiary);
  --curve: var(--coar-radius-xl);
  --outer: calc(var(--curve) + var(--indent));
  color: var(--coar-text-neutral-primary);
  background: var(--paper);
}
.group {
  padding: var(--indent);
  border-radius: var(--outer);
}
.inset .group {
  background: var(--coar-background-neutral-tertiary);
}
.inset header {
  padding-inline: var(--coar-spacing-s);
}
.inset .sheet,
.inset .preview {
  border-radius: var(--curve);
}
.inset .preview,
:is(.inset, .separated) .sheet {
  border-color: transparent;
  background: var(--paper);
}
.inset:not(.separated) .entry {
  background: transparent;
  border-color: transparent;
  border-radius: 0;
  box-shadow: inset 0 -1px var(--rule);
}
.inset:not(.separated) .tiles {
  gap: 0;
}
.inset:not(.separated) .tiles .entry {
  box-shadow: inset -1px -1px var(--rule);
}
.inset:not(.separated) .setting:last-child {
  box-shadow: none;
}
.separated .tiles,
.separated[data-scene='settings'] .sheet {
  display: grid;
  gap: var(--joint);
}
.separated .entry,
.separated .order {
  background: var(--tint);
  border-color: transparent;
  border-radius: var(--curve);
}
.separated dl .entry,
.separated .setting {
  padding-block: calc(var(--coar-spacing-m) - var(--joint) / 2);
}
.separated .preview .entry {
  padding-block: calc(var(--coar-spacing-s) - var(--joint) / 2);
}
/* Rows, joint, tint and hover come from CoarTable separated; the probe only sets its parameters. */
.separated .orders {
  --coar-table-row-gap: var(--joint);
  --coar-table-row-pad-y: calc(var(--coar-spacing-s) - var(--joint) / 2);
  --coar-table-row-radius: var(--curve);
}
:is(.inset, .separated) .order {
  padding: calc(var(--coar-spacing-s) - var(--joint) / 2) var(--coar-spacing-s);
  box-sizing: border-box;
  min-height: var(--coar-interactive-row-height);
  height: 100%;
}
.inset:not(.separated) .order {
  box-shadow: inset 0 -1px var(--rule);
}
.inset .collection {
  padding: var(--coar-spacing-xs);
}
@media (hover: hover) {
  :is(.inset, .separated) .order:hover {
    background: var(--coar-background-neutral-tertiary);
  }
}
:is(.inset, .separated) .order.selected {
  background: var(--coar-background-accent-tertiary);
  color: var(--coar-text-accent-primary);
}
:is(.inset, .separated) .order.focused {
  outline: 2px solid var(--coar-focus-color);
  outline-offset: -2px;
}
</style>
