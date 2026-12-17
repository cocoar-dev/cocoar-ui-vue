<!-- Generated from apps/docs/components/table.md by apps/docs/scripts/sync-skill.mjs. Do not edit; edit the docs page. -->

# Table

**Devices:** desktop ready · tablet ready · phone partial — Wide tables need a scroll container from the host; nothing wraps them for narrow screens.

A lightweight table wrapper that provides consistent styling, alternating row colors, and proper alignment out of the box. Use it whenever you need to present structured data -- user lists, order histories, configuration settings, or comparison grids.

```ts
import { CoarTable } from '@cocoar/vue-ui';
```

## Basic Usage

Wrap standard `thead`, `tbody`, `tr`, `th`, and `td` elements. Alternating row colors are applied automatically to improve readability in longer datasets.

**Demo — `table/demos/TableBasic.vue`**

```vue
<template>
  <CoarTable>
    <thead>
      <tr>
        <th>ID</th>
        <th>Name</th>
        <th>Email</th>
        <th>Role</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="user in users" :key="user.id">
        <td>{{ user.id }}</td>
        <td>{{ user.name }}</td>
        <td>{{ user.email }}</td>
        <td>{{ user.role }}</td>
        <td>
          <CoarTag :variant="statusVariant[user.status]" size="s">{{ user.status }}</CoarTag>
        </td>
      </tr>
    </tbody>
  </CoarTable>
</template>

<script setup lang="ts">
import { CoarTable, CoarTag } from '@cocoar/vue-ui';

const users = [
  { id: 1, name: 'Alice Johnson', role: 'Admin', status: 'active', email: 'alice@example.com' },
  { id: 2, name: 'Bob Smith', role: 'Editor', status: 'active', email: 'bob@example.com' },
  { id: 3, name: 'Carol White', role: 'Viewer', status: 'pending', email: 'carol@example.com' },
  { id: 4, name: 'David Brown', role: 'Editor', status: 'inactive', email: 'david@example.com' },
  { id: 5, name: 'Eva Martinez', role: 'Admin', status: 'active', email: 'eva@example.com' },
];

const statusVariant: Record<string, 'success' | 'warning' | 'neutral'> = {
  active: 'success',
  pending: 'warning',
  inactive: 'neutral',
};
</script>
```

## Rich Cells

Table cells aren't limited to plain text. Embed avatars, tags, badges, and other components directly in cells to create information-dense but scannable rows.

**Demo — `table/demos/TableRichCells.vue`**

```vue
<template>
  <CoarTable>
    <thead>
      <tr>
        <th>User</th>
        <th>Role</th>
        <th>Status</th>
        <th>Notifications</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="user in users" :key="user.id">
        <td>
          <div style="display: flex; align-items: center; gap: 8px;">
            <CoarAvatar :name="user.name" size="s" />
            <div>
              <div style="font-size: 14px; font-weight: 600;">{{ user.name }}</div>
              <div style="font-size: 14px; color: #64748b;">{{ user.email }}</div>
            </div>
          </div>
        </td>
        <td>{{ user.role }}</td>
        <td><CoarTag :variant="statusVariant[user.status]" size="s">{{ user.status }}</CoarTag></td>
        <td><CoarBadge v-if="user.status === 'active'" variant="error" size="s" :content="user.notifs" /></td>
      </tr>
    </tbody>
  </CoarTable>
</template>

<script setup lang="ts">
import { CoarTable, CoarTag, CoarAvatar, CoarBadge } from '@cocoar/vue-ui';

const users = [
  { id: 1, name: 'Alice Johnson', role: 'Admin', status: 'active', email: 'alice@example.com', notifs: 3 },
  { id: 2, name: 'Bob Smith', role: 'Editor', status: 'active', email: 'bob@example.com', notifs: 7 },
  { id: 3, name: 'Carol White', role: 'Viewer', status: 'pending', email: 'carol@example.com', notifs: 0 },
  { id: 4, name: 'David Brown', role: 'Editor', status: 'inactive', email: 'david@example.com', notifs: 0 },
  { id: 5, name: 'Eva Martinez', role: 'Admin', status: 'active', email: 'eva@example.com', notifs: 2 },
];

const statusVariant: Record<string, 'success' | 'warning' | 'neutral'> = {
  active: 'success',
  pending: 'warning',
  inactive: 'neutral',
};
</script>
```

