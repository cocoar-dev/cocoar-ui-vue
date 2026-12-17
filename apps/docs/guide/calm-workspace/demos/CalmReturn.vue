<template>
  <div class="workspace">
    <!-- The overview stays mounted while the detail is open: hidden and inert, so the
         browser keeps its scroll offsets and the list keeps its measured rows. -->
    <section
      class="overview"
      :class="{ parked: editingId !== null }"
      :inert="editingId !== null || undefined"
      :aria-labelledby="`${uid}-heading`"
    >
      <h3 :id="`${uid}-heading`" ref="heading" class="heading" tabindex="-1">
        Orders <span class="count">{{ rows.length }} of {{ orders.length }}</span>
      </h3>

      <div class="filters">
        <CoarFormField label="Search">
          <CoarTextInput v-model="state.search" placeholder="Number or customer" clearable />
        </CoarFormField>
        <CoarFormField label="Status">
          <CoarSelect v-model="state.status" :options="statusFilter" />
        </CoarFormField>
        <CoarFormField label="Sort by">
          <CoarSelect v-model="state.sort" :options="sorts" />
        </CoarFormField>
        <CoarSegmentedControl v-model="state.view" :options="views" aria-label="Show as" />
      </div>

      <p class="message" role="status">{{ message }}</p>

      <div v-if="state.view === 'table'" ref="scroller" class="scroller">
        <CoarTable separated class="orders">
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Customer</th>
              <th scope="col">Status</th>
              <th scope="col" class="num">Qty</th>
              <th scope="col"><span class="visually-hidden">Action</span></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="order in rows"
              :key="order.id"
              :data-order="order.id"
              :data-selected="state.selected === order.id"
            >
              <th scope="row">
                <button
                  type="button"
                  class="pick"
                  :aria-pressed="state.selected === order.id"
                  @click="state.selected = order.id"
                >
                  <span aria-hidden="true">{{ state.selected === order.id ? '✓' : '○' }}</span>
                  {{ order.number }}
                </button>
              </th>
              <td>{{ order.customer }}</td>
              <td>{{ order.status }}</td>
              <td class="num">{{ order.quantity }}</td>
              <td class="num">
                <CoarButton
                  :ref="keepButton(order.id)"
                  variant="secondary"
                  size="s"
                  :aria-label="`Open ${order.number}`"
                  @click="open(order.id)"
                >
                  Open
                </CoarButton>
              </td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="5">No order matches the search and the filter.</td>
            </tr>
          </tbody>
        </CoarTable>
      </div>

      <template v-else>
        <div class="list-actions">
          <CoarButton
            ref="openSelected"
            variant="secondary"
            size="s"
            :disabled="!selectedOrder"
            @click="open(state.selected!)"
          >
            {{ selectedOrder ? `Open ${selectedOrder.number}` : 'Open' }}
          </CoarButton>
        </div>
        <CoarDataList
          ref="list"
          v-model:selected="selectedKeys"
          class="orders"
          style="--coar-data-list-item-pad-y: 6px"
          :items="rows"
          :item-key="(order) => order.id"
          selection="single"
          separated
          height="18rem"
          aria-label="Orders"
          @item-activate="(event) => open(event.itemKey as number)"
        >
          <template #item="{ item, selected }">
            <div class="entry">
              <span>
                <strong>{{ item.number }}</strong> · {{ item.customer }}
                <strong v-if="selected" class="mark">✓ Selected</strong>
              </span>
              <span class="num">Qty {{ item.quantity }}</span>
              <span class="meta">{{ item.status }}</span>
            </div>
          </template>
          <template #empty>No order matches the search and the filter.</template>
        </CoarDataList>
      </template>
    </section>

    <section v-if="editing" class="detail" :aria-labelledby="`${uid}-detail`">
      <h3 :id="`${uid}-detail`" ref="detailHeading" class="heading" tabindex="-1">
        {{ editing.number }} · {{ editing.customer }}
      </h3>
      <form class="detail__form" novalidate @submit.prevent="save">
        <CoarFormField label="Status">
          <CoarSelect v-model="draft.status" :options="statusOptions" />
        </CoarFormField>
        <CoarFormField
          :id="quantityId"
          label="Quantity"
          :error="quantityError"
          required
          status-trigger="click"
        >
          <CoarNumberInput v-model="draft.quantity" suffix="copies" />
        </CoarFormField>
        <div class="actions">
          <CoarButton variant="secondary" @click="close(null)">Cancel</CoarButton>
          <CoarButton type="submit">Save</CoarButton>
        </div>
      </form>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useId, useTemplateRef, watch } from 'vue';
