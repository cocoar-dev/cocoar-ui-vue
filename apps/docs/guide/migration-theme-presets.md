---
description: "The Theme Editor presets were rebuilt around product types; playful, minimal and compact were replaced by workbench, mobile-ios, mobile, editorial and swiss."
---

# Migrating Theme Editor presets

The built-in presets of `@cocoar/vue-ui/theme-editor` (Preview) were rebuilt from scratch around distinct product types, configuring neutral surfaces, light/dark accents, typography, spacing, depth and motion together.

## What changed

| Previous preset id | Replacement | Notes |
|--------------------|-------------|-------|
| `enterprise` | `enterprise` | Unchanged — still the library default. |
| `saas` | `saas` (**Product / SaaS**) | Rebuilt with Zinc surfaces, Geist, indigo accent, refined shadows and `0.75×` motion. |
| `compact` | `workbench` (**Workbench**) | Dense 36 px desktop tool built on `COMPACT_THEME` with Slate surfaces, Inter, flat cards and `0.5×` motion. |
| `playful` | `mobile` (**Mobile (App)**) | Pill buttons, generous spacing, Onest, teal accent and bouncy motion. |
| `minimal` | `swiss` (**Swiss / Minimal**) | `0px` radii, no shadows, high-contrast lines, Swiss signal red and linear motion. |
| *(new)* | `mobile-ios` (**Mobile (iOS)**) | Grouped surfaces, shadowless cards, `system-ui` and Apple HIG light/dark colours — pair with [`.coar-mobile`](./mobile). |
| *(new)* | `editorial` (**Editorial / Blog**) | Warm paper, Newsreader serif titles, DM Sans body, relaxed line height and terracotta accent. |

## What is unaffected

- **`.coar-compact` and `COMPACT_THEME`** are unchanged. Mounting `<CoarThemeEditor />` inside a `.coar-compact` subtree still initializes from and resets to `COMPACT_THEME`.
- **Exported `coar-theme--*.css` files** are standalone snapshots and keep working without changes.

## Updating code and saved states

1. Replace removed preset ids in calls to `useThemeEditorController().applyPreset(...)` or `setState({ preset: ... })`:
   - `'compact'` → `'workbench'`
   - `'playful'` → `'mobile'`
   - `'minimal'` → `'swiss'`
2. In saved `theme.json` or `checkpoints.json` files (such as from `@cocoar/vue-mockup-kit`), update `"preset"` to the matching replacement id above — or set `"preset": null` if the file already overrides all relevant values.
3. Because `saas` now defines its own neutral surfaces, typography and shadows, a saved state built on top of the old `saas` preset may look different unless its previous values are exported or set explicitly.
