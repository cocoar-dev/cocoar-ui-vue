---
description: "CoarDataList — virtualized, searchable, sortable record list with a free multi-line item template, key-based selection, grouping and a headless useDataListModel composable"
devices: { desktop: ready, tablet: partial, phone: planned }
devicesNote: "Item menus open on right-click and multi-select needs modifier keys, so both are hard to reach by touch."
---

# Data List

A list of records where **you own the row layout**. Where [`CoarDataGrid`](/components/data-grid) squeezes every field into a column, `CoarDataList` gives each record a free-form, multi-line template — the right tool when a notebook screen would otherwise show a dozen tiny columns and a horizontal scrollbar. It brings the parts a hand-rolled list keeps reinventing: virtual scrolling with measured row heights, search, a sort menu, keyboard and pointer selection, grouping, and an empty state.

```ts
import { CoarDataList, useDataList, useDataListModel } from '@cocoar/vue-ui';
import type { CoarDataListSortOption, CoarDataListSort, CoarDataListKey } from '@cocoar/vue-ui';
```

Two ways to configure it: **props + `v-model`** for simple lists, or the **fluent builder** from `useDataList()` — the same pattern as `CoarGridBuilder` and `useTree()` — which also gives you declarative context menus and an imperative `api`.

## Builder API

`useDataList<T>()` returns `{ builder, api }`. Configure data, behaviour, appearance, handlers and context menus in one chain; the template is just `<CoarDataList :builder>` plus your item slot. The list renders the `<CoarContextMenu>` itself.

<preview path="./data-list/demos/BuilderDataList.vue" />

```ts
const { builder, api } = useDataList<Order>();

builder
  .items(orders)                                  // array, ref or getter
  .itemKey((o) => o.number)
  .filter((o) => !o.archived)
  .searchBy(['number', 'customer'])
  .sortOption('placed', 'Date', { defaultDirection: 'desc' })
  .sortOption('total', 'Total', { by: (o) => o.total })
  .sort({ key: 'placed', direction: 'desc' })     // initial value, or your own Ref
  .groupBy((o) => (o.paid ? 'Paid' : 'Open'))
  .selection('multiple')
  .showSearch().showSort().searchHighlight()
  .dividers().bordered().height('22rem')
  .onItemActivate((e) => open(e.item))
  .itemMenu((order, selectedItems) => [
    { label: 'Open', icon: 'external-link', onClick: () => open(order) },
    'divider',
    { label: `Archive ${selectedItems.length}`, danger: true, onClick: archive },
  ])
  .viewportMenu(() => [{ label: 'Select all', onClick: () => api.selectAll() }]);
```

Every setter accepts a plain value, a `Ref`, or a getter, and setters called after mount re-render the list. Boolean setters default to `true` (`.showSearch()` ≡ `.showSearch(true)`). `.search()`, `.sort()` and `.selected()` take either an initial value or your own writable `Ref` — pass the ref when other UI (a view-mode toggle, a URL query) shares the state.

### Context menus

`.itemMenu((item, selectedItems) => entries)` fires on right-click / long-press of an item. The item under the pointer is selected first unless it already was, so `selectedItems` is what a bulk action should operate on. `.viewportMenu(() => entries)` fires on the empty area. Entries are `{ label, icon?, danger?, disabled?, onClick }` or the literal `'divider'`. Setting `.onItemContextMenu(handler)` hands you the raw event instead and bypasses `itemMenu`.

### `api`

| Member | Description |
|--------|-------------|
| `select(key, mode?)`, `selectAll()`, `clearSelection()`, `isSelected(key)` | Selection actions (`mode`: `'replace'` default, `'toggle'`, `'range'`) |
| `scrollToKey(key, align?)`, `scrollToIndex(index, align?)`, `focusKey(key)` | Scrolling and focus |
| `invalidateMeasurements(key?)` | Forget measured heights after a layout change the list cannot observe |
| `selected`, `search`, `sort` | The builder's writable refs |
| `selectedItems`, `items`, `count`, `total` | Readonly computed refs, live once mounted |

Actions called before `<CoarDataList>` mounts warn and do nothing; move them into `onMounted` or an event handler.

## Basic (props)

Search, sort menu, multi-select, search-hit highlighting. The `item` slot renders a two-line ticket; its layout, fields and container-query breakpoints belong to the consumer. The control below the list switches the `gap` between rows — try it with a wide gap, the rows stay measured and aligned.