import {
  CoarButton,
  CoarDataList,
  CoarFormField,
  CoarNumberInput,
  CoarSegmentedControl,
  CoarSelect,
  CoarTable,
  CoarTextInput,
  type CoarDataListKey,
  type CoarSegmentedControlOption,
  type CoarSelectOption,
} from '@cocoar/vue-ui';

type Status = 'Received' | 'In review' | 'Printing' | 'Shipped';
type Sort = 'number' | 'customer' | 'quantity';
interface Order {
  id: number;
  number: string;
  customer: string;
  status: Status;
  quantity: number;
}

const customers = [
  'Morgenrot Press',
  'Auwald City Library',
  'Sonnhalde Books',
  'Talgrund Bindery',
  'Kieselbach School',
  'Lindenhof Gallery',
];
const statuses: Status[] = ['Received', 'In review', 'Printing', 'Shipped'];
const orders = ref<Order[]>(
  Array.from({ length: 40 }, (_, i) => ({
    id: 2401 + i, // a stable id: not the index, not the position in the view
    number: `A-${2401 + i}`,
    customer: customers[(i * 5) % customers.length],
    status: statuses[(i * 3) % statuses.length],
    quantity: 50 + ((i * 37) % 450),
  })),
);

// The state of this screen is the app's: search, filter, sort, presentation and selection.
// Keep it where the app keeps state (a store, the route query); here a reactive object.
const state = reactive({
  search: '',
  status: 'all' as Status | 'all',
  sort: 'number' as Sort,
  view: 'table' as 'table' | 'list',
  selected: null as number | null,
});

const statusOptions: CoarSelectOption<Status>[] = statuses.map((value) => ({
  value,
  label: value,
}));
const statusFilter: CoarSelectOption<Status | 'all'>[] = [
  { value: 'all', label: 'All' },
  ...statusOptions,
];
const sorts: CoarSelectOption<Sort>[] = [
  { value: 'number', label: 'Number' },
  { value: 'customer', label: 'Customer' },
  { value: 'quantity', label: 'Quantity, largest first' },
];
const views: CoarSegmentedControlOption<'table' | 'list'>[] = [
  { value: 'table', label: 'Table' },
  { value: 'list', label: 'List' },
];

// Filter, search and sort first; the view only shows the result.
const rows = computed(() => {
  const term = state.search.trim().toLowerCase();
  const hits = orders.value.filter(
    (order) =>
      (state.status === 'all' || order.status === state.status) &&
      (term === '' || `${order.number} ${order.customer}`.toLowerCase().includes(term)),
  );
  const by: Record<Sort, (a: Order, b: Order) => number> = {
    number: (a, b) => a.id - b.id,
    customer: (a, b) => a.customer.localeCompare(b.customer) || a.id - b.id,
    quantity: (a, b) => b.quantity - a.quantity || a.id - b.id,
  };
  return hits.sort(by[state.sort]);
});
const selectedOrder = computed(() => rows.value.find((order) => order.id === state.selected));
const selectedKeys = computed<CoarDataListKey[]>({
  get: () => (state.selected === null ? [] : [state.selected]),
  set: (keys) => (state.selected = (keys[0] as number | undefined) ?? null),
});

const uid = useId();
const quantityId = useId();
const heading = useTemplateRef<HTMLElement>('heading');
const detailHeading = useTemplateRef<HTMLElement>('detailHeading');
const scroller = useTemplateRef<HTMLElement>('scroller');
const openSelected = useTemplateRef<{ $el: HTMLElement }>('openSelected');
const list = useTemplateRef<{
  scrollToKey(key: CoarDataListKey, align?: 'auto' | 'start' | 'center' | 'end'): void;
  focusKey(key: CoarDataListKey): void;
}>('list');

// The table's Open buttons by order id: the way back returns focus to the one that opened the detail.
const rowButtons = new Map<number, HTMLElement>();
const keepButton = (id: number) => (button: unknown) => {
  if (button) rowButtons.set(id, (button as { $el: HTMLElement }).$el);
  else rowButtons.delete(id);
};

const editingId = ref<number | null>(null);
const editing = computed(() => orders.value.find((order) => order.id === editingId.value));
const draft = reactive({ status: 'Received' as Status | null, quantity: null as number | null });
const attempted = ref(false);
const message = ref('');
let pageTop = 0;

const quantityError = computed(() =>
  attempted.value && !(draft.quantity !== null && draft.quantity >= 1)
    ? 'Enter at least 1 copy.'
    : '',
);

