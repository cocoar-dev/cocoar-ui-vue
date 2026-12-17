<template>
  <div class="rows">
    <!-- On the free page surface: tinted rows, a joint between them, no lines. -->
    <div class="scroll">
      <CoarTable separated class="orders">
        <caption class="caption">
          Print orders · free surface
        </caption>
        <thead>
          <tr>
            <th scope="col">Order</th>
            <th scope="col">Customer</th>
            <th scope="col">Status</th>
            <th scope="col" class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in orders" :key="order.id" :data-selected="selected[0] === order.id">
            <th scope="row">
              <!-- The app selects through a real control; the row itself has no role. -->
              <button
                type="button"
                class="pick"
                :aria-pressed="selected[0] === order.id"
                @click="selected = [order.id]"
              >
                <span aria-hidden="true">{{ selected[0] === order.id ? '✓' : '○' }}</span>
                {{ order.number }}
              </button>
            </th>
            <td>{{ order.customer }}</td>
            <td>
              <span :class="['status', `status--${order.tone}`]">
                <span aria-hidden="true">{{ marks[order.tone] }}</span> {{ order.status }}
              </span>
            </td>
            <td class="num">{{ euro.format(order.amount) }}</td>
          </tr>
        </tbody>
      </CoarTable>
    </div>

    <!-- On a neutral card: the rows take the page surface, the card is not framed again. -->
    <CoarCard>
      <CoarDataList
        v-model:selected="selected"
        class="orders"
        style="
          --coar-data-list-row-surface: var(--coar-background-neutral-primary);
          --coar-data-list-item-pad-y: 6px;
        "
        :items="orders"
        :item-key="(order) => order.id"
        selection="single"
        separated
        :gap="4"
        height="15rem"
        aria-label="Print orders on a card"
      >
        <template #item="{ item, selected: isSelected }">
          <div class="entry">
            <span class="entry__title">
              {{ item.number }} · {{ item.customer }}
              <strong v-if="isSelected" class="entry__mark">✓ Selected</strong>
            </span>
            <span class="num">{{ euro.format(item.amount) }}</span>
            <span :class="['status', `status--${item.tone}`]">
              <span aria-hidden="true">{{ marks[item.tone] }}</span> {{ item.status }}
            </span>
          </div>
        </template>
      </CoarDataList>
    </CoarCard>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { CoarCard, CoarDataList, CoarTable, type CoarDataListKey } from '@cocoar/vue-ui';

type Tone = 'neutral' | 'success' | 'error';
const marks: Record<Tone, string> = { neutral: '·', success: '✓', error: '!' };

const orders = [
  {
    id: 1,
    number: 'A-2401',
    customer: 'Morgenrot Press',
    status: 'In review',
    tone: 'neutral' as Tone,
    amount: 1240,
  },
  {
    id: 2,
    number: 'A-2402',
    customer: 'Auwald City Library',
    status: 'Shipped',
    tone: 'success' as Tone,
    amount: 380.5,
  },
  {
    id: 3,
    number: 'A-2403',
    customer: 'Sonnhalde Books',
    status: 'Overdue',
    tone: 'error' as Tone,
    amount: 96,
  },
  {
    id: 4,
    number: 'A-2404',
    customer: 'Talgrund Bindery',
    status: 'In review',
    tone: 'neutral' as Tone,
    amount: 2010,
  },
];
// One selection for both presentations, owned by the app.
const selected = ref<CoarDataListKey[]>([2]);
const euro = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' });
</script>

<style scoped>
.rows {
  display: grid;
  gap: var(--coar-spacing-l);
}

/* A focus ring in the text colour stands out from the tint, the selection and its accent. */
.orders {
  --coar-focus-color: var(--coar-text-neutral-primary);
}

.scroll {
  overflow-x: auto;
}

.scroll > * {
  min-width: 30rem;
}

.caption {
  text-align: start;
  padding-block: var(--coar-spacing-xs);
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

/* Status colour on the status text only, a span of its own: a selected row gives its cells the
   accent colour, the span keeps its status colour. The mark carries the meaning without colour. */
.orders .status--success {
  color: var(--coar-text-semantic-success-bold);
}

.orders .status--error {
  color: var(--coar-text-semantic-error-bold);
}

.entry {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px var(--coar-spacing-s);
}

.entry__title {
  min-width: 0;
}

.entry__mark {
  margin-inline-start: var(--coar-spacing-xs);
  white-space: nowrap;
}
</style>
