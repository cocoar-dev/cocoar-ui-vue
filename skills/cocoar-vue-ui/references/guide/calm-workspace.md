<!-- Generated from apps/docs/guide/calm-workspace.md by apps/docs/scripts/sync-skill.mjs. Do not edit; edit the docs page. -->

# Calm Workspace

Calm Workspace is a way to build work screens: people search, compare, select, edit, correct a mistake and come back to where they were, for hours. The screen stays quiet so that the work stands out. It does not prescribe a brand, a navigation or a layout of the app.

It is made of three parts that work on their own:

- **Recipes** for the app: the six chapters below, each with a demo you can copy.
- **Options** of existing components, all (Preview): `separated` on [`CoarTable`](../components/table.md#separated) and [`CoarDataList`](../components/data-list.md#separated), [`statusTrigger="click"`](../components/form-field.md#status-on-demand) on `CoarFormField`.
- **The preset** `calm-workspace` of the [Theme Editor](../foundations/theming.md#presets): graded neutral surfaces, visible field borders, a focus ring from the accent, Inter, 6 px corners on controls and 8 px on cards ([the table of presets](./app-look.md#_1-start-from-a-preset)).

The demos on this page run in the theme of this site, without the preset; the last one shows the same markup in two brands. Take what you need: a single option, a recipe, or the preset as the starting point of a new theme.

## Before you start

The demos are single files that import from `vue` and `@cocoar/vue-ui` only. In a Vue 3 app with `@cocoar/vue-ui` installed ([Getting Started](./getting-started.md)), each one runs as it is. Three files, in a project created with `npm create vue@latest` or `npm create vite@latest -- --template vue-ts`:

1. **`src/main.ts`** replaces the entry file: styles, fonts, the overlay plugin and dark mode.

   ```ts
   // src/main.ts
   import { createApp } from 'vue';
   import { CoarOverlayPlugin } from '@cocoar/vue-ui';
   import '@cocoar/vue-ui/fonts'; // Poppins and Inter; or load your own fonts
   import '@cocoar/vue-ui/styles';
   import App from './App.vue';

   // Dark mode is the `dark-mode` class on the root element; here it follows the system.
   document.documentElement.classList.toggle(
     'dark-mode',
     matchMedia('(prefers-color-scheme: dark)').matches,
   );

   createApp(App).use(CoarOverlayPlugin).mount('#app');
   ```

2. **`src/CalmReturn.vue`**: copy a demo of this page into a file of its own. The demos are named after their chapters, in this order: `CalmMetrics`, `CalmRows`, `CalmSettings`, `CalmReturn`, `CalmForms`, `CalmBrands`.
3. **`src/App.vue`** replaces the root component: it shows the demo and holds the overlay host.

   ```vue
   <!-- src/App.vue -->
   <script setup lang="ts">
   import { CoarOverlayHost } from '@cocoar/vue-ui';
   import CalmReturn from './CalmReturn.vue';
   </script>

   <template>
     <main style="padding: 24px">
       <CalmReturn />
     </main>
     <CoarOverlayHost />
   </template>
   ```

- **`<CoarOverlayHost />` once, in the root component.** Selects, the status popover of a field and dialogs render nothing without it.
- **Dark mode:** every demo works in both schemes; switch the `dark-mode` class as your app decides.
- **With the preset:** export it from the editor and load the file after the styles ([Take it into the app](./app-look.md#_4-take-it-into-the-app)). It names Inter: load `@cocoar/vue-ui/fonts/compact`. If Vite builds the app, set the CSS target of [Building it with Vite](../foundations/theming.md#building-it-with-vite) first, or the theme loses its colours.

## Who does what

| Part | Takes care of | Does not |
|------|---------------|----------|
| Theme (preset or your own) | Neutral surfaces, text and accent roles, field borders, focus ring, corners, type, the spacing scale, light and dark. | Switch a table to separated rows, detect multi-line content, route or validate. |
| Components | Separated rows, their states and accessibility; the field error at the field (icon before the label, red border, message on demand). Every option also works without the preset. | Business rules, choosing the lead value, keeping search or navigation state. |
| App (the recipes) | Arrangement, meaning, context, the way back, grouping and the variants it chooses. | Copied components, internal DOM classes of the library, a second theme system. |

There is no global class that restyles everything below it, no switch for the whole app and no app shell. Four combinations work: your theme with your components as they are (nothing changes); the preset alone; the options in your theme; both together. Only the last one looks like Calm Workspace throughout. A preset loads a complete theme: in an app that has a brand, do not load it over that brand. Take the options one by one, or compare a copy of your theme with the preset's values in the editor.

## The order of decisions

The same order for a person and for an AI agent building a screen:

1. **The main question.** What does the person on this screen have to decide? That is the lead value, the first column, the first field.
2. **The context.** What has to stay visible while they work: the list behind a detail, the document behind a form. Decide here, before the layout, [what scrolls and what stays](#what-scrolls).
3. **The density.** How much fits and stays readable: one line or several per record, the padding of rows.
4. **The presentation.** Table or list, separated rows or not, dialog or page, side panel or own page.
5. **The theme.** Preset or your own; brand colour last.
6. **The checks.** Keyboard and touch, light and dark on the surfaces actually used, empty and missing values, an error, the way back.

## 1. Metrics: meaning sets the hierarchy

**The question.** Which number decides the day, and how far is it from its target?

**Demo — `calm-workspace/demos/CalmMetrics.vue`**

```vue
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
```

**Instead of** five tiles of the same size where the first one only looks important because it comes first, or a bar under "vs. last week" that reads like progress towards a target. And instead of `38 / 0` as `Infinity %`, or a missing count shown as `0`.

**Do.** One lead value gets larger type **and** a surface of its own (here an accent `CoarCard` with `.coar-title`); its unit, period and reference stay next to it. Peers that matter equally have the same size, the same order and no surface. A target is progress (`CoarProgressBar` with a `label`); a comparison is text with a sign and an arrow. Without a target there is no bar; without a count there is no number and no percentage; against `0` there is a difference but no percentage. Numbers use tabular figures (`font-variant-numeric: tabular-nums`).

**Who does what.** The theme sets the sizes of `.coar-title` and `.coar-heading`. Which value leads, the target and what counts as missing are the app's.

## 2. Rows, surfaces and selection

**The question.** How do records stay apart without lines or stripes, and how does a selected one stand out?

**Demo — `calm-workspace/demos/CalmRows.vue`**

```vue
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
```

**Instead of** zebra stripes and rule lines, a card inside a card, or a coloured `border-left` that follows the rounded corner. And instead of a selection that differs by colour only: the selection surface differs from the row tint by about 1.0 to 1.1:1, which is invisible in greyscale.

**Do.** Use `separated` on the real component: `CoarTable` keeps native table semantics, `CoarDataList` keeps its keyboard, selection and virtual scrolling. The tint runs through wide columns, `gap` is the joint between rows (4 px is a good start), `--coar-data-list-item-pad-y: 6px` suits entries of several lines. On the free page the rows carry the tint. On a neutral card do not frame them again: set the row surface to the page surface (`--coar-table-row-surface` or `--coar-data-list-row-surface: var(--coar-background-neutral-primary)`). Mark the selection a second way: `aria-pressed` and ✓ on the app's own control in the table, the slot prop `selected` in the list. Numbers go to the end of the cell. The focus is independent of the selection: the demo sets `--coar-focus-color` to the text colour on its tables and lists, because the focus colour of the default theme falls below 3:1 against the selection.

**Who does what.** The components draw rows, joint, hover, selection surface and focus ring. The second sign of the selection, the alignment and the surface on a card are the app's. `CoarDataGrid` has no separated rows: keep its look.

## 3. Type, density and grouping

**The question.** How dense can the screen be and stay readable?

**Demo — `calm-workspace/demos/CalmSettings.vue`**

```vue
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
```

**Instead of** a smaller font everywhere, a fixed total height with an inner scroll bar, or every group in a bordered box of its own.

**Do.** The type follows the page: the demo sets no font size. Density comes from padding that fits the content: 10 px above and below a row of columns, 6 px for entries of several lines. Group with headings and space: 6 px between a heading and its content, 26 px between groups, in the demo set on the form itself. Labels sit above their fields.

**Who does what.** The theme sets type, field heights and the spacing scale; the preset makes it compact. The 6 and 26 px are the app's values for this screen, not a change of the spacing scale.

## 4. Navigation and the way back

**The question.** After a detail, does the person land where they were, with the same search, filter, sort, scroll position and selection?

**Demo — `calm-workspace/demos/CalmReturn.vue`**

```vue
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
```

Try it: search, filter or sort, scroll down, open an order, save a quantity of 0, correct it and save, or set a status the filter excludes.

**Instead of** a list that forgets its filter and starts at the top, focus left on `body`, or the neighbour selected because the order is gone.

**Do.**

- **Keep the state of the screen in the app**: search, filter, sort, presentation, selection. Here a reactive object; in an app a store or the route query. No component keeps it for you.
- **Filter, search and sort first**, then hand the result to the table or the list.
- **Identify records by a stable id**, never by their index or position.
- **Keep the overview mounted while the detail is open**, hidden and `inert`. The browser then keeps every scroll offset and the list its measured rows, and the way back lands on the same pixel. A presentation that is built anew (here the other one after a switch between table and list) is brought to the record with `scrollToKey(id, 'center')` after its rows are measured, or by scrolling its own container; it is not restored to a pixel.
- **Put the page back** if focusing the detail scrolled it and the record is still there: the demo remembers the page's `scrollTop` when it opens the detail.
- **Return focus once, without a second jump**: to the element that opened the detail, with `focus({ preventScroll: true })` after the record is in view. `CoarDataList` has no `focus()`: `focusKey(id)` moves its focus marker and scrolls to the record, but not the DOM focus. Return the focus to a control of your own (here **Open** above the list); `Tab` then reaches the list on that record.
- **When the record is gone from the view**, say so in a live region, select nothing else, and bring the heading of the list into view and focus it. The old page offset showed a row that is no longer there.
- In the detail, the first invalid field takes the focus after a failed save; nothing opens by itself.

**Who does what.** All of it is the app's; Cocoar has no navigation store. Where the detail goes (a side column, an own page, the place of the list) is a product decision.

### What scrolls and what stays {#what-scrolls}

Decide it before laying out the screen. The demos on this page are single components without an app shell, and the demo above keeps its table in a box of fixed height only to fit this page; this is about the app around them.

- **The app header and the navigation stay put:** they give orientation.
- **In a long work list, search, filter, sort and the table head stick under the header** once they reach the top. The page keeps one vertical scroll area: no small scroll box for the list, and no row or focus ring hidden under what sticks.
- **The page title and large metrics scroll away** with the content. Only when their values matter during the work and the header has room at that width, show them compact in the existing header: no extra height, no jump, nothing covered, and gone again when scrolled back up. Otherwise let them scroll away; whether that is worth it depends on the app and the width.

## 5. Forms and dialogs

**The question.** Does the task fit in a dialog, or does it need a page with its source beside it?

**Demo — `calm-workspace/demos/CalmForms.vue`**

```vue
<template>
  <div class="forms">
    <!-- A short task of its own: a dialog. -->
    <div class="short">
      <CoarButton variant="secondary" @click="holdOrder">Put A-2403 on hold…</CoarButton>
      <span role="status">{{ hold }}</span>
    </div>

    <!-- A longer edit that needs its source: a page (or detail area) with the source beside it. -->
    <section class="entry" :aria-labelledby="`${uid}-title`">
      <h3 :id="`${uid}-title`" class="title">Book supplier invoice</h3>
      <div class="entry__body">
        <CoarCard>
          <div class="source" role="group" aria-label="Supplier invoice">
            <strong>Papierwerk Auental</strong>
            <span class="muted">Invoice PA-58114 · 28 Nov 2026</span>
            <table class="lines">
              <tbody>
                <tr>
                  <td>Offset paper 90 g, 40 reams</td>
                  <td class="num">{{ euro.format(1460) }}</td>
                </tr>
                <tr>
                  <td>Cover board 300 g, 8 reams</td>
                  <td class="num">{{ euro.format(400) }}</td>
                </tr>
                <tr>
                  <td>Net</td>
                  <td class="num">{{ euro.format(source.net) }}</td>
                </tr>
                <tr>
                  <td>VAT 20 %</td>
                  <td class="num">{{ euro.format(source.net * 0.2) }}</td>
                </tr>
                <tr class="total">
                  <td>Total</td>
                  <td class="num">{{ euro.format(source.total) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CoarCard>

        <form class="fields" novalidate @submit.prevent="book">
          <CoarFormField label="Supplier">
            <CoarTextInput v-model="entry.supplier" />
          </CoarFormField>
          <CoarFormField
            :id="`${uid}-number`"
            label="Invoice number"
            :error="errors.number"
            required
            status-trigger="click"
          >
            <CoarTextInput v-model="entry.number" placeholder="As printed on the invoice" />
          </CoarFormField>
          <CoarFormField
            :id="`${uid}-net`"
            label="Net amount"
            :error="errors.net"
            required
            status-trigger="click"
          >
            <CoarNumberInput v-model="entry.net" :decimals="2" suffix="EUR" />
          </CoarFormField>
          <CoarFormField label="VAT rate">
            <CoarSelect v-model="entry.vat" :options="vatRates" />
          </CoarFormField>
          <CoarFormField
            label="Total"
            :warning="
              differs ? `Differs from the invoice total of ${euro.format(source.total)}.` : ''
            "
            status-trigger="click"
          >
            <CoarTextInput :model-value="euro.format(total)" readonly />
          </CoarFormField>
          <CoarFormField label="Cost account">
            <CoarSelect v-model="entry.account" :options="accounts" />
          </CoarFormField>
          <div class="actions">
            <span class="muted" role="status">{{ booked }}</span>
            <CoarButton variant="secondary" @click="discard">Discard</CoarButton>
            <CoarButton type="submit">Book invoice</CoarButton>
          </div>
        </form>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, nextTick, reactive, ref, useId } from 'vue';
import {
  CoarButton,
  CoarCard,
  CoarDialogFooter,
  CoarFormField,
  CoarNumberInput,
  CoarSelect,
  CoarTextInput,
  useDialog,
  type CoarSelectOption,
} from '@cocoar/vue-ui';

const uid = useId();
const euro = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' });

// --- The dialog: one decision, a short form, the actions together at the bottom right ---

const reasons: CoarSelectOption<string>[] = [
  { value: 'proof', label: 'Waiting for the customer’s proof approval' },
  { value: 'paper', label: 'Paper not in stock' },
  { value: 'payment', label: 'Payment outstanding' },
];

// In an app the body is usually an SFC of its own; here it is written with h() to keep one file.
const HoldForm = defineComponent({
  props: { close: { type: Function, required: true } },
  setup(props) {
    const reasonId = useId();
    const reason = ref<string | null>(null);
    const note = ref('');
    const attempted = ref(false);
    const error = computed(() => (attempted.value && !reason.value ? 'Choose a reason.' : ''));
    const submit = () => {
      attempted.value = true;
      if (error.value) return void document.getElementById(reasonId)?.focus();
      props.close(reasons.find((r) => r.value === reason.value)!.label);
    };
    return () =>
      h('div', { style: 'display: grid; gap: 16px;' }, [
        h(
          CoarFormField,
          {
            id: reasonId,
            label: 'Reason',
            required: true,
            error: error.value,
            statusTrigger: 'click',
          },
          () =>
            h(CoarSelect, {
              options: reasons,
              modelValue: reason.value,
              'onUpdate:modelValue': (v: unknown) => (reason.value = v as string | null),
            }),
        ),
        h(CoarFormField, { label: 'Note for the print floor' }, () =>
          h(CoarTextInput, {
            rows: 3,
            modelValue: note.value,
            'onUpdate:modelValue': (v: string) => (note.value = v),
          }),
        ),
        h(CoarDialogFooter, null, () => [
          h(CoarButton, { variant: 'secondary', onClick: () => props.close() }, () => 'Cancel'),
          h(CoarButton, { onClick: submit }, () => 'Put on hold'),
        ]),
      ]);
  },
});

const dialog = useDialog();
const hold = ref('');
function holdOrder() {
  dialog
    .open<string>(HoldForm, { title: 'Put A-2403 on hold', size: 's' })
    .result.then((reason) => (hold.value = reason ? `A-2403 is on hold: ${reason}.` : ''))
    .catch(() => {});
}

// --- The longer form: its source stays visible beside it ---

const source = { net: 1860, total: 2232 };
const vatRates: CoarSelectOption<number>[] = [
  { value: 0.1, label: '10 %' },
  { value: 0.2, label: '20 %' },
];
const accounts: CoarSelectOption<string>[] = [
  { value: '5010', label: '5010 · Paper and board' },
  { value: '5020', label: '5020 · Inks and plates' },
];
const empty = () => ({
  supplier: 'Papierwerk Auental',
  number: '',
  net: null as number | null,
  vat: 0.2 as number | null,
  account: '5010' as string | null,
});
const entry = reactive(empty());
const attempted = ref(false);
const booked = ref('');

const total = computed(() => Math.round((entry.net ?? 0) * (1 + (entry.vat ?? 0)) * 100) / 100);
const differs = computed(() => entry.net !== null && total.value !== source.total);
const errors = computed(() => ({
  number: attempted.value && !entry.number.trim() ? 'Enter the invoice number.' : '',
  net: attempted.value && !(entry.net !== null && entry.net > 0) ? 'Enter the net amount.' : '',
}));

async function book() {
  attempted.value = true;
  booked.value = '';
  await nextTick();
  const first = (['number', 'net'] as const).find((key) => errors.value[key]);
  if (first) return void document.getElementById(`${uid}-${first}`)?.focus();
  booked.value = `Invoice ${entry.number} booked.`;
}

function discard() {
  Object.assign(entry, empty());
  attempted.value = false;
  booked.value = '';
}
</script>

<style scoped>
.forms {
  display: grid;
  gap: var(--coar-spacing-xl);
  /* The focus ring of a field in error lies outside its red border, in the focus colour. */
  --coar-focus-color: var(--coar-text-neutral-primary);
}

.short {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--coar-spacing-s);
}

.title {
  margin: 0 0 var(--coar-spacing-s);
  font-size: inherit;
  font-weight: 600;
}

/* Beside each other where there is room, the source above the form where there is not. */
.entry {
  container-type: inline-size;
}

.entry__body {
  display: grid;
  gap: var(--coar-spacing-l);
}

@container (min-width: 44rem) {
  .entry__body {
    grid-template-columns: minmax(16rem, 2fr) 3fr;
    align-items: start;
  }
}

.source {
  display: grid;
  gap: var(--coar-spacing-xs);
}

.lines {
  border-collapse: collapse;
  margin-top: var(--coar-spacing-s);
}

.lines td {
  padding-block: 2px;
}

.total td {
  font-weight: 600;
}

.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: var(--coar-spacing-m);
}

.actions {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--coar-spacing-s);
}

.actions .muted {
  margin-inline-end: auto;
}

.muted {
  color: var(--coar-text-neutral-secondary);
}

.num {
  text-align: end;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  padding-inline-start: var(--coar-spacing-m);
}
</style>
```

**Instead of** a long form in a modal over the document it is typed from, actions spread over the form, a message row under every field that pushes the form down, or a popover that opens by itself over the next field.

**Do.**

- **A short task of its own** fits a dialog (`useDialog().open()`), with its actions in `CoarDialogFooter`.
- **A longer edit** goes on a page or into the detail area, with the source it is typed from visible at the same time: beside it where there is room, above it where there is not (a container query in the demo).
- **Labels above, groups by heading and space.** Actions together at the bottom right, the confirming one last.
- **Errors at the field.** With `status-trigger="click"` the field shows a red icon before the label and a red border; the message opens only when the icon is clicked, tapped or pressed. After a failed save the app focuses the first invalid field (`id` on `CoarFormField`, then `document.getElementById(id)?.focus()`). A warning, such as a total that differs from the source, does not block saving.

There is no limit on the number of fields or the size of a dialog: the task decides.

**Who does what.** The theme draws field borders and the focus ring; `CoarFormField` the icon, border, messages and their announcement. Validation rules, the first invalid field and dialog or page are the app's.

## 6. Colour, brand and dark mode

**The question.** Does the screen work with another brand, and in dark mode on the surfaces it really uses?

**Demo — `calm-workspace/demos/CalmBrands.vue`**

```vue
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
```

**Instead of** a status told by colour only, a brand colour on status text, or a dark mode that only inverts the light one.

**Do.** Status colour goes on the status text only (`--coar-text-semantic-*-bold`), and a word, a sign or a symbol carries the meaning without colour. The accent surface marks selection and the lead value, nothing else. Product colours are free: `CoarThemeScope` with another `accent` changes the brand of one area, without touching the theme of the page, and its `mode` shows the area light or dark. Check light and dark separately, on page, card, tinted row and selected row: normal, hover, focus, selection, error, selection with focus.

**Who does what.** The theme derives every shade of light and dark from the base colours. The preset's starting values meet the contrasts listed with [the preset](./app-look.md#_1-start-from-a-preset); a changed accent or changed surfaces need the check again. Where a colour is used, and what carries meaning besides it, is the app's.

## Checks before you ship

- Every task by keyboard alone, and by touch (tap to select, a separate control to open).
- Light and dark, at a narrow width (a scroll container for wide tables, the source above the form).
- A focus ring of at least 3:1 against page, row and selection; status and selection recognisable in greyscale.
- Zero, missing and unchanged values; an empty search result; a failed save; a record that leaves the view.
- The way back: search, filter, sort, scroll position, selection and focus as before.
- Scroll for real, in the overview and in an opened detail, with long realistic content, wide and narrow: what sticks, how it changes, where focus lands and the way back. Look for content that sticks out of a card or a table (the last column on the right, the actions) or controls cut off; a check of the page's `scrollWidth` misses these. A part that scrolls on its own is fine when it is meant to, never hidden by clipping. Such a finding is a bug of the app, not a reason to change a component. Without a browser, say that this was not checked.
