---
name: cocoar-vue-ui
description: >
  Cocoar Design System for Vue 3 (@cocoar/vue-ui and its companion packages). Use when working
  with Coar* components (CoarButton, CoarSelect, CoarFormField, CoarDialog, CoarDataGrid,
  CoarCalendar, CoarTree, CoarMarkdown, CoarPageBuilder …), --coar-* design tokens, theming and
  dark mode, the overlay plugin, Temporal-based date pickers, @cocoar/vue-localization,
  @cocoar/vue-data-grid, @cocoar/vue-calendar, @cocoar/vue-markdown (-editor, -form, -mermaid),
  @cocoar/vue-page-builder, @cocoar/vue-document-viewer, @cocoar/vue-map,
  @cocoar/vue-file-explorer-core or @cocoar/vue-script-editor.
metadata:
  author: Bernhard Windisch
  source: https://docs.cocoar.dev/cocoar-ui-vue/
---

# Cocoar UI Vue

A tablet-first Vue 3 component library for the Cocoar Design System: 30+ accessible, themeable,
tree-shakeable components in `@cocoar/vue-ui`, plus companion packages for localization, data
grid, calendar, markdown, page builder, document viewer, map, file explorer and script editor.
This skill is the documentation, page by page, under `references/`, with every live demo inlined
as a `vue` code block. The index at the bottom says which page answers what.

## Choosing components

