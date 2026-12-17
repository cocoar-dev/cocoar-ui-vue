<template>
  <div class="brands">
    <CoarSegmentedControl
      v-model="mode"
      :options="modes"
      size="xs"
      aria-label="Colour scheme of the examples"
    />

    <div class="pair">
      <!-- The same markup twice; only the brand of the scope differs. The page keeps its own theme. -->
      <CoarThemeScope
        v-for="brand in brands"
        :key="brand.name"
        :theme="{ accent: brand.accent }"
        :mode="mode"
      >
        <section class="panel" :aria-label="brand.name">
          <span class="muted">{{ brand.name }} · shipped today</span>
          <CoarCard variant="accent" borderless>
            <div class="lead">
              <strong class="coar-title num">38</strong>
              <span class="muted">of 45 orders</span>
            </div>
          </CoarCard>

          <CoarTable separated class="orders">
            <tbody>
              <tr v-for="order in orders" :key="order.id" :data-selected="selected === order.id">
                <th scope="row">
                  <button
                    type="button"
                    class="pick"
                    :aria-pressed="selected === order.id"
                    @click="selected = order.id"
                  >
                    <span aria-hidden="true">{{ selected === order.id ? '✓' : '○' }}</span>
                    {{ order.number }}
                  </button>
                </th>
                <td>
                  <span :class="`status--${order.tone}`">
                    <span aria-hidden="true">{{ marks[order.tone] }}</span> {{ order.status }}
                  </span>
                </td>
                <td class="num">{{ order.change }}</td>
              </tr>
            </tbody>
          </CoarTable>

          <div class="actions">
            <CoarButton variant="secondary" size="s">Export</CoarButton>
            <CoarButton size="s">Ship selected</CoarButton>
          </div>
        </section>
      </CoarThemeScope>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import {
  CoarButton,
  CoarCard,
  CoarSegmentedControl,
  CoarTable,
  CoarThemeScope,
  type CoarSegmentedControlOption,
  type CoarThemeMode,
} from '@cocoar/vue-ui';

// Two invented brands. Product colours are free; status colours keep their meaning.
const brands = [
  { name: 'Lagune Print', accent: '#0e8275' },
  { name: 'Kupferstich Studio', accent: '#b0501c' },
];
const modes: CoarSegmentedControlOption<CoarThemeMode>[] = [
  { value: 'auto', label: 'Like the page' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];
const mode = ref<CoarThemeMode>('auto');

type Tone = 'neutral' | 'success' | 'error';
const marks: Record<Tone, string> = { neutral: '·', success: '✓', error: '!' };
const orders = [
  { id: 1, number: 'A-2401', status: 'In review', tone: 'neutral' as Tone, change: '+120' },
  { id: 2, number: 'A-2402', status: 'Shipped', tone: 'success' as Tone, change: '0' },
  { id: 3, number: 'A-2403', status: 'Overdue', tone: 'error' as Tone, change: '−40' },
];
const selected = ref(2);
</script>

<style scoped>
.brands {
  display: grid;
  gap: var(--coar-spacing-m);
}

.brands > :first-child {
  justify-self: start;
}

.pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: var(--coar-spacing-m);
}

/* CoarThemeScope draws no box: the panel paints the scope's page surface and text. */
.panel {
  display: grid;
  gap: var(--coar-spacing-s);
  padding: var(--coar-spacing-m);
  border-radius: var(--coar-radius-l);
  background: var(--coar-background-neutral-primary);
  color: var(--coar-text-neutral-primary);
  border: 1px solid var(--coar-border-neutral-tertiary);
  /* A focus ring in the text colour stands out from page, tint, selection and both accents. */
  --coar-focus-color: var(--coar-text-neutral-primary);
}

.lead {
  display: flex;
  align-items: baseline;
  gap: var(--coar-spacing-s);
}

.muted {
  color: var(--coar-text-neutral-secondary);
}

/* Numbers in figures of equal width, at the end of a cell. The table sets its cells
   to start: the class of the table makes this rule win. */
.num {
  font-variant-numeric: tabular-nums;
}

.orders .num {
  text-align: end;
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

/* On the status text itself, so a selected row's accent does not replace it. */
.orders .status--success {
  color: var(--coar-text-semantic-success-bold);
}

.orders .status--error {
  color: var(--coar-text-semantic-error-bold);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--coar-spacing-s);
}
</style>
