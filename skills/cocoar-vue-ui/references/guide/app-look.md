<!-- Generated from apps/docs/guide/app-look.md by apps/docs/scripts/sync-skill.mjs. Do not edit; edit the docs page. -->

# Shaping the look of an app

The default look of Cocoar is one of many. The same components become a sober back-office tool, a friendly mobile app, a publication or a dense workbench by changing **values, not code**: a theme. This page says what a theme can change, how to arrive at one, and how it gets into your app.

A brand colour is the smallest part of it. A theme also sets how round, how spacious, how dense, how deep, in which typeface and how lively an app is.

## Try it

The buttons load a preset into the [Theme Editor](../foundations/theming.md) of this site. The whole page follows, not only the card. **Open the editor** shows the controls behind it; **Reset** returns to the look of the site.

**Demo — `app-look/demos/AppLookPresets.vue`**

```vue
<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;" role="group" aria-label="Preset">
      <CoarButton
        v-for="item in presets"
        :key="item.value"
        :variant="preset === item.value ? 'primary' : 'secondary'"
        size="s"
        :aria-pressed="preset === item.value"
        @click="apply(item.value)"
      >
        {{ item.label }}
      </CoarButton>
      <CoarButton variant="ghost" size="s" @click="editor.open('brand')">Open the editor</CoarButton>
      <CoarButton variant="ghost" size="s" :disabled="preset === null" @click="reset">Reset</CoarButton>
    </div>

    <CoarCard variant="outlined" elevated>
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
          <strong style="font-size: 18px;">New project</strong>
          <CoarTag variant="accent">Draft</CoarTag>
          <CoarTag variant="success">On track</CoarTag>
          <CoarBadge content="3" />
        </div>
        <CoarNotice variant="info" label="Tip">Every control below follows the preset you chose.</CoarNotice>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px;">
          <CoarFormField label="Name">
            <CoarTextInput v-model="name" placeholder="Cocoar Portal" clearable />
          </CoarFormField>
          <CoarFormField label="Team">
            <CoarSelect v-model="team" :options="teams" />
          </CoarFormField>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 16px; align-items: center;">
          <CoarCheckbox v-model="isPublic" label="Make public" />
          <CoarSwitch v-model="notify" label="Notifications" />
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 8px;">
          <CoarButton variant="primary">Create</CoarButton>
          <CoarButton variant="secondary">Cancel</CoarButton>
          <CoarButton variant="tertiary">Save as template</CoarButton>
          <CoarButton variant="danger">Delete</CoarButton>
        </div>
      </div>
    </CoarCard>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import {
  CoarBadge, CoarButton, CoarCard, CoarCheckbox, CoarFormField, CoarNotice,
  CoarSelect, CoarSwitch, CoarTag, CoarTextInput,
} from '@cocoar/vue-ui';
import { useThemeEditorController } from '@cocoar/vue-ui/theme-editor';

// The controller drives the Theme Editor mounted in the layout of the app.
const editor = useThemeEditorController();
const presets = editor.presets.map(({ id, label }) => ({ value: id, label }));
const preset = ref<string | null>(null);

const name = ref('');
const team = ref('frontend');
const teams = [
  { value: 'frontend', label: 'Frontend' },
  { value: 'backend', label: 'Backend' },
  { value: 'design', label: 'Design' },
];
const isPublic = ref(true);
const notify = ref(false);

function apply(id: string) {
  editor.applyPreset(id);
}

function reset() {
  editor.reset();
}

let stop: (() => void) | undefined;
onMounted(() => {
  preset.value = editor.getState().preset;
  // Also follows a preset somebody picks in the panel itself.
  stop = editor.onChange(({ state }) => { preset.value = state.preset; });
});
onUnmounted(() => stop?.());
</script>
```

## 1. Start from a preset

A preset is a complete theme and a starting point. Pick the one closest to the product, then change what does not fit.

