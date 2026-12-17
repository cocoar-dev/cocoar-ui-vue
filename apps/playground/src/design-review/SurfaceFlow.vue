<script setup lang="ts">
// One complete task with real components: search, filter and sort, scroll to an
// order, select it, open its detail page, fail to save, correct, save and return.
// The app owns all state (FlowState). The detail page covers the list page, which
// stays mounted, hidden and inert: the browser keeps its scroll offsets, and the
// list keeps its measured rows, so the return lands on the same pixel.
import { computed, nextTick, onMounted, useId, useTemplateRef, watch } from 'vue';
import {
  CoarButton,
  CoarDataList,
  CoarFormField,
  CoarNumberInput,
  CoarSelect,
  CoarTable,
  CoarTextInput,
} from '@cocoar/vue-ui';
import {
  flowSorts,
  flowStates,
  formatAmount,
  formatDue,
  quantityError,
  visibleOrders,
  type FlowOrder,
  type FlowSort,
  type FlowState,
} from './surface-flow-data';

const props = defineProps<{ view: 'table' | 'list' }>();
const state = defineModel<FlowState>({ required: true });

const statusOptions = ['Alle', ...flowStates].map((value) => ({ value, label: value }));
const sortOptions = flowSorts.map((sort) => ({ ...sort }));
const editStates = flowStates.map((value) => ({ value, label: value }));
const quantityId = useId();

const rows = computed(() => visibleOrders(state.value.orders, state.value));
const filtered = computed(
  () => state.value.search !== '' || (state.value.status !== null && state.value.status !== 'Alle'),
);
const editing = computed(() =>
  state.value.orders.find((order) => order.id === state.value.editing),
);
// The parked list page keeps the view the detail was opened from until it closes,
// so view changes during the detail cannot rebuild it and lose its offsets.
const shown = computed(() =>
  state.value.editing !== null && state.value.openedIn ? state.value.openedIn : props.view,
);
const errors = computed(() => ({
  quantity: state.value.attempted ? quantityError(state.value.draft?.quantity) : '',
}));

const scroller = useTemplateRef<HTMLElement>('scroller');
const heading = useTemplateRef<HTMLElement>('heading');
const detailHeading = useTemplateRef<HTMLElement>('detailHeading');
const openButton = useTemplateRef<{ $el: HTMLElement }>('openButton');
const root = useTemplateRef<HTMLElement>('root');
const list = useTemplateRef<{
  scrollToKey(key: number, align?: 'auto' | 'start' | 'center' | 'end'): void;
  focusKey(key: number): void;
}>('list');

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

function clearFilters() {
  state.value.search = '';
  state.value.status = 'Alle';
}

function select(id: number) {
  state.value.selected = id;
}

function selectedKeys() {
  return state.value.selected === null ? [] : [state.value.selected];
}
function onListSelected(keys: (string | number)[]) {
  state.value.selected = keys.length ? Number(keys[0]) : null;
}

async function open(id: number, trigger: 'row' | 'list' | 'open') {
  const order = state.value.orders.find((item) => item.id === id);
  if (!order) return;
  state.value.selected = id;
  state.value.trigger = trigger;
  state.value.openedIn = props.view;
  state.value.editing = id;
  state.value.draft = { quantity: order.quantity, status: order.status, note: order.note };
  state.value.attempted = false;
  state.value.message = '';
  await nextTick();
  detailHeading.value?.focus();
}

function close(message = '') {
  state.value.editing = null;
  state.value.draft = null;
  state.value.attempted = false;
  state.value.message = message;
}

async function save() {
  const order = editing.value;
  const draft = state.value.draft;
  if (!order || !draft) return;
  state.value.attempted = true;
  if (errors.value.quantity) {
    // The form decides when to validate and moves focus to the first invalid field.
    await nextTick();
    document.getElementById(quantityId)?.focus();
    return;
  }
  Object.assign(order, { quantity: draft.quantity!, status: draft.status, note: draft.note });
  close(order.number + ' gespeichert.');
}

const rowAction = (id: number) =>
  scroller.value?.querySelector<HTMLElement>('[data-row-action="' + id + '"]');
// No public focus() on CoarDataList: the listbox is found by its role.
const listbox = () => root.value?.querySelector<HTMLElement>('[role=listbox]');

