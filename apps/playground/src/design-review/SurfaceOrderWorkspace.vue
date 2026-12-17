<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue';
import { useRoute } from 'vue-router';
import {
  CoarButton,
  CoarCard,
  CoarFormField,
  CoarIcon,
  CoarNavbar,
  CoarProgressBar,
  CoarSelect,
  CoarTag,
  CoarTextInput,
} from '@cocoar/vue-ui';
import {
  book,
  contexts,
  production,
  states,
  type OrderContext,
  type ReviewData,
} from './surface-data';

const props = defineProps<{ context: OrderContext }>();
const data = defineModel<ReviewData>({ required: true });
const route = useRoute();
const statusOptions = ['Alle', ...states].map((value) => ({ value, label: value }));
const navigation = [
  { context: 'dashboard', label: 'Übersicht' },
  { context: 'workspace', label: 'Aufträge' },
  { context: 'review', label: 'Prüfung' },
];
const title = computed(() =>
  props.context === 'workspace'
    ? 'Röstaufträge'
    : contexts.find((item) => item.value === props.context)?.label,
);
const rows = computed(() => {
  const search = data.value.orderSearch.trim().toLowerCase();
  const status = data.value.orderStatus;
  return book.filter(
    (order) =>
      (!status || status === 'Alle' || order.status === status) &&
      (order.number + ' ' + order.customer).toLowerCase().includes(search),
  );
});
const inspecting = computed(() => props.context === 'review');
const detail = computed(
  () =>
    rows.value.find((order) => order.id === data.value.opened) ??
    (inspecting.value ? rows.value[0] : undefined),
);
const details = useTemplateRef<HTMLElement>('details');
const area = useTemplateRef<HTMLElement>('area');
const filtered = computed(
  () =>
    data.value.orderSearch !== '' ||
    (data.value.orderStatus !== null && data.value.orderStatus !== 'Alle'),
);

function clearFilters() {
  data.value.orderSearch = '';
  data.value.orderStatus = 'Alle';
}

async function open(id: number) {
  data.value.opened = !inspecting.value && data.value.opened === id ? null : id;
  await nextTick();
  if (inspecting.value) details.value?.focus();
}

function returnToOrder() {
  area.value
    ?.querySelector<HTMLButtonElement>('[data-order-action="' + detail.value?.id + '"]')
    ?.focus();
}
</script>

<template>
  <div :data-context="context" :class="{ workspace: context !== 'isolated' }">
    <CoarNavbar v-if="context !== 'isolated'" :elevated="false" bordered>
      <template #start>
        <CoarIcon name="sun" size="l" color="var(--coar-text-accent-primary)" />
        <strong class="brand">Röstwerk</strong>
      </template>
      <template #center>
        <nav aria-label="Rösterei">
          <RouterLink
            v-for="link in navigation"
            :key="link.context"
            v-slot="{ href, navigate }"
            :to="{ query: { ...route.query, context: link.context } }"
            custom
          >
            <a
              :href="href"
              :aria-current="context === link.context ? 'page' : undefined"
              @click="navigate"
              >{{ link.label }}</a
            >
          </RouterLink>
        </nav>
      </template>
      <template #end><span class="shift">Frühschicht · 12. Dezember</span></template>
    </CoarNavbar>
    <div class="body">
      <h2 v-if="context !== 'isolated'">{{ title }}</h2>
      <div class="columns">
        <div ref="area" class="area">
          <div v-if="context !== 'isolated'" class="filters">
            <CoarFormField label="Auftrag suchen">
              <CoarTextInput
                v-model="data.orderSearch"
                placeholder="Nummer oder Auftraggeber"
                clearable
                autocomplete="off"
              />
            </CoarFormField>
            <CoarFormField label="Status"
              ><CoarSelect v-model="data.orderStatus" :options="statusOptions"
            /></CoarFormField>
            <span>{{ rows.length }} von {{ book.length }}</span>
            <CoarButton variant="ghost" :disabled="!filtered" @click="clearFilters"
              >Filter löschen</CoarButton
            >
          </div>
          <CoarButton v-else-if="filtered" variant="ghost" @click="clearFilters">
            {{ rows.length }} von {{ book.length }} · Filter löschen
          </CoarButton>
          <slot :rows="rows" :detail="detail" :open="open" />
          <p v-if="!rows.length" role="status">Keine passenden Aufträge.</p>
          <p v-else-if="detail && !inspecting" role="status">
            {{ detail.number }} · {{ detail.customer }} · {{ detail.status }}
          </p>
        </div>

        <aside v-if="context === 'dashboard'" aria-label="Tagesübersicht">
          <CoarCard variant="outlined">
            <h3>Tagesbilanz</h3>
            <dl>
              <div v-for="reading in production" :key="reading.id">
                <dt>{{ reading.label }}</dt>
                <dd>{{ reading.text }}</dd>
              </div>
            </dl>
            <CoarProgressBar label="Tagesziel" :value="30" show-value />
          </CoarCard>
          <CoarCard variant="outlined">
            <h3>Alle {{ book.length }} Aufträge</h3>
            <dl>
              <div v-for="state in states" :key="state">
                <dt>{{ state }}</dt>
                <dd>{{ book.filter((order) => order.status === state).length }}</dd>
              </div>
            </dl>
          </CoarCard>
        </aside>
        <aside v-else-if="inspecting" ref="details" tabindex="-1" aria-label="Auftragsdetail">
          <CoarCard variant="outlined">
            <template v-if="detail">
              <div class="summary">
                <h3>{{ detail.number }}</h3>
                <CoarTag variant="accent">{{ detail.status }}</CoarTag>
              </div>
              <h2>{{ detail.customer }}</h2>
              <dl>
                <div>
                  <dt>Termin</dt>
                  <dd>{{ detail.date }}</dd>
                </div>
                <div>
                  <dt>Betrag</dt>
                  <dd>{{ detail.price }}</dd>
                </div>
              </dl>
              <CoarButton variant="secondary" icon-start="arrow-left" @click="returnToOrder"
                >Zurück zur Zeile</CoarButton
              >
            </template>
            <p v-else>Kein Auftrag im Filter.</p>
          </CoarCard>
        </aside>
      </div>
    </div>
  </div>