<preview path="./data-list/demos/BasicDataList.vue" />

```vue
<CoarDataList
  v-model:search="search"
  v-model:sort="sort"
  v-model:selected="selected"
  :items="tickets"
  :item-key="(t) => t.id"
  :search-by="['title', 'customer', 'assignee']"
  :sort-options="sortOptions"
  selection="multiple"
  show-search
  show-sort
  search-highlight
  dividers
  bordered
  @item-activate="open"
>
  <template #item="{ item, selected }">
    <!-- any markup; the list only adds padding, hover, selection and focus -->
  </template>
</CoarDataList>
```

### Writing the item template

The list owns the **box** around each record; the template owns everything **inside** it.

| The list decides | The template decides |
|---|---|
| Row/tile position, width and virtualization; tiles in a row are equal-width columns and stretch to the tallest | Everything inside the box: markup, layout, fields, images, typography, colours of the content, inline buttons or checkboxes |
| Box padding (`density`), `gap` between rows, dividers, tinted rows (`separated`), card border and radius (`tileCards`) | Its own height — one line, three lines, varying per record; it is measured |
| Hover, selected, focus and drag styling of the box, drop indicators, cursor | How to *show* state: react to the slot props `selected`, `focused`, `dragging`, `expanded`, `depth`, `hasChildren` |
| Chevron gutter, indent, guide lines, band frame and elevation for nested lists | Own expand controls via `toggleExpanded()` (hide the built-in ones with `hideExpandToggle`), own selection controls via `select()` / `toggle()` |
| Roles, ARIA, keyboard, selection and drag behaviour | Whether a click inside should *not* select the row: stop it with `@click.stop` |

Rules that follow from the split:

- **No margins on the template root.** The list measures the box, margins are outside it and would make rows overlap. Use padding inside the template, or `gap` on the list.
- **Don't position the root.** Rows are positioned by the list; use `position: relative` on your root only to place children inside it.
- **Don't draw the box.** A border or background on the template root doubles with the list's card, hover and selection styling. Style content, not the container — or switch `tileCards` off and draw your own card, accepting that hover and selection then only tint it.
- **Width is not yours in the grid.** Tiles share the row's columns; per-item spans are a possible later addition, not a template concern.
- **Interactive children are safe.** Buttons, links and inputs inside the template never start a drag; clicks on them still bubble to the row unless stopped.
- Keep `min-width: 0` on flex/grid children that should truncate, and use **container queries** (`container-type: inline-size` on the root) rather than viewport media queries — the same template then adapts inside a narrow side panel.
- Render a checkbox bound to `toggle()` when touch users should multi-select without modifier keys; rows have no built-in actions column, so put a "…" button in the template or handle `item-contextmenu`.

CSS variables the list exposes: `--coar-data-list-gap`, `--coar-data-list-row-surface` (row tint with `separated`), `--coar-data-list-indent`, `--coar-data-list-padding` (inner padding of the scroll area), `--coar-data-list-item-pad-x` / `-pad-y` (box padding per density); `--coar-data-list-depth` is set on nested rows and can be read by the template.

### Owning the box too: `unstyledItems`

When the template should be the *whole* item, set `unstyledItems` (builder: `.unstyledItems()`). The list then draws nothing around a record — no padding, hover, selection, focus, dividers or card — and keeps only what a template cannot do itself: position, measurement, the drop indicators and the row gap. State arrives through the slot props (`selected`, `focused`, `dragging`, `expanded`, `hasChildren`, `depth`), actions through `select()`, `toggle()`, `toggleExpanded()` and the `api`. Draw the focus state: the keyboard focus marker is now yours to show.

<preview path="./data-list/demos/UnstyledDataList.vue" />

### Separated rows <Badge type="warning" text="Preview" /> {#separated}

`separated` (builder: `.separated()`) draws every row of the list layout as a tinted band of its own, with a joint between rows instead of dividers. Use it rather than `unstyledItems` when a row should only *look* separated: hover, selection, focus, keyboard, drag and nesting stay the list's, and the template keeps to the content.

<preview path="./data-list/demos/SeparatedDataList.vue" />