/**
 * Make an order visible in a view it was not opened in. The table window belongs
 * to the app: centre the row and bring its action into view horizontally. The
 * list scrolls by key once it has measured its rows.
 */
async function reveal(id: number) {
  if (props.view === 'table') {
    const window = scroller.value;
    const row = window?.querySelector<HTMLElement>('[data-order="' + id + '"]');
    const action = rowAction(id);
    if (!window || !row || !action) return;
    const box = window.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    window.scrollTop += rect.top - box.top - (box.height - rect.height) / 2;
    const button = action.getBoundingClientRect();
    if (button.right > box.right) window.scrollLeft += button.right - box.right;
    if (button.left < box.left) window.scrollLeft -= box.left - button.left;
    return;
  }
  await frame();
  await frame();
  list.value?.scrollToKey(id, 'center');
}

/**
 * Back on the list: filter, search, sort and both scroll offsets never left the
 * page. Only a view changed while the detail was open needs to reveal the order.
 * Then focus goes back once, without a second jump; without the order (it left
 * the filter) it goes to the heading, and no neighbour is selected.
 */
async function restore(after: 'return' | 'view') {
  await nextTick();
  const id = state.value.selected;
  const present = id !== null && rows.value.some((order) => order.id === id);
  if (present && (after === 'view' || state.value.openedIn !== props.view)) await reveal(id!);
  if (after === 'view') {
    // Put the list's focus marker on the selection; DOM focus stays where it is.
    if (present && props.view === 'list') list.value?.focusKey(id!);
    return;
  }
  if (!present) heading.value?.focus();
  else if (props.view === 'table') rowAction(id!)?.focus({ preventScroll: true });
  else if (state.value.trigger === 'open' && state.value.openedIn === 'list')
    openButton.value?.$el.focus({ preventScroll: true });
  else {
    listbox()?.focus({ preventScroll: true });
    list.value?.focusKey(id!);
  }
}

watch(
  () => state.value.editing,
  (id, previous) => {
    if (id === null && previous !== null) restore('return');
  },
);
// While the detail is open the parked page keeps its view (`shown`); the new view is revealed on return.
watch(
  () => props.view,
  () => {
    if (state.value.editing === null) restore('view');
  },
);
onMounted(() => {
  if (state.value.editing === null && state.value.selected !== null) restore('view');
});

const changeSort = (value: FlowSort | null) => (state.value.sort = value ?? 'number');
const label = (order: FlowOrder) => order.number + ' · ' + order.customer;
</script>

