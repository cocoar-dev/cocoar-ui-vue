<template>
  <CoarDataList
    v-model:selected="selected"
    class="orders"
    :items="orders"
    :item-key="(order) => order.id"
    selection="single"
    separated
    height="17rem"
    aria-label="Print orders"
  >
    <template #item="{ item, selected: isSelected }">
      <div class="order">
        <div class="order__head">
          <strong>{{ item.number }} · {{ item.customer }}</strong>
          <span v-if="isSelected" class="order__mark">✓ Selected</span>
        </div>
        <span class="order__meta">{{ item.status }} · {{ item.amount }}</span>
      </div>
    </template>
  </CoarDataList>

  <!-- A neutral card already has the rows' tint: set the row surface on the list. -->
  <CoarCard style="margin-top: 16px">
    <CoarDataList
      v-model:selected="selected"
      class="orders"
      style="--coar-data-list-row-surface: var(--coar-background-neutral-primary)"
      :items="orders"
      :item-key="(order) => order.id"
      selection="single"
      separated
      height="10.5rem"
      aria-label="Print orders on a card"
    >
      <template #item="{ item, selected: isSelected }">
        <div class="order__head">
          <span>{{ item.number }} · {{ item.customer }}</span>
          <span v-if="isSelected" class="order__mark">✓ Selected</span>
        </div>
      </template>
    </CoarDataList>
  </CoarCard>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { CoarCard, CoarDataList, type CoarDataListKey } from '@cocoar/vue-ui';

const selected = ref<CoarDataListKey[]>([2]);
const orders = [
  { id: 1, number: 'A-2401', customer: 'Morgenrot Press', status: 'In review', amount: '€1,240.00' },
  { id: 2, number: 'A-2402', customer: 'Auwald City Library', status: 'Printing', amount: '€380.50' },
  { id: 3, number: 'A-2403', customer: 'Sonnhalde Books', status: 'Shipped', amount: '€96.00' },
  { id: 4, number: 'A-2404', customer: 'Talgrund Bindery', status: 'In review', amount: '€2,010.00' },
];
</script>

<style scoped>
/* The focus ring sits on a tinted or a selected row: in the text colour it stands
   out from both and from the accent of the selection. Set on these lists only. */
.orders {
  --coar-focus-color: var(--coar-text-neutral-primary);
}

.order {
  display: grid;
  gap: 2px;
}

.order__head {
  display: flex;
  justify-content: space-between;
  gap: var(--coar-spacing-s);
}

.order__mark {
  font-weight: 600;
  white-space: nowrap;
}

.order__meta {
  color: var(--coar-text-neutral-secondary);
}
</style>
