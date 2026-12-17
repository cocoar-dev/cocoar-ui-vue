<template>
  <form
    class="settings"
    :aria-labelledby="`${uid}-settings-title`"
    @submit.prevent="saved = { ...draft }"
  >
    <h3 :id="`${uid}-settings-title`" class="coar-subheading settings__title">
      Order desk settings
    </h3>

    <!-- Groups are built from a heading and space, not from a box around each group. -->
    <section class="group" :aria-labelledby="`${uid}-group-intake`">
      <h4 :id="`${uid}-group-intake`" class="group__title">Intake</h4>
      <div class="fields">
        <CoarFormField label="Default status of new orders">
          <CoarSelect v-model="draft.status" :options="statuses" />
        </CoarFormField>
        <CoarFormField label="Review after" hint="Working days until an order counts as overdue.">
          <CoarNumberInput v-model="draft.reviewDays" :min="1" :max="30" suffix="days" />
        </CoarFormField>
      </div>
    </section>

    <section class="group" :aria-labelledby="`${uid}-group-notify`">
      <h4 :id="`${uid}-group-notify`" class="group__title">Notifications</h4>
      <div class="switches">
        <CoarSwitch v-model="draft.notifyOverdue" label="E-mail me when an order becomes overdue" />
        <CoarSwitch v-model="draft.notifyShipped" label="E-mail the customer when an order ships" />
      </div>
    </section>

    <section class="group" :aria-labelledby="`${uid}-group-display`">
      <h4 :id="`${uid}-group-display`" class="group__title">Display</h4>
      <div class="inline">
        <span aria-hidden="true">Show orders as</span>
        <CoarSegmentedControl v-model="draft.view" :options="views" aria-label="Show orders as" />
      </div>
    </section>

    <div class="actions">
      <span class="actions__state" role="status">{{
        dirty ? 'Unsaved changes' : 'All changes saved'
      }}</span>
      <CoarButton variant="secondary" :disabled="!dirty" @click="Object.assign(draft, saved)">
        Discard
      </CoarButton>
      <CoarButton type="submit" :disabled="!dirty">Save settings</CoarButton>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, reactive, ref, useId } from 'vue';
import {
  CoarButton,
  CoarFormField,
  CoarNumberInput,
  CoarSegmentedControl,
  CoarSelect,
  CoarSwitch,
  type CoarSegmentedControlOption,
  type CoarSelectOption,
} from '@cocoar/vue-ui';

interface Settings {
  status: string | null;
  reviewDays: number | null;
  notifyOverdue: boolean;
  notifyShipped: boolean;
  view: 'table' | 'list';
}

const statuses: CoarSelectOption<string>[] = [
  { value: 'received', label: 'Received' },
  { value: 'review', label: 'In review' },
];
const views: CoarSegmentedControlOption<'table' | 'list'>[] = [
  { value: 'table', label: 'Table' },
  { value: 'list', label: 'List' },
];

const uid = useId();
const saved = ref<Settings>({
  status: 'received',
  reviewDays: 3,
  notifyOverdue: true,
  notifyShipped: false,
  view: 'table',
});
const draft = reactive<Settings>({ ...saved.value });
const dirty = computed(() =>
  (Object.keys(saved.value) as (keyof Settings)[]).some((key) => draft[key] !== saved.value[key]),
);
</script>

<style scoped>
/* The type is the page's: no font size is set here. Only the spacing is the recipe's. */
.settings {
  display: grid;
  gap: 26px; /* between groups */
  max-width: 36rem;
}

.settings__title {
  margin: 0;
}

.group {
  display: grid;
  gap: 6px; /* between a group's heading and its content */
}

.group__title {
  margin: 0;
  font-size: inherit;
  font-weight: 600;
}

.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: var(--coar-spacing-m);
}

.switches {
  display: grid;
  gap: var(--coar-spacing-s);
}

.inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--coar-spacing-s);
}

/* The actions sit together at the end of the form. */
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--coar-spacing-s);
}

.actions__state {
  margin-inline-end: auto;
  color: var(--coar-text-neutral-secondary);
}
</style>