<template>
  <section ref="root" class="flow" :data-view="view" data-flow>
    <div
      class="list-page"
      :class="{ parked: editing }"
      :inert="editing ? true : undefined"
      data-list-page
    >
      <header class="bar">
        <h2 ref="heading" tabindex="-1">Druckaufträge</h2>
        <span data-count>{{ rows.length }} von {{ state.orders.length }}</span>
      </header>
      <div class="filters">
        <CoarFormField label="Suchen">
          <CoarTextInput
            v-model="state.search"
            placeholder="Nummer, Auftraggeber oder Produkt"
            clearable
            autocomplete="off"
          />
        </CoarFormField>
        <CoarFormField label="Status">
          <CoarSelect v-model="state.status" :options="statusOptions" />
        </CoarFormField>
        <CoarFormField label="Sortierung">
          <CoarSelect
            :model-value="state.sort"
            :options="sortOptions"
            @update:model-value="changeSort"
          />
        </CoarFormField>
        <CoarButton variant="ghost" :disabled="!filtered" @click="clearFilters"
          >Filter löschen</CoarButton
        >
      </div>
      <p class="message" role="status">{{ state.message }}</p>

      <div
        v-if="shown === 'table'"
        ref="scroller"
        class="window"
        tabindex="0"
        role="region"
        aria-label="Auftragstabelle"
        data-window
      >
        <CoarTable separated class="calm-table">
          <caption class="sr-only">
            Druckaufträge, gefiltert und sortiert
          </caption>
          <thead>
            <tr>
              <th scope="col">Auftrag</th>
              <th scope="col">Auftraggeber</th>
              <th scope="col">Produkt</th>
              <th scope="col">Termin</th>
              <th scope="col">Status</th>
              <th scope="col" class="text-right">Menge</th>
              <th scope="col" class="text-right">Betrag</th>
              <th scope="col"><span class="sr-only">Aktion</span></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="order in rows"
              :key="order.id"
              :data-order="order.id"
              :data-selected="state.selected === order.id"
              data-entry
            >
              <td class="nowrap">
                <button
                  type="button"
                  class="pick"
                  :aria-pressed="state.selected === order.id"
                  @click="select(order.id)"
                >
                  <span aria-hidden="true" class="mark">{{
                    state.selected === order.id ? '●' : '○'
                  }}</span>
                  {{ order.number }}
                </button>
              </td>
              <td>
                <span data-label>{{ order.customer }}</span>
              </td>
              <td>{{ order.product }}</td>
              <td class="nowrap">{{ formatDue(order.due) }}</td>
              <td class="nowrap">{{ order.status }}</td>
              <td class="text-right nowrap">{{ order.quantity }} Stk.</td>
              <td class="text-right nowrap">{{ formatAmount(order.amount) }}</td>
              <td class="nowrap">
                <CoarButton
                  variant="secondary"
                  size="s"
                  :data-row-action="order.id"
                  :aria-label="order.number + ' bearbeiten'"
                  @click="open(order.id, 'row')"
                  >Bearbeiten</CoarButton
                >
              </td>
            </tr>
          </tbody>
        </CoarTable>
        <p v-if="!rows.length" class="empty">Keine passenden Aufträge.</p>
      </div>

      <template v-else>
        <CoarDataList
          ref="list"
          class="calm-list"
          :items="rows"
          :item-key="(order: FlowOrder) => order.id"
          :selected="selectedKeys()"
          selection="single"
          height="22rem"
          gap="4px"
          separated
          aria-label="Druckaufträge"
          empty-text="Keine passenden Aufträge."
          @update:selected="onListSelected"
          @item-activate="open(Number($event.itemKey), 'list')"
        >
          <template #item="{ item, selected, focused }">
            <!-- The state classes only mirror the slot props for the probe's tests. -->
            <div :class="{ selected, focused }" :data-order="item.id" data-entry>
              <div class="line">
                <b data-label>{{ label(item) }}</b>
                <span class="amount">{{ formatAmount(item.amount) }}</span>
              </div>
              <div class="line secondary">
                <span>{{ item.product }}</span>
                <span>{{ item.quantity }} Stk.</span>
              </div>
              <div class="line secondary">
                <span>{{ formatDue(item.due) }} · {{ item.status }}</span>
                <span v-if="selected" class="badge">Ausgewählt</span>
              </div>
            </div>
          </template>
        </CoarDataList>
        <div class="actions">
          <CoarButton
            ref="openButton"
            variant="secondary"
            :disabled="state.selected === null || !rows.some((o) => o.id === state.selected)"
            @click="open(state.selected!, 'open')"
            >Ausgewählten Auftrag bearbeiten</CoarButton
          >
        </div>
      </template>
    </div>

    <div v-if="editing" class="detail-page" data-detail-page>
      <header class="bar">
        <h2 ref="detailHeading" tabindex="-1">{{ editing.number }} bearbeiten</h2>
        <CoarButton variant="ghost" icon-start="arrow-left" @click="close()"
          >Zurück zur Liste</CoarButton
        >
      </header>
      <div class="detail">
        <aside class="source" aria-label="Auftragsschein">
          <h3>Auftragsschein</h3>
          <dl>
            <div>
              <dt>Auftraggeber</dt>
              <dd>{{ editing.customer }}</dd>
            </div>
            <div>
              <dt>Produkt</dt>
              <dd>{{ editing.product }}</dd>
            </div>
            <div>
              <dt>Termin</dt>
              <dd>{{ formatDue(editing.due) }}</dd>
            </div>
            <div>
              <dt>Bestellt</dt>
              <dd>{{ editing.quantity }} Stk.</dd>
            </div>
            <div>
              <dt>Betrag</dt>
              <dd>{{ formatAmount(editing.amount) }}</dd>
            </div>
          </dl>
        </aside>
        <form class="form" novalidate @submit.prevent="save">
          <h3>Lieferung</h3>
          <CoarFormField
            :id="quantityId"
            label="Menge"
            required
            hint="1 bis 500 Stück"
            :error="errors.quantity"
            status-trigger="click"
          >
            <CoarNumberInput v-model="state.draft!.quantity" :decimals="0" suffix=" Stk." />
          </CoarFormField>
          <CoarFormField label="Status">
            <CoarSelect v-model="state.draft!.status" :options="editStates" />
          </CoarFormField>
          <CoarFormField label="Hinweis für die Auslieferung">
            <CoarTextInput v-model="state.draft!.note" :rows="3" />
          </CoarFormField>
          <div class="footer">
            <CoarButton variant="secondary" @click="close()">Abbrechen</CoarButton>
            <CoarButton variant="primary" type="submit">Speichern</CoarButton>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.flow {
  position: relative;
  /* The parked list page may be taller than the detail; it must not add page scroll. */
  overflow: clip;
  overflow-clip-margin: var(--coar-spacing-s);
  container-type: inline-size;
  font-variant-numeric: tabular-nums;
  color: var(--coar-text-neutral-primary);
}
h2,
h3,
p,
dl,
dd {
  margin: 0;
}
h2 {
  font-size: 1.15rem;
}
h3 {
  font-size: 1rem;
  margin-bottom: 6px;
}
h2:focus-visible {
  outline: 2px solid var(--coar-focus-color);
  outline-offset: 2px;
}
.bar,
.filters,
.footer,
.actions,
.line {
  display: flex;
  flex-wrap: wrap;
  gap: var(--coar-spacing-s);
  align-items: center;
}
.bar {
  justify-content: space-between;
  padding-block: var(--coar-spacing-s);
}
.bar span,
.secondary,
dt {
  color: var(--coar-text-neutral-secondary);
}
.filters {
  align-items: end;
}
.filters > :first-child {
  flex: 1 1 14rem;
  min-width: 0;
}
.filters > :nth-child(2),
.filters > :nth-child(3) {
  flex: 0 1 12rem;
  min-width: 0;
}
/* Parked while the detail is open: laid out (offsets and measurements stay), not shown. */
.parked {
  position: absolute;
  inset: 0 0 auto;
  visibility: hidden;
  pointer-events: none;
}
.message {
  min-height: 1.5em;
  padding-block: var(--coar-spacing-xs);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* Table window: fixed height, so the later orders start outside it. */
.window {
  max-block-size: 22rem;
  overflow: auto;
  overscroll-behavior: contain;
  border-radius: var(--coar-radius-xl);
}
.window:focus-visible {
  outline: 2px solid var(--coar-focus-color);
  outline-offset: 2px;
}
/* Rows, joint, tint, hover and selection come from CoarTable separated. */
.flow .calm-table {
  min-width: 52rem;
}
/* The window scrolls: the header stays on top, on the page surface. */
.flow .calm-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--coar-background-neutral-primary);
}
.pick {
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  padding: 2px 4px;
  margin-inline: -4px;
  border-radius: var(--coar-radius-s);
  cursor: pointer;
  font-weight: 600;
}
.pick:focus-visible {
  outline: 2px solid var(--coar-focus-color);
}
.mark {
  display: inline-block;
  width: 1em;
}
.empty {
  padding: var(--coar-spacing-m);
}