- **The joint is `gap`.** It defaults to `--coar-spacing-xs` here; any `gap`, `0` included, replaces it. The joint is part of the measured row, so nothing overlaps.
- **Padding is the density's.** For multi-line entries set `--coar-data-list-item-pad-y` on the list (6 px in the [Calm Workspace](/guide/calm-workspace#_2-rows-surfaces-and-selection) demos); rows are measured, so any height works.
- **States:** hover tints the row on devices with a pointer that can hover, the selection keeps the accent surface and accent text, the focus marker becomes a 2 px ring inside the row. The selection differs from the tint mostly in hue: give the template a second, non-colour sign from the slot prop `selected`, like the ✓ in the demo. The ring has the theme's focus colour, which can fall below 3:1 against the selection; the demo sets `--coar-focus-color` on its lists to the text colour.
- **On a card:** the rows use `--coar-background-neutral-secondary`, the surface of a neutral `CoarCard` too. Set `--coar-data-list-row-surface` on the list, e.g. to `var(--coar-background-neutral-primary)` (second list of the demo).
- **What wins:** `unstyledItems` wins (the template owns the box), dividers are left out, and the grid layout ignores `separated`: tiles keep their own look, switching back to the list brings the rows back.
- **Nested lists and groups:** child rows are tinted and indented per level; group headings stay untinted. `disabled` keeps the tint and drops the hover.
- **Fractional row heights:** measured heights are rounded up to whole pixels, so a row of, say, 70.5 px adds half a pixel to its joint.

## Selection and context menu