| Preset | Look | Fits |
|--------|------|------|
| `enterprise` | The library default: precise, almost square corners (2 px controls, 3 px cards), Poppins with Inter titles, soft shadows, blue accent. | Business applications, admin tools, anything that should feel exact. |
| `saas` | Modern web product: Zinc surfaces, Geist, indigo accent, 8 px controls, 12 px cards, refined shadows, crisp `0.75×` motion. | Web apps, SaaS products, modern workspaces. |
| `workbench` | Dense desktop tool built on [Compact presentation](../foundations/compact-presentation.md): Slate surfaces, Inter, 36 px controls and rows, flat cards separated by lines, fast `0.5×` motion. | Data-heavy screens: grids, calendars, dashboards, IDEs and back-office tools. |
| `mobile-ios` | Grouped `#F2F2F7` / OLED `#000000` canvas, shadowless white/charcoal cards, `system-ui`, Apple HIG colours, 12 px radii, wide 48 px switch. | iOS-inspired web apps and PWAs — pair with [`.coar-mobile`](./mobile.md) for touch sizes and bottom sheets. |
| `mobile` | Cross-platform mobile look: Onest, teal accent, pill buttons, 20 px cards, airy spacing, bouncy motion. | Consumer mobile apps and PWAs that share one look on iOS and Android — pair with [`.coar-mobile`](./mobile.md). |
| `editorial` | Warm paper surfaces, Newsreader serif titles with DM Sans body, relaxed line height, terracotta accent, shadowless cards, calm `1.25×` motion. | Blogs, magazines, knowledge bases, long-form reading. |
| `swiss` | Zero corners everywhere, no shadows, high-contrast neutral borders, Swiss signal red, linear `0.5×` motion. | Technical tools, Swiss-grid layouts, stark print-inspired products where chrome should disappear. |
| `calm-workspace` | Quiet work surfaces on [Compact presentation](../foundations/compact-presentation.md): graded neutral surfaces, Inter, 36 px control height, 6 px corners on controls and 8 px on cards, cards without shadow, visible field borders and a focus ring taken from the accent. Brand-neutral muted blue as a start. | Work applications where people search, compare and edit for hours: lists, tables, forms beside their source. |

**Calm Workspace and contrast.** With its starting values the field border measures at least 3.2:1 against page and card, and the focus ring at least 4.3:1 against page, card, hover and selection, in light and dark and also with a copper accent (`#b0501c`). A changed accent or changed surfaces can lose contrast: check again after changing them. A selected row differs from the others by a tint and accent text only; it is hard to tell in greyscale. Mark it yourself in the item slot, which tells you `selected`, on cards and on free surfaces alike; the preset does not add a mark:

```vue
<CoarDataList v-model:selected="selected" :items="orders" :item-key="(o) => o.id" selection="single">
  <template #item="{ item, selected }">
    {{ item.number }}
    <span v-if="selected">✓ Selected</span>
  </template>
</CoarDataList>
```

How to build work screens in this style, with or without the preset: [Calm Workspace](./calm-workspace.md).

Migrating from the earlier `playful`, `minimal` or `compact` preset ids: see [Theme Editor presets](./migration-theme-presets.md).

## 2. Tune the controls

Every control of the editor is one decision about the look. The table follows the sections of the panel. Its search finds a control by name, component or token; **Changed** shows what differs from the preset.

| Section | Controls | What it changes | Reach for it when |
|---------|----------|-----------------|-------------------|
| **Brand** | `accent`, `success`, `error`, `warning`, `info` | Five base colours. Each one generates a ten-step palette for light and for dark; fills, borders, text and hover states are taken from it, and the text on a fill is chosen black or white for contrast. | Always: the accent is the first thing to set. Change the status colours when they clash with the brand (a red brand needs a darker error). |
| **Surfaces & text** | Surface, text (primary to tertiary), divider, border and field-outline colours, each for light and dark; with Advanced disabled text and icons | The neutral colours of the loaded preset. | The preset is close but its surfaces are too cool, or its text too hard. |
| **Shape** | `radiusXxs` … `radiusXl` (0–32 px); `buttonRadius`, `inputRadius`, `cardRadius`, `tagRadius`, `dialogRadius`, and with Advanced `badgeRadius`, `menuRadius`, `popoverRadius`, `dropdownRadius`, `toastRadius` | The six steps every corner in the library names, and which step each component uses, from `0px` to `var(--coar-radius-full)` (a pill). | The whole product should be rounder or squarer in proportion (the scale), or one kind of component should stand out: pill buttons on square cards, or the reverse. |
| **Space & size** | `spacingXs` … `spacingXl` (0–96 px); `density` (0.75, 1, 1.33), `fieldPaddingX`; control heights, row height, panel, card and dialog padding, content gap | Padding and gaps of every component; the horizontal padding of buttons and fields (`fieldPaddingX` for fields alone); how tall controls are. | The app should breathe more or fit more on a screen; toolbars and forms feel cramped or loose; the controls are a few pixels too tall. |
| **Type** | `fontBody`, `fontTitle`; sizes of body, action, field and caption text, weights of actions and labels, line height; sizes and weights of titles and headings | The family of text and controls, and of display and title text; the size and weight of the text of components. The theme names a font; the app loads it. | The brand has a typeface, or the default pairing is too characterful or too neutral; the text is a size too small. |
| **Depth** | `cardShadow`, `dialogShadow`, and with Advanced `menuShadow`, `popoverShadow`, `dropdownShadow`, `toastShadow`; colour, width and offset of the focus ring | The shadow of each floating or raised surface, from `none` to `var(--coar-shadow-xl)`. | A flat look (none), or more separation of overlays on busy screens. |
| **Motion** | `motionScale` (0–3); with Advanced the easing | Multiplies every transition duration; 0 turns motion off. | A calmer or a livelier product. |
| **Components** (Advanced) | Menu items, sidebar, data grid header, switch, navbar, pagination | What belongs to one component and a theme of the library sets itself. | One component is off while the rest fits; rarely needed. |
| **Semantic roles** (Advanced) | In Brand: which palette step a role uses (primary background, hover, subtle fills, bold text …) | The mapping from palette to role, per scheme. | A single role is too strong or too weak; rarely needed. |
| **Palette steps** (Advanced) | In Brand, the palette editor of a base colour: lightness and chroma of single steps | The curve a palette is drawn on. | A generated shade is off for one brand colour; rarely needed. |