/* Multi-line list: CoarDataList separated draws the rows, hover, selection and
   focus; 6 px above and below, 4 px joint via `gap`. */
.calm-list {
  --coar-data-list-item-pad-y: 6px;
}
.line {
  justify-content: space-between;
  row-gap: 0;
}
.line b {
  min-width: 0;
}
.amount {
  font-weight: 600;
}
.badge {
  font-weight: 600;
  color: var(--coar-text-accent-primary);
}
.actions {
  justify-content: flex-end;
  padding-top: var(--coar-spacing-s);
}

/* Detail page: the source stays visible beside (or above) the form. */
.detail {
  display: grid;
  gap: var(--coar-spacing-l);
  grid-template-columns: minmax(0, 1fr);
}
@container (min-width: 44rem) {
  .detail {
    grid-template-columns: minmax(12rem, 1fr) minmax(0, 2fr);
  }
}
.source {
  align-self: start;
  padding: var(--coar-spacing-m);
  border-radius: var(--coar-radius-xl);
  background: var(--coar-background-neutral-secondary);
}
.source dl {
  display: grid;
  gap: 6px;
}
.source dl div {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--coar-spacing-s);
}
dd {
  font-weight: 600;
}
.form {
  display: grid;
  gap: var(--coar-spacing-m);
  align-content: start;
}
.footer {
  justify-content: flex-end;
}
</style>