</template>

<style scoped>
.workspace {
  border: 1px solid var(--coar-border-neutral-tertiary);
  border-radius: var(--coar-radius-xl);
  background: var(--coar-background-neutral-secondary);
}
.workspace .body {
  padding: var(--coar-spacing-m);
}
[data-context='workspace'],
.area {
  background: var(--coar-background-neutral-primary);
}
nav,
.filters,
.summary,
dl div {
  display: flex;
  align-items: center;
  gap: var(--coar-spacing-m);
}
nav a {
  text-decoration: none;
  color: var(--coar-text-neutral-secondary);
  padding-block: var(--coar-spacing-s);
  border-bottom: 2px solid transparent;
}
nav a[aria-current] {
  color: var(--coar-text-accent-primary);
  border-color: currentColor;
  font-weight: 600;
}
.shift,
.filters span,
dt {
  color: var(--coar-text-neutral-secondary);
}
h2,
h3,
p,
dd {
  margin: 0;
}
h2 {
  font-size: 1.25rem;
  margin-bottom: var(--coar-spacing-m);
}
h3 {
  font-size: 1rem;
}
.area {
  min-width: 0;
}
[data-context='dashboard'] .area,
[data-context='review'] .area {
  padding: var(--coar-spacing-m);
  border: 1px solid var(--coar-border-neutral-tertiary);
  border-radius: var(--coar-card-radius);
}
.filters {
  flex-wrap: wrap;
  align-items: end;
  gap: var(--coar-spacing-s);
  margin-bottom: var(--coar-spacing-s);
}
.filters > :first-child {
  flex: 1 1 15rem;
  min-width: 0;
}
.filters > :nth-child(2) {
  flex: 0 1 11rem;
  min-width: 0;
}
.filters span {
  align-self: end;
  padding: var(--coar-spacing-s);
}
.columns,
aside,
dl {
  display: grid;
  gap: var(--coar-spacing-m);
  align-items: start;
  grid-template-columns: minmax(0, 1fr);
}
aside:focus-visible {
  outline: 2px solid var(--coar-focus-color);
  outline-offset: 2px;
}
dl {
  gap: var(--coar-spacing-s);
  margin-block: var(--coar-spacing-m);
}
.summary,
dl div {
  justify-content: space-between;
}
.summary {
  margin-bottom: var(--coar-spacing-m);
}
dd {
  font-weight: 600;
}
@container (min-width: 64rem) {
  aside {
    position: sticky;
    top: calc(var(--coar-component-m-height) + var(--coar-spacing-l));
  }
  [data-context='dashboard'] .columns,
  [data-context='review'] .columns {
    grid-template-columns: minmax(0, 1fr) minmax(15rem, 24%);
  }
}
@container (max-width: 44rem) {
  .shift {
    display: none;
  }
  nav {
    gap: var(--coar-spacing-s);
  }
}
@container (max-width: 32rem) {
  .brand {
    display: none;
  }
  .workspace {
    --coar-navbar-padding-x: var(--coar-spacing-s);
  }
  .workspace .body,
  [data-context='dashboard'] .area,
  [data-context='review'] .area {
    padding: var(--coar-spacing-s);
  }
  .filters > :nth-child(2) {
    flex-grow: 1;
  }
}
</style>
