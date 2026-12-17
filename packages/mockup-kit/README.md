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

The folder is a small Vite app that links to the packages of the checkout. A mockup that lies
inside another pnpm workspace is installed on its own, with `pnpm install --ignore-workspace`;
`init` says so when it sees one. Inside the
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
- **Checkpoints** (the tab beside the presets in the editor) are named themes to return to.
  In a mockup they are kept in `checkpoints.json` beside the theme, not in the browser; commit
  it to keep the directions you tried. When the page opens with a saved theme, the kit sets the
  checkpoint **On opening** (one, renewed when the theme was another): *Starting point* in that
  tab is the look without any theme, which the page then saves as the theme, and *On opening*
  brings back what you came with. A `checkpoints.json` that is not a list of checkpoints is
  reported in the page and left as it is, like a `theme.json` that cannot be used. A static
  build (`pnpm export`) has no folder to write to: checkpoints set there stay in the browser.
- `pnpm export` (`vite build`) writes the mockup as static files with the saved theme.

Use `<CoarMockupShell :screens :title />` directly, with `:standalone="false"`, inside an app
that already mounts `<CoarThemeEditor />` and `<CoarOverlayHost />`.

## Designing with an AI agent

`cocoar-mockup mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server for
the mockup: an agent turns the controls of the Theme Editor while you watch, you adjust what
it proposed in the panel, and it reads back what you changed.

A mockup made with `init` brings `.mcp.json`, which agents that read it (Claude Code, for
one) offer to start. Anywhere else, register the command with the folder of the mockup:

```sh
pnpm exec cocoar-mockup mcp                       # in the folder of the mockup
node <checkout>/packages/mockup-kit/bin/cli.mjs mcp --project <folder of the mockup>
```

An agent with a shell needs no registration: `tool` runs one tool of the server and prints
its answer, and without a name lists them.

```sh
node <checkout>/packages/mockup-kit/bin/cli.mjs tool --project <folder>
node <checkout>/packages/mockup-kit/bin/cli.mjs tool set_theme '{ "patch": { "preset": "saas" } }' --project <folder>
```

The server needs the dev server running (`pnpm dev`) and the page open in a browser; its
tools say so when something is missing.

How an agent goes about it, from the first question to the files it hands over, is the skill
`cocoar-mockup` of the repository (`.alta/skills/cocoar-mockup`).

| Tool | Does |
|------|------|
| `mockup_status` | Is the dev server running, is the page open, where are the files |
| `describe_theme_controls` | Presets, every input of a theme (controls, single values, colour roles) with type, range, options or format and default, sections, screens, devices |
| `get_theme` | The theme and what the page shows; from `theme.json` when no page is open |
| `set_theme` | Applies a patch to the theme (validated, whole or not at all) and says whether it was saved; `show` opens the section of the editor it concerns |
| `apply_preset`, `reset_theme` | Loads a preset; removes every change (the look without any theme) |
| `show` | Chooses the screen, the device and light or dark |
| `open_editor` | Opens the panel at a section, or closes it |
| `list_checkpoints` | The checkpoints of the editor, newest first, with who set each, which one is shown and which is the proposal |
| `save_checkpoint`, `restore_checkpoint` | Sets a checkpoint of the theme under a name; shows the theme of one again |
| `mark_proposal` | Remembers the theme as the agent's proposal (`.cocoar-mockup/proposal.json`) and sets a checkpoint of it; what the agent changes afterwards is added to the proposal, the checkpoint stays |
| `get_user_changes` | What the user changed since the proposal, or since a checkpoint that is named: `{ path, proposed, now }` per value |
| `export_css` | Where the CSS file of the theme is and how an app uses it |

Changing the theme always goes through the open page, where the editor validates it; the
server writes no theme itself. A change answers with `saved`: while `theme.json` cannot be
used, the page shows the change but keeps the file, and the answer carries a warning.

## Driving it from a tool

While the dev server runs, `.cocoar-mockup/bridge.json` (never commit it) says how to reach it,
with the address the server listens on:

```json
{ "url": "http://[::1]:5173", "token": "…", "name": "acme", "theme": "theme.json", "css": "coar-theme--acme.css", "checkpoints": "checkpoints.json" }
```

```sh
curl -X POST "$URL/__cocoar-mockup/call" -H "x-cocoar-mockup-token: $TOKEN" \
  -d '{ "method": "setState", "args": [{ "preset": "mobile", "controls": { "accent": "#0f766e" } }] }'
```

The call is passed to the open page and answered with `{ "ok": true, "value": … }`, or with
`{ "ok": false, "error": { "message", "issues" } }` and a status that says why (401 no token,
409 no page open, 422 the page refused, 504 no answer).

| Method | Arguments | Does |
|--------|-----------|------|
| `describe` | – | Inputs (how a patch sets each, type, range, options or format, default, tokens, section), presets, sections, screens, devices, what is shown |
| `getState` | – | `{ theme, presentation, saved, problem }` |
| `setState` | a patch | Answers `{ theme, saved, problem }`. Changes the theme as [`setState` of the controller](https://docs.cocoar.dev/cocoar-ui-vue/foundations/theming#driving-the-editor-from-code): validated, applied as a whole or not at all |
| `applyPreset` | preset id | Loads `enterprise`, `saas`, `workbench`, `mobile-ios`, `mobile`, `editorial`, `swiss` or `calm-workspace` |
| `reset` | – | Removes everything the editor changed |
| `open`, `close` | section id | Opens the panel of the editor at a section, or closes it |
| `getPresentation`, `setPresentation` | `{ screen?, device?, scheme? }` | Reads or changes what the page shows |
| `listCheckpoints` | – | `{ checkpoints, current }`: the checkpoints with their themes, and the id of the one shown |
| `saveCheckpoint` | name, `by` (`agent` unless given) | Sets a checkpoint of the theme now and answers with it |
| `restoreCheckpoint` | checkpoint id | Shows its theme; answers as `setState` |

A call goes to the page that opened last. Only these methods exist, and the page checks
every value again.

## Who can reach it

- **The MCP server** runs as your user, reads `.cocoar-mockup/bridge.json` of the folder it
  is given and writes `.cocoar-mockup/proposal.json` there. It opens no port.
- **Calls** (`/__cocoar-mockup/call`) are answered for requests from this computer that carry
  the token. The server runs no code a request brings.
- **Theme files** are written from what an open page reports over the socket of the dev
  server, for pages of this computer only: `theme.json` (an object, at most 256 kB) and the
  CSS file (it must be the theme of this mockup, at most 4 MB). The editor validates a theme
  when it loads it; the CSS file is written as the page sent it. Another program on this
  computer that connects to the dev server's socket can therefore change these two files,
  and `checkpoints.json` (a list of checkpoints, at most 8 MB) the same way.
  Nothing outside the folder of the mockup is written.
- With `vite --host` the plugin warns: the page is then reachable from the network, tools
  still have to call from this computer.