`selection` is `'none'` (default), `'single'` or `'multiple'`. Click replaces, `Ctrl`/`⌘`-click toggles, `Shift`-click selects a range; the keyboard mirrors this (see [Keyboard](#keyboard)). Right-clicking an unselected item selects it first, so a context menu always acts on the item under the pointer.

<preview path="./data-list/demos/SelectionDataList.vue" />

## Grid layout

`layout="grid"` flows the same records into tiles: as many per row as fit `tileMinWidth`, always in exact data order — a tile grid is a list that wraps. Search, sort, grouping, selection, context menus and the `api` work identically, so a list/grid toggle is one setter or prop. The item slot is unchanged; give the template a second shape for tiles as the demo does.

<preview path="./data-list/demos/GridDataList.vue" />

```ts
builder.layout(layoutRef).tileMinWidth('11rem').gap(8)
```

Rows are still virtualized and measured — tiles in one row share the height of the tallest. Group headings take a full row. `dividers` only apply to list rows; use `gap` for spacing between tiles. Layouts that give up the data order for the visuals (masonry) are deliberately not part of this component. Nested children in the grid open in a band under the row, see [Nesting in the grid layout](#nesting-in-the-grid-layout).

## Nested lists

`children` returns an item's sub-items and the list becomes a tree of lists: every child level is a list of its own — same template, own sorting, own layout — shown under its expanded parent. The exact order is kept on every level.

<preview path="./data-list/demos/NestedDataList.vue" />

```ts
builder
  .children((task) => task.subTasks, (level) =>
    level.sortOption('due', 'Due date').sort({ key: 'due', direction: 'asc' }),   // child levels
  )
  .sortOption('title', 'Title').sort({ key: 'title', direction: 'asc' })          // top level
  .expanded(expandedRef)                                                          // v-model:expanded
```

- **Own configuration per level.** The `configure` callback of `.children()` receives a level builder: `sortOptions`, `sortOption`, `sort`, `layout`, `tileMinWidth`. Without it, child levels inherit the top level's sort and layout; `sort(null)` keeps their input order. A list may nest grid children and a grid may nest list rows.
- **Drawing.** The list draws the structure so the template stays free: a chevron gutter (leaves get the same space so text aligns), an indent per level (`nestingIndent`) and, with `nestingStyle: 'lines'` (default), a guide line per ancestor. `hideExpandToggle` removes the chevrons when the template toggles itself via the `toggleExpanded()` slot prop.
- **Search** keeps a parent whose descendants match and opens it while the query is active; a parent matching by itself does not force its children open.
- **Selection** stays flat and key-based; selecting a parent does not select its children.
- **Keyboard:** `→` expands a parent or steps into its first child, `←` collapses or jumps to the parent.
- **Drag & drop** gains a third position: the middle of a row means **inside** — the row becomes the new parent. Drop events carry `parentKey`, and `toIndex` / `afterKey` / `beforeKey` refer to the destination's siblings. `canNest(item, parent)` and `maxDepth` veto nesting; an item can never be dropped into its own subtree. Keyboard moves stay among siblings.

The `api` adds `expand`, `collapse`, `toggleExpanded`, `expandAll`, `collapseAll` and the `expanded` ref.

### Nesting in the grid layout

Tiles never move sideways when something expands. The children of an expanded tile open in a **band under that tile's row**, framed like a folder hanging from its tab: with `tileCards` the tile is drawn as a card whose bottom edge opens into the band. The band's rows use the child level's layout — tiles by default, or list rows with `level.layout('list')` — and can nest further bands.

<preview path="./data-list/demos/NestedGridDataList.vue" />

```ts
builder
  .layout('grid').tileMinWidth('10rem').tileCards().bandElevated()
  .children((entry) => entry.children, (level) => level.layout('list'))   // rows under the tile row
```

The other tiles of the row keep their `gap` to the band; only the expanded card reaches down to it, so card and band read as one frame around parent and children. `bandElevated` lifts that frame with a shadow — give the scroll area some inner room for it with the CSS variable `--coar-data-list-padding` on the list (the demo uses `var(--coar-spacing-m)`).

Because a band hangs from one tab, **one expanded parent per row** is the rule: expanding a second tile in the same row collapses the first (the most recently expanded wins). Parents in different rows may be open at the same time, and the rule re-applies when the column count changes. In the list layout any number of parents may be open.

Reading order: a band follows its parent's whole row, so the children come after the parent's row-mates rather than right after the parent — the one deliberate deviation from the data order, made for readability. Range selection (`Shift`) still follows the data order.

Keyboard in the grid: `↓` moves into the band (keeping the column), `↑` back out, `+` / `-` expand and collapse the focused tile.

## Reordering with drag & drop

Opt in with `reorderable`. Users drag one item or the whole selection; the list shows an insertion line and reports the result — it **never mutates your data**. Lists sharing a `dragGroup` accept each other's items, which is all a board needs: three columns, three lists.

<preview path="./data-list/demos/ReorderDataList.vue" />

```ts
builder
  .reorderable()
  .dragEngine('auto')            // 'native' | 'pointer' | 'auto'
  .dragGroup('board').dragId('backlog')
  .onReorder((e) => { /* same list: move e.items after e.afterKey */ })
  .onItemsAdd((e) => { /* from another list: insert e.items after e.afterKey */ })
  .onItemsRemove((e) => { /* another list accepted e.items: remove them */ });
```

The drop payload names the **visible neighbours** of the insertion point (`afterKey`, `beforeKey`) plus `toIndex` among the visible items. Neighbours stay correct while a search hides rows, so apply the move relative to `afterKey` rather than by index. With `groupBy`, `group` carries the heading the items were dropped into.

**Rules**

- Reordering is off on a sorted level — the dragged order would be gone after the next re-sort. This is judged **per level**: sorted parents with manually ordered children (`childLevel: { sort: null }`) let you drag the children but not the parents. Drops from other lists are still accepted and append, and dropping **inside** a row still works on a sorted level: re-parenting changes structure, not order.
- `canDrag(item)` vetoes single items; `canDrop(payload)` and `dragAccept` veto incoming drops.
- Keyboard: `Ctrl`+`X` grabs the focused item (or selection), arrows / `Home` / `End` move the insertion line, `Ctrl`+`V` or `Enter` drops, `Escape` cancels.

### Drag engines

| Engine | Input | Interoperable with | Use when |
|---|---|---|---|
| `native` (default) | mouse via HTML5 drag events | `CoarTree`, `CoarListbox`, other HTML5 targets | desktop apps |
| `pointer` | mouse, pen, touch (long-press) | other data lists only | tablets, touch-first views |
| `auto` | picks `pointer` on coarse-pointer devices | — | one setting for both |

The engine is a prop, so an app can decide at runtime (a device check, a user setting). It is the shared `useDragDrop` engine — `CoarListbox` offers the same `dragEngine` prop, so lists and listboxes on the pointer engine can exchange items. **Accepting OS files** (`acceptsFiles` → `files-drop`) is a plain native drop listener and works with either engine.

## Grouping

`groupBy` returns a group name per item; groups render with a heading (customisable via the `group-header` slot) and are ordered by `sortGroups` (`'asc'` by default). Sorting applies inside each group.

<preview path="./data-list/demos/GroupedDataList.vue" />

## Large lists

Every list is virtualized — only the rows in and around the viewport exist in the DOM. `item-size` is the **estimate** used before a row has been measured; pick something close to the typical row so the scrollbar does not jump. Twenty thousand rows with mixed heights:

<preview path="./data-list/demos/LargeDataList.vue" />

Group headings scroll with the content (they are not sticky), and browser find-in-page only sees rendered rows.

## Headless: `useDataListModel`

The component is a thin renderer over `useDataListModel`, which owns the pipeline **filter → search → sort → group** and key-based selection. Use it directly when you render something other than a vertical list — cards, a kanban column, a map sidebar — and still want the same search, sort and selection semantics.

<preview path="./data-list/demos/HeadlessDataList.vue" />

```ts
const list = useDataListModel<Product>({
  items: products,                 // array, ref or getter
  itemKey: (p) => p.sku,
  search,                          // Ref<string>
  searchBy: ['name', 'sku'],
  sort: computed(() => ({ key: sortKey.value, direction: 'asc' })),
  sortOptions,
  selectionMode: 'multiple',
});

list.items.value          // visible, ordered
list.select(sku, 'toggle')
list.selectedItems.value
```

## Sorting

`sortOptions` describes the sort menu. Each option compares `item[key]`, or the value returned by `by`, or uses a full `compare` function:

```ts
const sortOptions: CoarDataListSortOption<Ticket>[] = [
  { key: 'title', label: 'Title' },                                   // item.title
  { key: 'due', label: 'Due date', by: (t) => t.dueDate },            // extractor
  { key: 'priority', label: 'Priority', defaultDirection: 'desc' },   // menu picks desc first
  { key: 'smart', label: 'Smart', compare: (a, b) => rank(a) - rank(b) },
];
```

Values are compared with `Intl.Collator` for the active language (`useI18n().language`): numeric strings sort naturally (`item 9` before `item 10`), case and diacritics are ignored, numbers and dates compare as such, and `null`/`undefined` sort last in ascending order. Sorting is stable, so ties keep the input order. The same comparator is exported as `createValueComparator(locale)`.

## Search

The query is split on whitespace into terms; **every term must occur** in the item's search text. Matching is case-insensitive and diacritic-insensitive (`cafe` finds `Café`). The search text comes from `searchBy`:

| `searchBy` | Search text |
|---|---|
| omitted | every own string, number and boolean property, joined |
| `['title', 'customer']` | those properties, joined |
| `(item) => string` | whatever you return |

`search-highlight` marks matches in the rendered rows through the CSS Custom Highlight API (`::highlight(coar-data-list-search)`); browsers without it show no highlight. The utilities `normalizeSearchText`, `searchTerms` and `matchesSearchTerms` are exported for custom filters.

## Keyboard

The scroll area is the single tab stop; a focus marker moves between items.

| Key | Action |
|---|---|
| `↓` / `↑` | Move focus by one row (one tile row in grid layout); selects the focused item unless `Ctrl` is held; `Shift` extends the range |
| `→` / `←` | Tile rows: move focus by one tile. List rows: expand / step into the first child, collapse / jump to the parent |
| `+` / `-` | Expand / collapse the focused item (any layout) |
| `Home` / `End` | First / last item |
| `PageDown` / `PageUp` | Move by one viewport |
| `Space` | Toggle the focused item |
| `Enter` | `item-activate` |
| `Ctrl`/`⌘` + `A` | Select all visible items (multiple) |
| `Ctrl`+`X` → arrows → `Ctrl`+`V` / `Enter` | Grab, move, drop (`reorderable`); `Escape` cancels |

ARIA: `role="listbox"` with `option` children when selection is enabled, `role="list"` / `listitem` otherwise.

## API

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `builder` | `DataListBuilder<T>` | — | Fluent builder from `useDataList()`. When set, the other config props and the `v-model`s are ignored |
| `items` | `T[]` | `[]` | Records to display |
| `itemKey` | `(item: T) => string \| number` | — | Stable identity (required in props-mode). Must be unique across all levels — selection, focus, measured heights and drag & drop are stored under it; duplicates warn in DEV |
| `searchBy` | `(keyof T)[] \| (item: T) => string` | all primitive props | Text the search matches against |
| `filter` | `(item: T) => boolean` | — | Predicate applied before the search |
| `sortOptions` | `CoarDataListSortOption<T>[]` | `[]` | Sort menu entries |
| `groupBy` | `(item: T) => string` | — | Group items under headings |
| `sortGroups` | `'asc' \| 'desc' \| 'none' \| (a, b) => number` | `'asc'` | Group order |
| `selection` | `'none' \| 'single' \| 'multiple'` | `'none'` | Selection behaviour |
| `showSearch` | `boolean` | `false` | Search input in the toolbar |
| `showSort` | `boolean` | `false` | Sort control in the toolbar (needs `sortOptions`) |
| `searchPlaceholder` | `string` | `'Search…'` | Placeholder of the search input |
| `searchHighlight` | `boolean` | `false` | Highlight matches in rendered rows |
| `layout` | `'list' \| 'grid'` | `'list'` | Rows, or tiles wrapping in data order |
| `tileMinWidth` | `number \| string` | `'14rem'` | Minimum tile width in grid layout; decides the column count |
| `density` | `'s' \| 'm' \| 'l'` | `'m'` | Row padding |
| `dividers` | `boolean` | `false` | Line between rows (list layout) |
| `gap` | `number \| string` | — | Space between rows (px number or CSS length); use this, not a template margin |
| `bordered` | `boolean` | `false` | Border around the list |
| `elevated` | `boolean` | `false` | Elevation shadow |
| `height` | `string` | fills parent | Fixed height of the scroll area |
| `itemSize` | `number` | `56` | Estimated row height in px (rows are measured) |
| `overscan` | `number` | `5` | Rows rendered beyond the viewport |
| `emptyText` | `string` | `'No items'` | Text when nothing is visible |
| `ariaLabel` | `string` | — | Accessible name of the list |
| `disabled` | `boolean` | `false` | Blocks interaction |
| `reorderable` | `boolean` | `false` | Drag & drop reordering and accepting drops |
| `dragEngine` | `'native' \| 'pointer' \| 'auto'` | `'native'` | How drags are tracked (see [Drag engines](#drag-engines)) |
| `canDrag` | `(item: T) => boolean` | — | Per-item drag veto |
| `dragGroup` | `string` | — | Lists sharing a group accept each other's items |
| `dragId` | `string` | — | Reported to targets as `sourceId` |
| `dragAccept` | `string[]` | — | Whitelist of source `dragId`s |
| `canDrop` | `(payload) => boolean` | — | Runtime veto for incoming drops |
| `acceptsFiles` | `boolean` | `false` | Accept OS file drops (`files-drop`) |
| `children` | `(item: T) => T[] \| null \| undefined` | — | Nested lists |
| `childLevel` | `{ sortOptions?, sort?, layout?, tileMinWidth? }` | inherits | Sorting and layout of the child levels |
| `tileCards` | `boolean` | `false` | Grid: draw tiles as cards; an expanded card opens into its band |
| `bandElevated` | `boolean` | `false` | Lift an expanded card and its band with a shadow |
| `unstyledItems` | `boolean` | `false` | The template owns the whole box; the list draws no item chrome |
| `separated` <Badge type="warning" text="Preview" /> | `boolean` | `false` | [Tinted rows with a joint](#separated) in the list layout; `unstyledItems` wins, the grid ignores it |
| `maxDepth` | `number` | unlimited | Deepest level shown, 0 = top level only |
| `nestingIndent` | `number \| string` | `'1.5rem'` | Indent per level |
| `nestingStyle` | `'lines' \| 'none'` | `'lines'` | Guide lines per level and band frames, or indent only |
| `hideExpandToggle` | `boolean` | `false` | No built-in chevrons |
| `canNest` | `(item: T, parent: T) => boolean` | — | Veto for dropping inside a row |

### Models

| Model | Type | Description |
|-------|------|-------------|
| `v-model:search` | `string` | Search query |
| `v-model:sort` | `CoarDataListSort \| null` | `{ key, direction }` of the active sort option |
| `v-model:selected` | `(string \| number)[]` | Selected item keys, in selection order |
| `v-model:expanded` | `(string \| number)[]` | Keys whose children are shown |

### Events

| Event | Payload | Description |
|-------|---------|-------------|
| `item-click` | `CoarDataListItemEvent<T>` | Pointer click on an item (after selection changed) |
| `item-dblclick` | `CoarDataListItemEvent<T>` | Double-click |
| `item-contextmenu` | `CoarDataListItemEvent<T>` | Right-click / long-press; item is selected first |
| `item-activate` | `CoarDataListItemEvent<T>` | Double-click or `Enter` |
| `reorder` | `CoarDataListDropEvent<T>` | Items dropped inside this list |
| `items-add` | `CoarDataListDropEvent<T>` | Items from another list dropped here |
| `items-remove` | `CoarDataListItemsRemoveEvent<T>` | Another list accepted items of this one |
| `files-drop` | `CoarDataListFilesDropEvent<T>` | OS files dropped (`acceptsFiles`) |
| `drag-start` / `drag-end` | `T[]` / `{ items, dropped }` | Drag lifecycle |

`CoarDataListItemEvent<T>` is `{ item, itemKey, index, event }`. `CoarDataListDropEvent<T>` is `{ items, keys, toIndex, afterKey, beforeKey, group, parentKey, fromSelf, sourceId, sourceDragGroup }` — `toIndex` and the neighbour keys refer to the siblings under `parentKey`.

### Slots

| Slot | Props | Description |
|------|-------|-------------|
| `item` | `{ item, index, itemKey, selected, focused, dragging, depth, hasChildren, expanded, select, toggle, toggleExpanded }` | Row content |
| `group-header` | `{ group, count, items }` | Group heading |
| `empty` | — | Shown when no item is visible |
| `toolbar-left` / `toolbar-right` | — | Extra toolbar content beside search and sort |

### Exposed

| Member | Description |
|--------|-------------|
| `list` | The `useDataListModel` instance (visible items, selection, lookups) |
| `scrollToKey(key, align?)` | Scroll an item into view |
| `scrollToIndex(index, align?)` | Scroll the visible item at `index` into view |
| `focusKey(key)` | Move the focus marker and scroll to it |
| `invalidateMeasurements(key?)` | Forget measured heights (all or one) after a layout change the list cannot observe |

### `useDataListModel(options)`

| Option | Type | Description |
|--------|------|-------------|
| `items` | `MaybeRefOrGetter<T[]>` | Source records |
| `itemKey` | `(item: T) => key` | Identity |
| `search` | `MaybeRefOrGetter<string>` | Query |
| `searchBy` | `MaybeRef<...>` | Field list or extractor (plain value or ref) |
| `filter` | `MaybeRef<(item: T) => boolean>` | Predicate |
| `sort` | `MaybeRefOrGetter<CoarDataListSort \| null>` | Active sort |
| `sortOptions` | `MaybeRefOrGetter<CoarDataListSortOption<T>[]>` | Sort definitions |
| `groupBy` | `MaybeRef<(item: T) => string>` | Grouping |
| `sortGroups` | `MaybeRef<CoarDataListSortGroups>` | Group order |
| `locale` | `MaybeRefOrGetter<string>` | Collation locale (default: runtime) |
| `selectionMode` | `MaybeRefOrGetter<'none' \| 'single' \| 'multiple'>` | Default `'multiple'` |
| `selected` | `Ref<key[]>` | External selection model |

Returns `items`, `entries` (with group headings), `total`, `count`, `keyOf`, `itemByKey`, `indexOfKey`, `entryIndexOfKey`, `selected`, `selectedItems`, `anchor`, `isSelected`, `select(key, mode?)`, `selectAll()`, `clear()`.

## i18n Keys

These keys can be translated via [`@cocoar/vue-localization`](/foundations/localization/translations).

| Key | Default (English) | Used as |
|-----|-------------------|---------|
| `coar.ui.dataList.search` | `'Search…'` | Placeholder of the toolbar search input |
| `coar.ui.dataList.sortBy` | `'Sort by'` | Placeholder of the sort select |
| `coar.ui.dataList.ascending` | `'Ascending'` | Label of the sort-direction button |
| `coar.ui.dataList.descending` | `'Descending'` | Label of the sort-direction button |
| `coar.ui.dataList.empty` | `'No items'` | Empty state when no item is visible |
| `coar.ui.dataList.expand` | `'Expand'` | Chevron label of a collapsed parent |
| `coar.ui.dataList.collapse` | `'Collapse'` | Chevron label of an expanded parent |

## Grid or list?

| | `CoarDataGrid` | `CoarDataList` |
|---|---|---|
| Layout | columns, resizable, persisted | free template per record |
| Best on | wide screens, many comparable fields | narrow screens, records with a natural "headline + details" shape |
| Sorting | column headers | sort menu (`sortOptions`) |
| Editing, tree data, column picker | yes | no |
| Dependencies | AG Grid | none |

Both take the same data; apps that switch between them (a view-mode toggle) can share the search text and the sort definitions.
