---
description: "CoarTable — lightweight styled table wrapper with striped, plain and bordered variants, separated rows, compact padding, hover highlighting and rich cell content"
devices: { desktop: ready, tablet: ready, phone: partial }
devicesNote: "Wide tables need a scroll container from the host; nothing wraps them for narrow screens."
---

# Table

A lightweight table wrapper that provides consistent styling, alternating row colors, and proper alignment out of the box. Use it whenever you need to present structured data -- user lists, order histories, configuration settings, or comparison grids.

```ts
import { CoarTable } from '@cocoar/vue-ui';
```

## Basic Usage

Wrap standard `thead`, `tbody`, `tr`, `th`, and `td` elements. Alternating row colors are applied automatically to improve readability in longer datasets.

<preview path="./table/demos/TableBasic.vue" />

## Rich Cells

Table cells aren't limited to plain text. Embed avatars, tags, badges, and other components directly in cells to create information-dense but scannable rows.

<preview path="./table/demos/TableRichCells.vue" />

## Variants

The default striped style works well for most tables. Switch to `plain` for a minimal look, or `bordered` when you need explicit cell boundaries -- useful for dense data or comparison tables.

<preview path="./table/demos/TableVariants.vue" />

## Separated rows <Badge type="warning" text="Preview" /> {#separated}

`separated` draws every body row as a tinted band of its own, with a small joint between rows instead of stripes or rule lines. The tint runs through wide columns, only the outer cells of a row are rounded, and header, caption and footer stay on the page surface. It takes precedence over `variant` (switch it off and the variant applies again); `compact` and `hover` still work. It is still a native table: the rows get no role, no tab stop and no click handler, and a table nested in a cell keeps its own look.

<preview path="./table/demos/TableSeparated.vue" />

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
| `separated` <Badge type="warning" text="Preview" /> | `boolean` | `false` | [Separated rows](#separated); takes precedence over `variant` |

### Slots

| Slot | Description |
|------|-------------|
| `default` | Native thead/tbody/tr/th/td elements |