async function open(id: number) {
  const order = orders.value.find((o) => o.id === id)!;
  state.selected = id;
  Object.assign(draft, { status: order.status, quantity: order.quantity });
  attempted.value = false;
  message.value = '';
  pageTop = document.scrollingElement?.scrollTop ?? 0;
  editingId.value = id;
  await nextTick();
  detailHeading.value?.focus();
}

async function save() {
  attempted.value = true;
  if (quantityError.value) {
    // Focus the field in error; its message opens only when the icon is pressed.
    document.getElementById(quantityId)?.focus();
    return;
  }
  const order = editing.value!;
  Object.assign(order, { status: draft.status, quantity: draft.quantity });
  await close(`${order.number} saved.`);
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Bring the order into view inside the table or list; nothing moves when it is visible already. */
async function reveal(id: number, align: 'auto' | 'center') {
  if (state.view === 'list') {
    await frame(); // the list measures its rows first
    list.value?.scrollToKey(id, align);
    return;
  }
  const row = scroller.value?.querySelector<HTMLElement>(`[data-order="${id}"]`);
  if (!row || !scroller.value) return;
  const box = scroller.value.getBoundingClientRect();
  const rect = row.getBoundingClientRect();
  if (align === 'auto' && rect.top >= box.top && rect.bottom <= box.bottom) return;
  scroller.value.scrollTop += rect.top - box.top - (box.height - rect.height) / 2;
}

/** Back to the overview: its search, filter, sort and scroll offsets never left the page. */
async function close(saved: string | null) {
  const id = editingId.value!;
  editingId.value = null;
  await nextTick();
  const order = orders.value.find((o) => o.id === id)!;
  if (!rows.value.some((o) => o.id === id)) {
    // Gone from this view: say why, do not select the neighbour, and focus the heading
    // where it can be seen. The old page offset showed a row that is no longer there.
    message.value =
      `${saved ?? ''} ${order.number} is now “${order.status}” and no longer matches the filter.`.trim();
    heading.value?.scrollIntoView({ block: 'nearest' });
    heading.value?.focus({ preventScroll: true });
    return;
  }
  document.scrollingElement?.scrollTo({ top: pageTop });
  message.value = saved ?? '';
  await reveal(id, 'auto'); // the order may have moved if the sort depends on what was edited
  if (state.view === 'table') {
    rowButtons.get(id)?.focus({ preventScroll: true });
  } else {
    // The list has no focus() of its own: put its focus marker on the order and return
    // focus to the app's own button; Tab then reaches the list on that order.
    list.value?.focusKey(id);
    openSelected.value?.$el.focus({ preventScroll: true });
  }
}

// A changed presentation is built anew: bring the selection into view, centred. Not the
// old pixel offset: that belonged to the other presentation. Focus stays on the switch.
watch(
  () => state.view,
  async () => {
    await nextTick();
    if (!selectedOrder.value) return;
    await reveal(selectedOrder.value.id, 'center');
    if (state.view === 'list') list.value?.focusKey(selectedOrder.value.id);
  },
);
</script>

<style scoped>
/* Overview and detail share one cell, so the page keeps its height while the detail is open. */
.workspace {
  display: grid;
}

.workspace > * {
  grid-area: 1 / 1;
  min-width: 0;
}

.parked {
  visibility: hidden;
}

.overview,
.detail {
  display: grid;
  gap: var(--coar-spacing-s);
  align-content: start;
}

.heading {
  margin: 0;
  font-size: inherit;
  font-weight: 600;
}

.count {
  font-weight: normal;
  color: var(--coar-text-neutral-secondary);
}

.filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  gap: var(--coar-spacing-s);
  align-items: end;
}

.message {
  margin: 0;
  min-height: 1.5em;
  color: var(--coar-text-neutral-secondary);
}

.scroller {
  position: relative; /* keeps the hidden column label inside the scroll area */
  max-height: 18rem;
  overflow: auto;
}

.scroller > * {
  min-width: 30rem;
}

.orders {
  --coar-focus-color: var(--coar-text-neutral-primary);
}

/* Numbers at the end of the cell, in figures of equal width. The table sets its cells
   to start: the class of the table makes this rule win. */
.orders .num {
  text-align: end;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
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
  white-space: nowrap;
}

.pick:focus-visible {
  outline: 2px solid var(--coar-focus-color);
}

.list-actions {
  display: flex;
  justify-content: flex-end;
}

.entry {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px var(--coar-spacing-s);
}

.mark {
  margin-inline-start: var(--coar-spacing-xs);
  white-space: nowrap;
}

.meta {
  color: var(--coar-text-neutral-secondary);
}

.detail__form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: var(--coar-spacing-m);
  max-width: 32rem;
}

.actions {
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  gap: var(--coar-spacing-s);
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
