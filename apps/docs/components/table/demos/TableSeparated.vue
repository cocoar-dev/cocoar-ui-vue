<template>
  <div style="overflow-x: auto">
    <CoarTable separated class="orders" style="min-width: 36rem">
      <caption style="text-align: left; padding-block: 4px">
        Print orders this week
      </caption>
      <thead>
        <tr>
          <th scope="col">Order</th>
          <th scope="col">Customer</th>
          <th scope="col">Status</th>
          <th scope="col" class="text-right">Amount</th>
          <th scope="col"><span class="visually-hidden">Action</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="order in orders" :key="order.id" :data-selected="selected === order.id">
          <th scope="row">
            <button
              type="button"
              class="pick"
              :aria-pressed="selected === order.id"
              @click="toggle(order.id)"
            >
              <span aria-hidden="true">{{ selected === order.id ? '✓' : '○' }}</span>
              {{ order.number }}
            </button>
          </th>
          <td>{{ order.customer }}</td>
          <td>{{ order.status }}</td>
          <td class="text-right nowrap">{{ order.amount }}</td>
          <td class="text-right">
            <CoarButton variant="secondary" size="s" :aria-label="'Edit ' + order.number">
              Edit
            </CoarButton>
          </td>
        </tr>
      </tbody>
    </CoarTable>
  </div>

  <!-- A neutral card already has the rows' tint: set the row surface on the table. -->
  <CoarCard style="margin-top: 16px; overflow-x: auto">
    <CoarTable
      separated
      class="orders"
      style="min-width: 24rem; --coar-table-row-surface: var(--coar-background-neutral-primary)"
    >
      <caption style="text-align: left; padding-block: 4px">
        On a neutral card
      </caption>
      <thead>
        <tr>
          <th scope="col">Order</th>
          <th scope="col">Customer</th>
          <th scope="col" class="text-right">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="order in orders" :key="order.id" :data-selected="selected === order.id">
          <th scope="row">
            <button
              type="button"
              class="pick"
              :aria-pressed="selected === order.id"
              @click="toggle(order.id)"
            >
              <span aria-hidden="true">{{ selected === order.id ? '✓' : '○' }}</span>
              {{ order.number }}
            </button>
          </th>
          <td>{{ order.customer }}</td>
          <td class="text-right nowrap">{{ order.amount }}</td>
        </tr>
      </tbody>
    </CoarTable>
  </CoarCard>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { CoarButton, CoarCard, CoarTable } from '@cocoar/vue-ui';

const selected = ref<number | null>(2);
const toggle = (id: number) => (selected.value = selected.value === id ? null : id);
const orders = [
  { id: 1, number: 'A-2401', customer: 'Morgenrot Press', status: 'In review', amount: '€1,240.00' },
  { id: 2, number: 'A-2402', customer: 'Auwald City Library', status: 'Printing', amount: '€380.50' },
  { id: 3, number: 'A-2403', customer: 'Sonnhalde Books', status: 'Shipped', amount: '€96.00' },
];
</script>

<style scoped>
/* The focus ring sits on a tinted or a selected row: in the text colour it stands
   out from both and from the accent of the selection. Set on these tables only. */
.orders {
  --coar-focus-color: var(--coar-text-neutral-primary);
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

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
