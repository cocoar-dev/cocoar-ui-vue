<template>
  <div class="metrics">
    <CoarFormField label="Example day" class="scenario">
      <CoarSelect v-model="scenario" :options="scenarios" />
    </CoarFormField>

    <!-- The lead value: larger type AND a surface of its own. -->
    <CoarCard variant="accent" borderless>
      <div class="lead">
        <span class="label">Shipped today · orders · until 14:00</span>
        <strong class="coar-title num">{{ day.shipped ?? '—' }}</strong>

        <template v-if="day.shipped === null">
          <span class="note">Not reported yet: the shipping station sends its count at 14:00.</span>
        </template>
        <template v-else-if="!day.target">
          <span class="note">No target set for today.</span>
        </template>
        <template v-else>
          <span class="note">
            Target {{ day.target }} ·
            {{ remaining > 0 ? `${remaining} to go` : 'target reached' }}
          </span>
          <CoarProgressBar
            :value="Math.min(day.shipped, day.target)"
            :max="day.target"
            :label="`${day.shipped} of ${day.target} orders shipped`"
          />
        </template>

        <!-- A comparison is text with a sign, never a second progress bar. -->
        <span class="compare">{{ comparison }}</span>
      </div>
    </CoarCard>

    <!-- Peers: the same size and the same order every day, no surface of their own. -->
    <dl class="peers">
      <div v-for="peer in day.peers" :key="peer.label" class="peer">
        <dt class="label">{{ peer.label }}</dt>
        <dd class="coar-heading num">{{ peer.value ?? '—' }}</dd>
      </div>
    </dl>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  CoarCard,
  CoarProgressBar,
  CoarFormField,
  CoarSelect,
  type CoarSelectOption,
} from '@cocoar/vue-ui';

type Scenario = 'usual' | 'no-target' | 'not-reported' | 'quiet-week';

interface Day {
  shipped: number | null; // null: not reported yet, which is not 0
  target: number | null; // null or 0: no target
  lastWeek: number | null; // same weekday last week, same time
  peers: { label: string; value: number | null }[];
}

const scenarios: CoarSelectOption<Scenario>[] = [
  { value: 'usual', label: 'Usual day' },
  { value: 'no-target', label: 'No target' },
  { value: 'not-reported', label: 'Not reported' },
  { value: 'quiet-week', label: 'Nothing last week' },
];
const scenario = ref<Scenario | null>('usual');

const peers = [
  { label: 'Received', value: 52 },
  { label: 'In review', value: 14 },
  { label: 'Printing', value: 21 },
  { label: 'Overdue', value: 0 },
];
const days: Record<Scenario, Day> = {
  usual: { shipped: 38, target: 45, lastWeek: 32, peers },
  'no-target': { shipped: 38, target: 0, lastWeek: 32, peers },
  'not-reported': { shipped: null, target: 45, lastWeek: 32, peers },
  'quiet-week': { shipped: 12, target: 45, lastWeek: 0, peers },
};
const day = computed(() => days[scenario.value ?? 'usual']);
const remaining = computed(() => Math.max((day.value.target ?? 0) - (day.value.shipped ?? 0), 0));

const signed = new Intl.NumberFormat('en', { signDisplay: 'exceptZero' });
const comparison = computed(() => {
  const { shipped, lastWeek } = day.value;
  if (shipped === null || lastWeek === null) return 'No comparison with last Tuesday yet.';
  const diff = shipped - lastWeek;
  const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '=';
  // No percentage against 0: it would be infinite or meaningless.
  const share = lastWeek === 0 ? '' : ` (${signed.format(Math.round((diff / lastWeek) * 100))} %)`;
  return `${arrow} ${signed.format(diff)}${share} vs. last Tuesday (${lastWeek})`;
});
</script>

<style scoped>
.metrics {
  display: grid;
  gap: var(--coar-spacing-m);
  max-width: 40rem;
}

.scenario {
  max-width: 16rem;
}

.lead {
  display: grid;
  gap: var(--coar-spacing-xs);
}

.label,
.note,
.compare {
  color: var(--coar-text-neutral-secondary);
}

.peers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
  gap: var(--coar-spacing-m);
  margin: 0;
}

.peer {
  display: grid;
  gap: 2px;
}

.peer dd {
  margin: 0;
}

.num {
  font-variant-numeric: tabular-nums;
}
</style>
