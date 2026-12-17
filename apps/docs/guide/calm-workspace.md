---
description: "Calm Workspace: a style for work screens people use for hours, as six rules with runnable recipes made of public components (lead metric and peers, separated rows and selection, density and grouping, the way back from a detail, forms beside their source and in dialogs, brand and dark mode), and what the calm-workspace preset, the component options and the app each contribute."
---

# Calm Workspace

Calm Workspace is a way to build work screens: people search, compare, select, edit, correct a mistake and come back to where they were, for hours. The screen stays quiet so that the work stands out. It does not prescribe a brand, a navigation or a layout of the app.

It is made of three parts that work on their own:

- **Recipes** for the app: the six chapters below, each with a demo you can copy.
- **Options** of existing components, all <Badge type="warning" text="Preview" />: `separated` on [`CoarTable`](/components/table#separated) and [`CoarDataList`](/components/data-list#separated), [`statusTrigger="click"`](/components/form-field#status-on-demand) on `CoarFormField`.
- **The preset** `calm-workspace` of the [Theme Editor](../foundations/theming#presets): graded neutral surfaces, visible field borders, a focus ring from the accent, Inter, 6 px corners on controls and 8 px on cards ([the table of presets](./app-look#_1-start-from-a-preset)).

The demos on this page run in the theme of this site, without the preset; the last one shows the same markup in two brands. Take what you need: a single option, a recipe, or the preset as the starting point of a new theme.

## Before you start

The demos are single files that import from `vue` and `@cocoar/vue-ui` only. In a Vue 3 app with `@cocoar/vue-ui` installed ([Getting Started](./getting-started)), each one runs as it is. Three files, in a project created with `npm create vue@latest` or `npm create vite@latest -- --template vue-ts`:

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
- **With the preset:** export it from the editor and load the file after the styles ([Take it into the app](./app-look#_4-take-it-into-the-app)). It names Inter: load `@cocoar/vue-ui/fonts/compact`. If Vite builds the app, set the CSS target of [Building it with Vite](../foundations/theming#building-it-with-vite) first, or the theme loses its colours.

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

<preview path="./calm-workspace/demos/CalmMetrics.vue" />

**Instead of** five tiles of the same size where the first one only looks important because it comes first, or a bar under "vs. last week" that reads like progress towards a target. And instead of `38 / 0` as `Infinity %`, or a missing count shown as `0`.

**Do.** One lead value gets larger type **and** a surface of its own (here an accent `CoarCard` with `.coar-title`); its unit, period and reference stay next to it. Peers that matter equally have the same size, the same order and no surface. A target is progress (`CoarProgressBar` with a `label`); a comparison is text with a sign and an arrow. Without a target there is no bar; without a count there is no number and no percentage; against `0` there is a difference but no percentage. Numbers use tabular figures (`font-variant-numeric: tabular-nums`).

**Who does what.** The theme sets the sizes of `.coar-title` and `.coar-heading`. Which value leads, the target and what counts as missing are the app's.

## 2. Rows, surfaces and selection

**The question.** How do records stay apart without lines or stripes, and how does a selected one stand out?

<preview path="./calm-workspace/demos/CalmRows.vue" />

**Instead of** zebra stripes and rule lines, a card inside a card, or a coloured `border-left` that follows the rounded corner. And instead of a selection that differs by colour only: the selection surface differs from the row tint by about 1.0 to 1.1:1, which is invisible in greyscale.

**Do.** Use `separated` on the real component: `CoarTable` keeps native table semantics, `CoarDataList` keeps its keyboard, selection and virtual scrolling. The tint runs through wide columns, `gap` is the joint between rows (4 px is a good start), `--coar-data-list-item-pad-y: 6px` suits entries of several lines. On the free page the rows carry the tint. On a neutral card do not frame them again: set the row surface to the page surface (`--coar-table-row-surface` or `--coar-data-list-row-surface: var(--coar-background-neutral-primary)`). Mark the selection a second way: `aria-pressed` and ✓ on the app's own control in the table, the slot prop `selected` in the list. Numbers go to the end of the cell. The focus is independent of the selection: the demo sets `--coar-focus-color` to the text colour on its tables and lists, because the focus colour of the default theme falls below 3:1 against the selection.

**Who does what.** The components draw rows, joint, hover, selection surface and focus ring. The second sign of the selection, the alignment and the surface on a card are the app's. `CoarDataGrid` has no separated rows: keep its look.

## 3. Type, density and grouping

**The question.** How dense can the screen be and stay readable?

<preview path="./calm-workspace/demos/CalmSettings.vue" />

**Instead of** a smaller font everywhere, a fixed total height with an inner scroll bar, or every group in a bordered box of its own.

**Do.** The type follows the page: the demo sets no font size. Density comes from padding that fits the content: 10 px above and below a row of columns, 6 px for entries of several lines. Group with headings and space: 6 px between a heading and its content, 26 px between groups, in the demo set on the form itself. Labels sit above their fields.

**Who does what.** The theme sets type, field heights and the spacing scale; the preset makes it compact. The 6 and 26 px are the app's values for this screen, not a change of the spacing scale.

## 4. Navigation and the way back

**The question.** After a detail, does the person land where they were, with the same search, filter, sort, scroll position and selection?

<preview path="./calm-workspace/demos/CalmReturn.vue" />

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

<preview path="./calm-workspace/demos/CalmForms.vue" />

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

<preview path="./calm-workspace/demos/CalmBrands.vue" />

**Instead of** a status told by colour only, a brand colour on status text, or a dark mode that only inverts the light one.

**Do.** Status colour goes on the status text only (`--coar-text-semantic-*-bold`), and a word, a sign or a symbol carries the meaning without colour. The accent surface marks selection and the lead value, nothing else. Product colours are free: `CoarThemeScope` with another `accent` changes the brand of one area, without touching the theme of the page, and its `mode` shows the area light or dark. Check light and dark separately, on page, card, tinted row and selected row: normal, hover, focus, selection, error, selection with focus.

**Who does what.** The theme derives every shade of light and dark from the base colours. The preset's starting values meet the contrasts listed with [the preset](./app-look#_1-start-from-a-preset); a changed accent or changed surfaces need the check again. Where a colour is used, and what carries meaning besides it, is the app's.

## Checks before you ship

- Every task by keyboard alone, and by touch (tap to select, a separate control to open).
- Light and dark, at a narrow width (a scroll container for wide tables, the source above the form).
- A focus ring of at least 3:1 against page, row and selection; status and selection recognisable in greyscale.
- Zero, missing and unchanged values; an empty search result; a failed save; a record that leaves the view.
- The way back: search, filter, sort, scroll position, selection and focus as before.
- Scroll for real, in the overview and in an opened detail, with long realistic content, wide and narrow: what sticks, how it changes, where focus lands and the way back. Look for content that sticks out of a card or a table (the last column on the right, the actions) or controls cut off; a check of the page's `scrollWidth` misses these. A part that scrolls on its own is fine when it is meant to, never hidden by clipping. Such a finding is a bug of the app, not a reason to change a component. Without a browser, say that this was not checked.
