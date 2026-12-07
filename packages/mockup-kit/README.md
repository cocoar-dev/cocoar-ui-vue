# @cocoar/vue-mockup-kit

Design an app with the real Cocoar components, and shape its look together with a tool or an
AI agent: the kit puts your screens into a shell with the live [Theme Editor](https://docs.cocoar.dev/cocoar-ui-vue/foundations/theming),
saves every change of the theme to files, and lets a tool on your computer turn the controls
while you watch.

> **Preview, not on npm yet.** The package is private in this repository. Use it from a
> checkout (below) until it is published.

## A new mockup

From a checkout of this repository, with its packages built (`pnpm build`):

```sh
node packages/mockup-kit/bin/cli.mjs init ../acme-mockup
cd ../acme-mockup
pnpm install
pnpm dev
```

The folder is a small Vite app that links to the packages of the checkout. Inside the
repository, `packages/mockup-kit/template` itself runs the same way
(`pnpm --filter @cocoar/mockup-template dev`).

## What you get

```ts
// vite.config.ts
import { cocoarMockup } from '@cocoar/vue-mockup-kit/vite';
export default defineConfig({ plugins: [vue(), cocoarMockup({ name: 'acme' })] });
```

```ts
// src/main.ts
import '@cocoar/vue-ui/fonts';
import '@cocoar/vue-ui/styles';
import '@cocoar/vue-mockup-kit/styles';
import { createMockup } from '@cocoar/vue-mockup-kit';

createMockup({ title: 'Acme', screens: import.meta.glob('./screens/*.vue', { eager: true }) }).mount('#app');
```

- **Screens**: every component under `src/screens/`, named after its file. Build them with
  `@cocoar/vue-ui` and its companion packages, exactly as in the app.
- **The bar** switches the screen, the device and light or dark. *Phone* shows the screen
  390 px wide in the `coar-mobile` presentation, *Tablet* 820 px wide. The address keeps the
  choice (`#/Orders?device=phone`). Overlays (dialogs, menus) open over the whole page, not
  inside the frame.
- **The Theme Editor** (bottom right) changes the look. Every change of the theme is saved at once:
  - `theme.json`: the state of the editor (`getState()` without the scheme it shows). Commit
    it. Edit it by hand or with a tool and the open page follows.
  - `coar-theme--<name>.css`: the same theme as the file an app loads
    (`<html class="coar-theme--<name>">`, after `@cocoar/vue-ui/styles`).

  Light or dark, the screen and the device are what the page shows; they are not saved.
  Loading a theme is not a change either: a file you wrote by hand stays as you wrote it
  until somebody changes the theme, and the CSS file is brought in step with it.
  A `theme.json` that is not valid JSON, or that the editor refuses, is reported in the page
  and left as it is: nothing is saved over it until it is fixed or removed.
  With several pages open, a change in one reaches the others.
- `pnpm export` (`vite build`) writes the mockup as static files with the saved theme.

Use `<CoarMockupShell :screens :title />` directly, with `:standalone="false"`, inside an app
that already mounts `<CoarThemeEditor />` and `<CoarOverlayHost />`.

## Driving it from a tool

While the dev server runs, `.cocoar-mockup/bridge.json` (never commit it) says how to reach it:

```json
{ "url": "http://localhost:5173", "token": "…", "name": "acme", "theme": "theme.json", "css": "coar-theme--acme.css" }
```

```sh
curl -X POST "$URL/__cocoar-mockup/call" -H "x-cocoar-mockup-token: $TOKEN" \
  -d '{ "method": "setState", "args": [{ "preset": "playful", "controls": { "accent": "#0f766e" } }] }'
```

The call is passed to the open page and answered with `{ "ok": true, "value": … }`, or with
`{ "ok": false, "error": { "message", "issues" } }` and a status that says why (401 no token,
409 no page open, 422 the page refused, 504 no answer).

| Method | Arguments | Does |
|--------|-----------|------|
| `describe` | – | Controls (type, range or options, default, tokens, section), presets, sections, screens, devices, what is shown |
| `getState` | – | `{ theme, presentation }` |
| `setState` | a patch | Changes the theme as [`setState` of the controller](https://docs.cocoar.dev/cocoar-ui-vue/foundations/theming#driving-the-editor-from-code): validated, applied as a whole or not at all |
| `applyPreset` | preset id | Loads `enterprise`, `saas`, `playful`, `minimal` or `compact` |
| `reset` | – | Removes everything the editor changed |
| `open`, `close` | section id | Opens the panel of the editor at a section, or closes it |
| `getPresentation`, `setPresentation` | `{ screen?, device?, scheme? }` | Reads or changes what the page shows |

A call goes to the page that opened last. Only these methods exist, and the page checks
every value again.

## Who can reach it

- **Calls** (`/__cocoar-mockup/call`) are answered for requests from this computer that carry
  the token. The server runs no code a request brings.
- **Theme files** are written from what an open page reports over the socket of the dev
  server, for pages of this computer only: `theme.json` (an object, at most 256 kB) and the
  CSS file (it must be the theme of this mockup, at most 4 MB). The editor validates a theme
  when it loads it; the CSS file is written as the page sent it. Another program on this
  computer that connects to the dev server's socket can therefore change these two files.
  Nothing outside the folder of the mockup is written.
- With `vite --host` the plugin warns: the page is then reachable from the network, tools
  still have to call from this computer.
