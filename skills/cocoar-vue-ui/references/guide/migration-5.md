<!-- Generated from apps/docs/guide/migration-5.md by apps/docs/scripts/sync-skill.mjs. Do not edit; edit the docs page. -->

# Migrating to 5.0

5.0 is a major version because of **two parts that are still Preview**: the Page Builder and the presets of the Theme
Editor. Everything else keeps its API; the changes since 4.0 are additions and fixes, listed in the
[release notes](https://docs.cocoar.dev/cocoar-ui-vue/guide/changelog).

## TL;DR

| If you… | …then you need to |
| --- | --- |
| Use **`@cocoar/vue-page-builder`** | Read [Page Builder 5.0](./migration-page-builder-5.md): the Builder has one authoring mode, which writes Element Code, and custom elements declare `quickProperties`. Documents need no change. |
| Use **presets of the Theme Editor** by id (`applyPreset`, saved `theme.json` files) | Read [Theme Editor presets](./migration-theme-presets.md): `playful`, `minimal` and `compact` have successors with other ids. Exported CSS files keep working. |
| None of the above | **Nothing — update the versions and you are done.** |

Update all `@cocoar/*` packages together to the same version.