**Reuse, extend, specialize** (see [Design Principles](references/foundations/design-principles.md#consistency)).
Start with a public Cocoar control, even inside a specialized component. For multiline text, use
`<CoarTextInput :rows="3" />`, not a separately styled `<textarea>`. Check the documented props, slots,
theme tokens and composables before writing a custom control. If they fall short, consider extending
the existing control first. Implement only genuinely different interactions from scratch.

## Packages

| Package | Purpose |
|---|---|
| `@cocoar/vue-ui` | The component library: form controls, display, navigation, layout, overlays, transitions, virtual list, drag & drop; design tokens and styles |
| `@cocoar/vue-localization` | `createCoarLocalization()` plugin: locale-aware formatting (`useL10n`), translations (`useI18n`), timezone detection |
| `@cocoar/vue-data-grid` | `CoarDataGrid` — AG Grid wrapper with Cocoar theming, typed column definitions and Cocoar cell editors |
| `@cocoar/vue-calendar` | `CoarCalendar` + standalone Year/Month/Week/Day/Agenda/Timeline views; Temporal-only public surface |
| `@cocoar/vue-markdown` | `CoarMarkdown` viewer + the shared rendering registry (custom embeds, fence renderers) |
| `@cocoar/vue-markdown-editor` | `CoarMarkdownEditor` — Milkdown WYSIWYG editor sharing the viewer's component map |
| `@cocoar/vue-markdown-form` | `CoarMarkdownForm` — template-driven forms with fixed prose and registered field controls |
| `@cocoar/vue-object-editor` | `CoarObjectEditor`, `CoarSchemaEditor` — edit a JSON object driven by a JSON Schema, and describe that schema (Preview) |
| `@cocoar/vue-mermaid`, `@cocoar/vue-markdown-mermaid` | `CoarMermaidDiagram` and the adapter that renders ```` ```mermaid ```` fences in the viewer |
| `@cocoar/vue-script-editor` | `CoarScriptEditor` — Monaco-based TS/JS/JSON editor with constrained and authoring modes |
| `@cocoar/vue-page-builder` | `CoarPageBuilder` (visual editor) + `CoarPageRenderer` (runtime) over an open element registry |
| `@cocoar/vue-document-viewer` | `CoarDocumentViewer` — PDF/image/gallery pages via a `PageProvider`, tools, annotations |
| `@cocoar/vue-map` | `CoarMap` + `CoarMapEditor` — Leaflet map fed with resolved data |
| `@cocoar/vue-file-explorer-core` | Headless `useFileExplorer({ store })` over an `AssetStore<T>`; compose with `CoarTree` + `CoarPanelLayout` |
| `@cocoar/vue-fragment-parser` | URL fragment parsing and modal routing composables |

Every companion package has `@cocoar/vue-ui` as a peer dependency and pins the same version.

## Things an assistant gets wrong without the docs

- **Two imports in `main.ts`, and one CSS class for dark mode.** `import '@cocoar/vue-ui/fonts'`
  (optional, self-hosted Poppins + Inter) and `import '@cocoar/vue-ui/styles'` (tokens and
  component styles). Dark mode is the `dark-mode` class on the root element — not a
  `data-theme` attribute and not `prefers-color-scheme` alone. Companion packages ship their own
  stylesheet under the same convention (`@cocoar/vue-calendar/styles`, `@cocoar/vue-markdown/styles`,
  `@cocoar/vue-page-builder/styles`, `@cocoar/vue-document-viewer/styles`, `@cocoar/vue-map/styles` …).
- **Overlays need the plugin and the host.** `app.use(CoarOverlayPlugin)` once and
  `<CoarOverlayHost />` in the root layout, or Dialog, Toast, Popover, Tooltip and Popconfirm render
  nothing. `useDialog().confirm(...)` and Popconfirm return Promises that reject when the overlay
  is torn down — always `.catch()`.
- **Boolean props default to `false`, without exception.** Features are opt-in: `clearable` on
  every input, `closable` on `CoarTag`, `show-search` on `CoarDataGrid`. Do not assume a feature is
  on because other libraries default it on.
- **Dates are `Temporal`, not `Date` or strings.** The date pickers use `Temporal.PlainDate`,
  `Temporal.PlainDateTime` and `Temporal.ZonedDateTime` (via `@js-temporal/polyfill`, already a
  dependency); `CoarCalendar` events carry `Temporal.PlainDate` (all-day) or
  `Temporal.ZonedDateTime` (timed) and reject anything else. Convert the wire format at the boundary.
- **The default look is a choice, not a given.** A theme sets brand colours, corners, spacing,
  density, depth, typeface and motion; the presets are starting points (their ids and looks:
  the table in `references/guide/app-look.md`; in code `useThemeEditorController().presets`).
  When you design an app, choose a preset on purpose and tune it; mount `<CoarThemeEditor />` and
  drive it with `useThemeEditorController()` so the user sees and adjusts the look
  (`references/foundations/theming.md`), then ship the exported CSS file.
- **Before designing a work screen, decide what scrolls and what stays.** The app header and the
  navigation stay. In long work lists, search, filter, sort and the table head stick under the
  header at the top, with one vertical scroll area for the page and no row or focus ring hidden
  under them.
  The page title and large metrics scroll away; show values compact in the existing header only
  when they matter during the work and that width has room, without extra height or a jump.
  Details: `references/guide/calm-workspace.md#what-scrolls`.
- **"Calm Workspace" is a style made of parts, not a switch.** For work screens in that style read
  `references/guide/calm-workspace.md` and decide in this order: the main question of the screen,
  the context that stays visible, the density, the presentation (table or list, `separated`, dialog
  or page), the theme, then the checks (keyboard, touch, light and dark, missing values, the way
  back). The preset `calm-workspace`, `separated` on `CoarTable` / `CoarDataList` and
  `statusTrigger="click"` on `CoarFormField` work independently; there is no global class or
  app-wide option, and the app keeps its brand and its navigation.
- **Review a screen in the browser, not only in code.** Open the real overview and a detail with
  long realistic content, wide and narrow, and scroll: what sticks, focus and the way back. Look
  for tables or content sticking out of a card and cut-off controls (the last column, the actions);
  the page's `scrollWidth` does not show them. Scrolling on its own is fine when intended, hiding by
  clipping is not. Fix it in the app. Without a browser, report it as not checked.
- **Colours come from five base colours, not a palette.** A theme (or `:root`) sets `--coar-accent`,
  `--coar-success`, `--coar-error`, `--coar-warning`, `--coar-info`; every shade scale for light and
  dark mode is derived with oklch. Style with `--coar-*` tokens; do not hard-code hex values or
  override generated shades.
- **Tablet-first, phones by opt-in.** Components are designed for touch and focus, with hover
  as an enhancement; the device line of a component names where that is not met yet. The default sizes follow the token scale (`xs` 27 px, `s` 32 px, `m` 40 px,
  `l` 48 px), not 44 × 44 px. The `coar-mobile` class on `html`, `body` or a parent raises the
  adapted controls to at least 44 px; it changes sizes only, never behaviour, and nothing switches
  by viewport width. Before building for phones, read the mobile guide (`references/guide/mobile.md`)
  and the device line under each component's title (table in its "Device support" section).
- **Props, not slots, where the docs say so.** `CoarCheckbox` takes its text via the `label` prop,
  `CoarBadge` via `content`. `CoarTag` uses `closable` and `@closed`; `CoarPopconfirm` uses
  `message` with `@confirmed` / `@cancelled`. `CoarFormField` wraps a control and supplies label,
  hint, status and required to it.
- **Localization is a plugin, not a prop.** `app.use(createCoarLocalization({ ... }))` once; then
  `useL10n()` / `useI18n()` in components. Formatting reacts to language changes automatically.
- **Companion packages are separate installs.** `@cocoar/vue-ui` does not pull in the data grid,
  calendar, markdown or page builder; add the package you need, its styles, and (for the data grid)
  AG Grid's own modules as the page describes.