## Variants

The default striped style works well for most tables. Switch to `plain` for a minimal look, or `bordered` when you need explicit cell boundaries -- useful for dense data or comparison tables.

**Demo — `table/demos/TableVariants.vue`**

```vue
<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div>
      <p style="margin: 0 0 4px; font-size: 13px; color: #64748b;">Default (striped)</p>
      <CoarTable>
        <thead><tr><th>Name</th><th>Value</th></tr></thead>
        <tbody>
          <tr><td>Alpha</td><td>1</td></tr>
          <tr><td>Beta</td><td>2</td></tr>
          <tr><td>Gamma</td><td>3</td></tr>
        </tbody>
      </CoarTable>
    </div>
    <div>
      <p style="margin: 0 0 4px; font-size: 13px; color: #64748b;">Bordered</p>
      <CoarTable variant="bordered">
        <thead><tr><th>Name</th><th>Value</th></tr></thead>
        <tbody>
          <tr><td>Alpha</td><td>1</td></tr>
          <tr><td>Beta</td><td>2</td></tr>
          <tr><td>Gamma</td><td>3</td></tr>
        </tbody>
      </CoarTable>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CoarTable } from '@cocoar/vue-ui';
</script>
```

## Separated rows (Preview) {#separated}

`separated` draws every body row as a tinted band of its own, with a small joint between rows instead of stripes or rule lines. The tint runs through wide columns, only the outer cells of a row are rounded, and header, caption and footer stay on the page surface. It takes precedence over `variant` (switch it off and the variant applies again); `compact` and `hover` still work. It is still a native table: the rows get no role, no tab stop and no click handler, and a table nested in a cell keeps its own look.

**Demo — `table/demos/TableSeparated.vue`**

```vue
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
```

- **Selection belongs to the app.** Put a real control in the row (a button with `aria-pressed`, a checkbox or a link) and mark the selected row with `data-selected` (`:data-selected="isSelected"`; `"false"` counts as not selected). The row then gets the accent surface and accent text, and keeps it under the pointer. The accent surface differs from the row tint mostly in hue, so give the row a second, non-colour sign too, such as the ✓ in the demo.
- **Focus stays on the control.** The table draws no focus of its own; the ring of the focused button or link is the theme's focus colour. On the selected row it can fall below 3:1 against the accent surface (about 2:1 in the default theme), so the demo sets `--coar-focus-color` on its tables to the text colour: the ring then stands out from the row and from the selection.
- **Row headers** (`th scope="row"`) read as the first cell of the row: the row tint, the cells' size, no capitals.
- **Hover** tints the row only on devices with a pointer that can hover; `:hover="false"` switches it off.
- **Compact** (`compact`) sets 6 px above and below instead of 10 px; the joint stays.
- **Empty state:** a single cell with `colspan` over all columns is rounded on all sides.
- **Not supported:** `rowspan`. A spanning cell covers both rows and the joint between them, and the next row starts with a rounded cell in the middle of the table.
- **On a card:** the rows use `--coar-background-neutral-secondary`, the surface of a neutral `CoarCard` too, where they would disappear. Set the row surface on the table itself, `style="--coar-table-row-surface: var(--coar-background-neutral-primary)"` (second table of the demo); hover, selection and focus stay as they are, and tables elsewhere keep the default.
- **Narrow screens:** nothing changes the table's semantics. Wrap a wide table in a scroll container, or show the same records as a list.

CSS variables of `separated`, set on the table: `--coar-table-row-surface` (tint of the rows, default `--coar-background-neutral-secondary`), `--coar-table-row-gap` (joint between rows, default `--coar-spacing-xs`), `--coar-table-row-pad-y` (padding above and below the cells, default 10 px, 6 px with `compact`) and `--coar-table-row-radius` (outer corners of a row, default `--coar-radius-xl`). Horizontal padding follows `--coar-table-cell-padding` as in the other variants.

## API

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `variant` | `'default' \| 'plain' \| 'bordered'` | `'default'` | Table style variant |
| `compact` | `boolean` | `false` | Use compact cell padding |
| `hover` | `boolean` | `true` | Highlight rows on hover |
| `separated` (Preview) | `boolean` | `false` | [Separated rows](#separated); takes precedence over `variant` |

### Slots

| Slot | Description |
|------|-------------|
| `default` | Native thead/tbody/tr/th/td elements |