`useThemeEditorController().inputs` has the same list as data, with the section, the type, the range or options, the default and the tokens of every one ([Driving the editor from code](../foundations/theming.md#driving-the-editor-from-code)).

## 3. Three looks, worked through

Each example is a preset plus a handful of values: what you would click in the editor, written as the patch the controller takes.

### A public-service back office

Sober, dense, nothing decorative. Square corners, Inter and no shadows come from `swiss`; a restrained blue and softer borders do the rest.

```ts
editor.setState({
  preset: 'swiss',
  controls: { accent: '#1d4ed8' },
  roleValues: { '--coar-border-neutral': 'light-dark(#cbd5e1, #334155)' },
});
```

### A consumer app

Friendly and soft. `mobile` brings pill buttons, round cards and generous spacing; a warm rose accent, Nunito for text and titles, and slightly deeper cards make it a product of its own.

```ts
editor.setState({
  preset: 'mobile',
  controls: {
    accent: '#e11d48', fontBody: 'Nunito', fontTitle: 'Nunito',
    cardShadow: 'var(--coar-shadow-m)', motionScale: 1.25,
  },
});
```

On phones, combine it with [`.coar-mobile`](./mobile.md): the theme decides the look, the mobile presentation the size of touch targets and bottom-sheet behaviour.

### A data-heavy dashboard

As much information per screen as stays readable. `workbench` sets small Inter type, Slate surfaces, flat cards and 36 px rows; a teal accent and even tighter rows suit a screen of grids and charts.

```ts
editor.setState({
  preset: 'workbench',
  controls: { accent: '#0f766e' },
  roleValues: { '--coar-interactive-row-height': '32px' },
});
```

## 4. Take it into the app

The editor is a design tool, not a runtime dependency: its result is one CSS file.

1. **Export.** Name the theme in the editor and choose **Download CSS**, or call `editor.toCss('myapp')`. The file holds every value of the theme, for the class `coar-theme--myapp`.
2. **Load it** after the Cocoar stylesheet and put the class on the root element:

   ```ts
   import '@cocoar/vue-ui/styles';
   import './coar-theme--myapp.css';
   ```

   ```html
   <html class="coar-theme--myapp">
   ```

   If Vite builds your app, set the CSS target from [Building it with Vite](../foundations/theming.md#building-it-with-vite) first: with Vite's default target the build rewrites the theme's `light-dark()` values and the themed area loses its colours.

3. **Load the fonts** the theme names. The file starts with a comment that lists them. `@cocoar/vue-ui/fonts` ships Poppins and Inter, `@cocoar/vue-ui/fonts/compact` the Inter weights of Compact, Workbench and Calm Workspace, `@cocoar/vue-ui/fonts/onest` Onest; any other family (such as Geist, DM Sans or Newsreader) is yours to load.
4. **Keep the state** (`editor.getState()`, plain JSON) next to the CSS if you want to continue in the editor later: `editor.setState(state)` loads it again.

Details of the file, nested themes and `.coar-theme-none`: [Theme Editor, Exporting](../foundations/theming.md#exporting). For a brand colour alone, without a theme file, see [Theming](./theming.md).

## What a theme does not change

- **Behaviour and structure.** Components keep their API, their markup and their layout rules. A theme changes values.
- **Light and dark.** Every theme has both; the `dark-mode` class of the app chooses.
- **Touch sizes.** [`.coar-mobile`](./mobile.md) raises targets for phones in any theme.

## When a tool or an AI agent designs the app

A theme is the place where a generated app stops looking like every other one. Before building screens:

1. Ask what the product is and for whom, then **choose a preset on purpose**; `enterprise` is a decision, not the absence of one.
2. Set the **accent** and check the status colours against it.
3. Decide **corners, spacing, density and depth** together: they carry the character more than the colour does.
4. Name the **typeface**, and load it.
5. Mount `<CoarThemeEditor />` while designing and drive it through its [controller](../foundations/theming.md#driving-the-editor-from-code): the user sees each change, adjusts it in the panel, and `onChange` reports what they changed (`source: 'user'`).
6. Ship the exported CSS, not the editor.
