---
description: "Migrating to Cocoar UI 5.0: only two Preview parts change incompatibly, the Page Builder and the presets of the Theme Editor."
---

# Migrating to 5.0

5.0 is a major version because of **two parts that are still Preview**: the Page Builder and the presets of the Theme
Editor. Everything else keeps its API; the changes since 4.0 are additions and fixes, listed in the
[release notes](/guide/changelog).

## TL;DR

| If you… | …then you need to |
| --- | --- |
| Use **`@cocoar/vue-page-builder`** | Read [Page Builder 5.0](/guide/migration-page-builder-5): the Builder has one authoring mode, which writes Element Code, and custom elements declare `quickProperties`. Documents need no change. |
| Use **presets of the Theme Editor** by id (`applyPreset`, saved `theme.json` files) | Read [Theme Editor presets](/guide/migration-theme-presets): `playful`, `minimal` and `compact` have successors with other ids. Exported CSS files keep working. |
| None of the above | **Nothing — update the versions and you are done.** |

Update all `@cocoar/*` packages together to the same version.
