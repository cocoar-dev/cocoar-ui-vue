---
description: "CoarThemeEditor, a live token editor: explore primitive, semantic, and component token layers, apply presets, and export a CSS snippet."
---

# Theme Editor

The **Theme Editor** is a live token editor built into every Cocoar app. It lets you explore the entire token system — from raw palette shades all the way to semantic roles — and export a ready-to-paste CSS snippet.

> The editor is visible as a small icon in the bottom-right corner of this page. Click it to try everything described here in real time.

## Setup

Add `CoarThemeEditor` to your app's layout. It renders as a floating panel — no wrapper or portal needed.

```ts
import CoarThemeEditor from '@cocoar/vue-ui/theme-editor';
```

```vue
<!-- In your root layout -->
<CoarThemeEditor />
```

The editor is its own entry of the package. Its code and its styles are loaded only by an app that imports `@cocoar/vue-ui/theme-editor`; `@cocoar/vue-ui/styles` holds none of them. Import it lazily to keep it out of a production bundle:

```ts
const CoarThemeEditor = defineAsyncComponent(() => import('@cocoar/vue-ui/theme-editor'));
```

### Props

Mounted inside a `.coar-compact` area (the compatibility entry of the Preview
[compact presentation](./compact-presentation)), the editor targets that area rather than a
neighboring default area. Its panel and its palette editor open in that area's light or dark and edit
that area; their look is the editor's own. The editor remains a single live editor per document.

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `hideDarkToggle` | `boolean` | `false` | Hides the light/dark toggle. Set to `true` when your app manages dark mode itself; the editor then edits the colours of the scheme your app shows. |
| `fontPreview` | `boolean` | `true` | Fetches a font chosen in the editor from Google Fonts when the page does not have it, to preview it. See [Type](#type). |

## The Token Tree

Cocoar's token system has three layers. Each layer builds on the one above it.

```
Layer 1 — Primitives
  --coar-color-red-600          oklch-formula of --coar-error

Layer 2 — Semantic
  --coar-background-semantic-error-bold   → var(--coar-color-red-600)

Layer 3 — Component
  --coar-button-danger-bg                 → var(--coar-background-semantic-error-bold)
```

Changing a primitive ripples through semantic tokens, which ripple through every component that uses them. The Theme Editor exposes all three layers.

## The panel

The panel is a tool around the design and not a part of it: it keeps its own type, sizes and colours whatever theme it edits. Only light or dark follows the page.

From top to bottom: the head with the **Light / Dark** switch, a whole theme at once (Presets and Checkpoints), the search, then the controls in eight sections named after what you mean to change. Every control is one row: its name, the control, and a reset button that appears once the value differs from the preset. Hover a row to see the tokens it writes.

### Presets

Eight built-in starting points organized by product type: **Enterprise** (the library default, shown full width at the top) plus seven product presets in a two-column grid — **Product / SaaS** (`saas`: Zinc surfaces, Geist, indigo accent, refined shadows), **Workbench** (`workbench`: dense 36 px desktop tool on top of the [compact presentation](./compact-presentation), Slate surfaces, Inter, lines over shadows), **Mobile (iOS)** (`mobile-ios`: grouped surfaces, shadowless cards, `system-ui`, Apple HIG colours — pair with [`.coar-mobile`](/guide/mobile)), **Mobile (App)** (`mobile`: cross-platform mobile look with Onest, teal accent, pill actions and bouncy motion — pair with [`.coar-mobile`](/guide/mobile)), **Editorial / Blog** (`editorial`: warm paper, Newsreader serif titles, DM Sans body, relaxed line height, terracotta accent), **Swiss / Minimal** (`swiss`: 0 px corners, no shadows, high-contrast lines, Swiss signal red, linear motion) and **Calm Workspace** (`calm-workspace`: quiet graded surfaces on the compact presentation, Inter, visible field borders, a focus ring that follows the accent; recipes for its screens in the [Calm Workspace guide](/guide/calm-workspace)).

A preset is a complete set of values on the same token contract — colours (light and dark), surfaces, corners, spacing, typography, depth and motion. Selecting a tile loads its values without reloading the page and previews any non-bundled font when `:font-preview="true"`, and every control works on top of them. The editor starts with Enterprise, or Compact when mounted inside `.coar-compact`, and applies nothing to the app until you make a change. Migrating from the earlier `playful`, `minimal` or `compact` preset ids: see [Theme Editor presets](/guide/migration-theme-presets).

### Checkpoints

Presets and Checkpoints share the top of the panel as two tabs: both show a whole theme at once. The arrow beside the tabs folds them away, so the controls start at the top. A checkpoint is the theme as it is at the moment you set it, under a name of your choice, so you can try something and come back. **Set checkpoint** adds one; a click on an entry shows its theme again, and the entry whose theme is on screen is marked. Entries can be renamed and deleted, and they are kept in the browser between visits.

**Starting point** is always the first entry. It is not a stored theme: it removes everything the editor changed, in light and in dark, so the page shows its own tokens again. Light or dark mode, `.coar-mobile`, other theme scopes and the state of your app are left as they are.

A tool that drives the editor [from code](#checkpoints-1) can set checkpoints too, a proposal to return to for example; the list marks those.

### Finding a control

- **Search** finds a control by its name, by its section, by its token (`--coar-focus`) and by keywords such as the component it changes: `button` lists the radius, the heights, the weight and the colour of buttons. Sections without a hit disappear, the others open.
- **Changed** shows only what differs from the preset, with the number on the button and on every section.
- **Advanced** adds what a first look does not need: a step at the edge of a scale, a single overlay, a colour role. Without it a section says how many more it has. The search and **Changed** always look through everything.

### Brand

Sets the five base hue values that anchor the entire palette:

| Token | Default | Purpose |
|-------|---------|---------|
| `--coar-accent` | `#1183CD` | Primary actions, links, focus rings |
| `--coar-success` | `#1e8f48` | Positive feedback |
| `--coar-error` | `#d63b3b` | Errors, destructive actions |
| `--coar-warning` | `#cc821f` | Caution |
| `--coar-info` | `#5e6b84` | Neutral informational |

**Light and dark** <Badge type="warning" text="Preview" />. The **Light / Dark** switch in the head of the panel chooses the scheme you see and the one you edit. Every colour of the editor is calculated until you set it:

- A base colour is set in light. In dark it is locked and follows the light colour (or the dark half the preset gives it); unlock it to choose another dark colour, lock it again to follow light.
- Under each base colour, **Aa** shows the text on its solid fill (a primary button, a status badge) with its APCA contrast (Lc). The text colour is calculated for the best contrast in both schemes; unlock it to choose one. Below Lc 60 the editor warns that the text is hard to read; it never refuses the colour.

Each colour opens a **palette editor** (floating panel) for the scheme you edit, where you fine-tune L (lightness) and C (chroma) of every step 50–900, step 500 included, in oklch. A step you set is written as its `-lc` or `-lc-dark` input; the other scheme keeps its curve.

#### Base colours per scheme (Preview)

A value-based theme accepts one colour for both schemes, or a `light-dark()` pair,
through `--coar-theme-accent`, `--coar-theme-success`, `--coar-theme-error`,
`--coar-theme-warning` and `--coar-theme-info`. These inputs survive nested
light/dark boundaries and are carried into teleported overlays. For example,
over an exported theme:

```css
.coar-theme--acme {
  --coar-theme-accent: light-dark(#1183cd, #facc15);
  --coar-theme-success: light-dark(#15803d, #0d9488);
  --coar-color-green-600-lc-dark: 0.8 0.08;
}
```

Each palette step has its own `-lc` and `-lc-dark` input, including step 500
(`l c` preserves the base colour). The four status palettes use `green`, `red`,
`amber` and `slate` in their token names. Existing base and palette overrides
keep working; `CoarThemeScope` inputs still take precedence over preset values.
The Brand section writes exactly these inputs, and only those you set.

#### Semantic roles

Text on a solid accent or status fill uses its own computed role:
`--coar-text-on-accent`, `--coar-text-on-success`, `--coar-text-on-error`,
`--coar-text-on-warning` and `--coar-text-on-info` (Preview). Each chooses white or
black by APCA, with or without a preset. A theme can override a role with any
colour or a `light-dark()` pair; text on neutral or tinted surfaces remains
palette-derived. See [text on saturated fills](/foundations/colors#text-on-saturated-fills-preview)
and the [migration note](/guide/migration-color-roles).

With **Advanced**, the section lists the semantic roles under the base colours and maps each to a palette entry, for the scheme you edit. Each row shows the resolved color, lets you pick a palette (Accent / Red / Green / Amber / Slate) and a step (50–900), and gets a reset button once it is changed. A role you set in one scheme keeps its default in the other; set in both, it is exported as a `light-dark()` pair.

This is the layer that connects intent to color: `--coar-background-semantic-error-bold` points at `Red / 600` by default. Reassigning it to `Amber / 600` would make all error surfaces amber — including form field borders, toast backgrounds, and the danger button — without touching any component code.

### Surfaces & text

The neutral colours of a theme as a light and a dark colour each: the three surfaces, primary, secondary and tertiary text, the divider, the border and the field outline. A preset names them by palette step; a colour you pick is written as a `light-dark()` pair. With **Advanced**, also disabled text, the two icon colours, the strong border, and the surface of an inline field on hover and while editing.

### Shape

The radius scale (`xxs` → `xl`) as sliders, and the step of the scale each component takes: buttons, inputs, cards, tags and dialogs, and with **Advanced** badges, menus, popovers, dropdowns, toasts, checkboxes and sidebar items. The steps are chosen directly, `0` to `Full` (pill shape), so the choice of every component is seen at a glance.

### Space & size

The spacing scale, the density (**Compact** 0.75×, **Default** 1×, **Comfortable** 1.33×: the horizontal padding of buttons and fields), the heights of the control sizes, the field padding, the padding and gap of panels and the padding of cards, and with **Advanced** the smallest spacing step (`xxs`) and the padding of dialogs. A size the preset names by a step shows as that step (`Spacing M`); type a step, a number of pixels or any CSS length.

### Type

Font family for body text and headings. Choose Poppins, Inter, Onest, DM Sans, Nunito, Geist or the system font from the list (plus Newsreader for titles), or **Other font…** to type any family name.

**Trying a font without installing it.** When the page does not have the family you chose or typed — or clicked via a preset tile — the editor fetches it from Google Fonts to show it, and says so under the field. This is a preview only:

- The downloaded theme names the font and does not contain it. The file starts with a comment that lists each font and what your app has to load for it.
- The request goes to Google and carries the IP address of whoever uses the editor. It happens only for a font chosen in the editor (or a preset tile clicked in the panel), never when the editor mounts or when a preset is loaded from code. Switch it off with `:font-preview="false"`; a font the page lacks then shows its fallback.
- A name Google Fonts does not know shows only where that font is installed on the device.

The library self-hosts three font entries, none of which loads anything from a CDN: `@cocoar/vue-ui/fonts` (Poppins, Inter 400 and 700, Cascadia Code), `@cocoar/vue-ui/fonts/compact` (Inter 400 to 700) and `@cocoar/vue-ui/fonts/onest` (Onest 400 to 700). Load any other family yourself, self-hosted or from your font provider.

Below the families: the sizes of body, action, field and caption text, the weights of actions and labels, and the line height of body text. **Headings and titles** sets the size of title and heading and the weight of titles; with **Advanced** also display, subtitle and subheading, and the weights of bold text and of headings. For a theme on the document root the sizes are the ones of a wide window: below 1024 px and 768 px the library uses its smaller sizes for titles and headings.

### Depth

The shadow of cards and dialogs, and with **Advanced** of menus, popovers, dropdowns and toasts (buttons never have shadows). The focus ring: its colour and its width, and with **Advanced** its offset from the element.

### Motion

A single duration multiplier that scales all `--coar-duration-*` tokens proportionally. Set to 0 for instant transitions, or push it above 2× to slow everything down for testing. With **Advanced**, the easing of transitions: the library's curve, linear, in-out or with a bounce.

### Components

Shown with **Advanced**: what belongs to one component and a theme of the library sets itself. The gap and the hover and active background of menu items, the background and item gap of the sidebar, the weight and colour of data grid headers, the track width of the switch, the height of the navbar and the text size of the pagination.

## Resetting a value

The reset button of a control restores the value of the loaded preset; a lock does the same for a colour of one scheme. To go back with the whole theme, use a [checkpoint](#checkpoints) or its starting point.

## Exporting

Type a class name into the name field at the bottom of the editor (default: `custom`), then click **Download CSS**. The live preview and the download are the same CSS, written for another class. Whatever preset you start from, the file contains every value a fresh app needs, with your changes in place, not only the differences against a preset the app would not have. A colour you left locked is written as its calculation; one you set is written as its value, or as a `light-dark()` pair where light and dark differ:

```css
/* coar-theme--myapp.css (shortened) */
@layer cocoar.tokens {
  .coar-theme--myapp {
    --coar-role-derivation: ;            /* derive the dependent tokens from these values */
    --coar-theme-accent: light-dark(#7c3aed, #a78bfa); /* a dark accent you unlocked */
    --coar-color-accent-600-lc-dark: 0.72 0.12;         /* a palette step you set in dark */
    --coar-font-family-body: var(--coar-appearance-font-body, Inter, ui-sans-serif, system-ui, sans-serif);
    --coar-ui-font-size: 13px;
    /* … */
  }

  .coar-mobile .coar-theme--myapp,
  .coar-theme--myapp.coar-mobile,
  .coar-theme--myapp .coar-mobile {
    --coar-interactive-row-height: 44px; /* touch sizes where the theme meets .coar-mobile */
    /* … */
  }
}
```

Drop it into your app after the Cocoar stylesheet and apply the class to your root element:

```html
<!-- index.html -->
<html class="coar-theme--myapp">
<head>
  <link rel="stylesheet" href="@cocoar/vue-ui/styles" />
  <link rel="stylesheet" href="/coar-theme--myapp.css" />
</head>
```

Or import in your entry file:

```ts
import '@cocoar/vue-ui/styles';
import './coar-theme--myapp.css';
```

If Vite builds your app, set the CSS target from [Building it with Vite](#building-it-with-vite) first: with Vite's default target the build rewrites the theme's `light-dark()` values and the themed area loses its colours.

`--coar-role-derivation` (an empty value) is what makes the library derive palette steps, aliases and component roles from the values of the theme, on its class and on the scopes nested in it. The app needs the theme class and this file, loaded after the Cocoar stylesheet; it does not need `.coar-compact`. Dark mode and `.coar-mobile` stay separate choices of the app and combine with the theme.

The calendar derives its `--coar-calendar-*` tokens on its outermost element, so with an active theme a value on a wrapper does not arrive. Put the class of a calendar skin on the component, `<CoarMonthView class="my-skin" />`: a rule on that element wins. `--coar-role-derivation: initial` on a wrapper also lets the values through, but it turns off the derivation for every component inside it, vue-ui included.

The file is written into the cascade layer of the library's tokens, where `.coar-compact` is too. Your own unlayered styles therefore keep the last word, exactly as with the class: the theme sets body text to 14 px on its scope, and an app that declares `html { font-size: 16px }` itself keeps its 16 px (and the `rem` sizes that follow from it).

The file names a font, it does not ship one, and it starts with a comment saying what to load. Load the font your theme uses yourself: `import '@cocoar/vue-ui/fonts/compact'` for the Inter weights of the Workbench preset, `import '@cocoar/vue-ui/fonts/onest'` for Onest, or your own `@font-face` rules for another family.

Because themes are classes, you can apply different themes to different subtrees:

> [!WARNING]
> Reliable isolation of **different nested presets** uses CSS `@scope` and requires
> Firefox 146+ (Chrome/Edge 119+ and Safari 18+ already support it). Older browsers
> retain the single-preset fallback, but outer preset values can leak into an inner
> preset. This does not raise the requirements for an ordinary single preset or
> light/dark switching. See [browser compatibility](../guide/theming#different-presets-inside-one-another-preview),
> including the Safari 26.0–26.3 native-field caveat. Put theme and mode classes on containers.

```html
<html class="coar-theme--myapp">
  <!-- most of the app uses the custom theme -->

  <div class="coar-theme--compact">
    <!-- this section uses a separate theme -->
  </div>

  <div class="coar-theme-none">
    <!-- this section always uses library defaults -->
  </div>
</html>
```

### Building it with Vite

The theme file writes its light and dark values with `light-dark()`. With its default CSS target, Vite 8 rewrites every `light-dark()` into helper variables during the build, and the themed area shows no colours, light or dark. A CSS target that keeps `light-dark()`:

```ts
// vite.config.ts
import { defineConfig } from 'vite';

export default defineConfig({
  build: { cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'] },
});
```

With exactly this target the library's test builds an app with exported themes and compares it with the editor in Chromium: the computed colours, type values, sizes, corners, field borders and focus ring are the same in light and dark, also under `.coar-mobile`, and the select overlay and a dialog keep the theme's values. The target tells the build which CSS it may keep; it is not a statement about which browsers your app supports.

### `.coar-theme-none`

The library ships a built-in reset class. Apply `.coar-theme-none` to any element to restore all themeable tokens to their library defaults inside that subtree, regardless of what theme class is set on an ancestor. Useful for "always default" widgets like admin panels or embedded forms.

## Driving the editor from code <Badge type="warning" text="Preview" />

The same entry exports a controller that reads and changes what the panel edits, as plain data. Use it to load a saved theme into the editor, to save what somebody tuned in it, or to let a tool (a script, an AI agent) turn the controls while the user watches.

```ts
import CoarThemeEditor, { useThemeEditorController } from '@cocoar/vue-ui/theme-editor';

const editor = useThemeEditorController();
```

There is one editor per document, so there is one controller; call `useThemeEditorController()` anywhere, also outside a component. Changing needs a mounted `<CoarThemeEditor />` (`editor.isMounted()`), because the change is shown through its live preview. Without one, `getState()` returns the defaults.

### What there is to set

`editor.controls` describes every control: its `id`, `label`, the `section` of the panel that shows it, its `type` with `min`/`max`/`step` or `options`, its `default` and the `tokens` it writes. `editor.presets` lists the eight presets with the values their controls show. The panel is built from the same list, so the description cannot drift from what the user sees.

```ts
editor.controls.find((control) => control.id === 'buttonRadius');
// { id: 'buttonRadius', label: 'Buttons', section: 'shape', type: 'select', default: 'var(--coar-radius-xs)',
//   options: [{ label: 'None', value: '0px' }, … { label: 'Full', value: 'var(--coar-radius-full)' }],
//   tokens: ['--coar-button-radius'], … }
```

`editor.inputs` is everything of a theme that is set by name, as one list in the order of the panel: the controls, the single values of the loaded theme (sizes, weights, neutral colours) and the semantic roles. An input has what a control has, and says how a patch sets it:

| Field | Says |
|-------|------|
| `source` | The part of the state that takes its value: `controls` (by `id`), `roleValues` or `semantic` (by token, which is the `id` there). |
| `type` | The types of a control, `css` for a value of the theme, `palette-step` for a semantic role (with `palettes` and `steps`). |
| `format` | For `css`: `length` (with `min` and `max` where the panel offers a slider in pixels), `number`, `color-pair` for `light-dark(#rrggbb, #rrggbb)`, or `choice` with the `options` the panel offers. Any other CSS value is taken too. |
| `section`, `group` | Where the panel shows it. |
| `level` | `basic` for what changes many components at once, `advanced` for a step at the edge of a scale, one component or one colour role. |
| `keywords` | Other words to find it by, such as the components it changes. |

```ts
editor.inputs.filter((input) => input.level === 'basic' && input.keywords.includes('button'));
// accent, density, buttonRadius, --coar-ui-font-size, --coar-ui-font-weight, the control heights …
```

### Reading and changing

```ts
editor.applyPreset('saas');

editor.setState({
  controls: { accent: '#0f766e', buttonRadius: 'var(--coar-radius-full)', fontBody: 'Onest' },
});

const state = editor.getState();   // plain JSON: save it, diff it, send it
editor.setState(state);            // … and load it again later
```

`getState()` returns `{ preset, scheme, controls, palette, semantic, schemeColors, roleValues }`:

| Part | Holds |
|------|-------|
| `preset` | The preset loaded last, or `null` while the editor shows the theme the app has. |
| `scheme` | `'light'` or `'dark'`: the scheme the editor shows and edits. |
| `controls` | The value of every control. `fieldPaddingX: null` leaves each field its own padding. |
| `palette` | Lightness and chroma of single palette steps: `{ dark: { accent: { 300: { l: 0.5, c: 0.1 } } } }`. |
| `semantic` | Semantic roles moved to another step: `{ light: { '--coar-background-accent-hover': { palette: 'accent', step: 700 } } }`. |
| `schemeColors` | Colours set for one scheme, as `#rrggbb`: a dark base, `{ '--coar-theme-accent': { dark: '#14b8a6' } }` (the light base is the control), and the text on a fill, `{ '--coar-text-on-accent': { light: '#000000' } }`. |
| `roleValues` | Changed values of the loaded theme (sizes, weights, neutral colours): `{ '--coar-ui-font-size': '15px' }`. |

`setState(patch)` changes only what the patch names. `controls` is merged control by control; each of the other parts replaces what the editor held for it (per scheme for `palette` and `semantic`). A `preset` in the patch is loaded first and the rest is applied on top; `preset: null` removes everything the editor changed, as `reset()` does.

A patch is applied as a whole or not at all. An unknown control, a new value outside its range or options, or a value that would not stay inside its CSS declaration (an unclosed bracket, a quote, a comment, `url()`) throws a `CoarThemeEditorError` whose `issues` name each fault. A value the editor already holds is always accepted, so a state loads where it was read, also in an app whose own tokens lie outside the ranges of the panel.

```ts
try {
  editor.setState({ controls: { radiusM: 99, glow: 1 } });
} catch (error) {
  error.issues;
  // [{ path: 'controls.radiusM', message: 'expected a number from 0 to 32' },
  //  { path: 'controls.glow', message: 'not a control' }]
}
```

`setScheme('dark')` switches the scheme the editor shows. With `hideDarkToggle` your app owns light and dark: the editor follows it, and `setScheme` throws instead of fighting your toggle.

### Who changed what

```ts
const stop = editor.onChange(({ source, state }) => {
  if (source === 'user') save(state);
});
```

The listener is called once per tick after a change, with the new state. `source` is `'api'` for a change this controller made and `'user'` for one made in the panel, so a tool that proposes a theme can tell its own proposal from what the user adjusted afterwards. `'app'` is neither: the editor followed the app's light or dark (`hideDarkToggle`), was mounted, or was unmounted, which returns the state to the defaults.

### Showing the user where

```ts
editor.open('shape');   // opens the panel with the Shape section in view
editor.close();
```

`editor.sections` lists the ids: the two tabs `presets` and `checkpoints`, then the sections of the controls (`brand`, `surfaces`, `shape`, `space`, `type`, `depth`, `motion`, `components`). Every control and every other input names its section. The ids the panel had before (`radius`, `spacing`, `typography`, `buttons`, `cards` and the others) still open the section their controls are in now.

### Checkpoints

```ts
const proposal = editor.checkpoints.add('Proposal', { by: 'agent' });   // the theme as it is now
editor.checkpoints.list();                 // newest first: { id, name, createdAt, by, theme }
editor.checkpoints.restore(proposal.id);   // shows that theme again
editor.checkpoints.current();              // the checkpoint whose theme is shown, or null
editor.checkpoints.rename(proposal.id, 'First proposal');
editor.checkpoints.remove(proposal.id);
```

These are the checkpoints of the panel's Checkpoints tab, so the user sees and uses what code sets. `by` says who set one: `'user'` (the default, and what the panel writes), `'agent'` for a tool, `'auto'` for the app itself; the panel marks the last two. `editor.checkpoints.items` is the list as a reactive ref, `onChange` calls a listener with it after every change.

A checkpoint holds a **theme**: the state without the scheme, as `editor.getTheme()` returns it. `editor.setTheme(theme)` shows one as a whole — what it does not name returns to its preset — where `setState` changes only what a patch names.

Checkpoints are kept in the browser's local storage, one list for the site (its origin): two tabs show the same list, and so do two apps served from the same address. A checkpoint without a preset holds what the editor changed on top of the page's own tokens, so it builds on the page it is shown on.

To keep them elsewhere, hand the editor a store; `use(null)` keeps them only as long as the page lives. A store answers at once. One that reads a file or a server hands out what it has, and gives the editor the list with `replace` when it arrived:

```ts
let known: CoarThemeCheckpoint[] = [];
editor.checkpoints.use({
  load: () => known,
  save: (checkpoints) => { known = checkpoints; void writeCheckpoints(checkpoints); },
});
editor.checkpoints.replace(await readCheckpoints());
```

`editor.reset()` is the starting point of the tab: it removes everything the editor changed.

### The theme for the app

```ts
editor.toCss('myapp');     // the file "Download CSS" writes, for the class coar-theme--myapp
editor.toRoleTheme();      // the complete theme as values: { tokens, mobileTokens, roles }
```

`serializeRoleTheme(selector, theme)` from the same entry writes a role theme for any selector.
