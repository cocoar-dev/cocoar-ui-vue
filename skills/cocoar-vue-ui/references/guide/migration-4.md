<!-- Generated from apps/docs/guide/migration-4.md by apps/docs/scripts/sync-skill.mjs. Do not edit; edit the docs page. -->

# Migrating to 4.0

4.0 is a major version because of **one package**: `@cocoar/vue-object-editor`, which is still Preview. Every other
package keeps its API; their changes since 3.3 are additions and fixes, listed in the
[release notes](https://docs.cocoar.dev/cocoar-ui-vue/guide/changelog).

## TL;DR

| If you… | …then you need to |
| --- | --- |
| Use **`@cocoar/vue-object-editor`** | Read [Object Editor values](./migration-object-editor-values.md): `null` and empty values are kept (`presence="filled"` gives the previous behaviour), and the type id `list` now means an ordered list of single values (the former list is `group-list`). |
| Compile with **`moduleResolution: "node16"` or `"nodenext"`** | Expect type errors you did not see before: the types of the packages now resolve there, where they used to fall back to `any`. Fix them as you would any type error. |
| None of the above | **Nothing — update the versions and you are done.** |

## Object Editor

Two changes are incompatible, both in the Preview package `@cocoar/vue-object-editor`:

- **Values are kept as set.** An emptied value no longer removes its key, and `required` counts a key with `null` or
  an empty value as present. Pass `presence="filled"` (or `{ presence: 'filled' }` to `validateValue`) to keep the
  form behaviour.
- **Type ids.** `list` is an ordered list of single values, edited row by row; the read-only list of objects is
  `group-list`, and `tags` stands for unique strings.

Both, with tables of before and after: [Object Editor values](./migration-object-editor-values.md).

## Types under node16 / nodenext

Apps with `"type": "module"` and `moduleResolution: "node16"` or `"nodenext"` read the packages' declarations as ES
modules. Before 4.0 those declarations had relative imports without file extensions: with `skipLibCheck` the
exports silently became `any` (and `export *` re-exports vanished), so mistakes went unreported. From 4.0 every entry
point ships one bundled declaration file that resolves in every mode. Nothing changes under
`moduleResolution: "bundler"`, the setting of Vite projects.
