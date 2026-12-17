---
name: cocoar-mockup
description: Design an app together with the user as a live mockup built from the real Cocoar components (@cocoar/vue-ui) - create the mockup with the mockup kit, build its screens, choose a theme on purpose and turn the controls of the Theme Editor while the user watches, let the user adjust it in the editor, read back what they changed, and hand over the screens and the theme files. Use it when the user asks for a mockup, a prototype, a design or "how could this app look" for an app that uses or will use Cocoar.
---

# A mockup with the user, in Cocoar

The result of this skill is a folder the user can run: screens written with the real components, and a
theme that makes the app look like *this* product, not like every other Cocoar app. The user watches the
page while you work, adjusts the look in the Theme Editor, and you read what they changed.

Two things decide whether it is good:

- **The look is chosen, not left.** `@cocoar/vue-ui` has a default look and five presets; a theme sets
  brand colours, corners, spacing, density, depth, typeface and motion. An app in the untouched default is
  a missed decision. Read "Shaping the look of an app" (`references/guide/app-look.md` of the skill
  `cocoar-vue-ui`, or `apps/docs/guide/app-look.md` in the repository) before you propose anything.
- **The user steers.** You propose; they see it at once and change it in the editor. What they change is
  their intent: carry it over to what they did not touch.

## What you need

- The skill **`cocoar-vue-ui`** for the components: which exist, their props, what each supports on
  desktop, tablet and phone. Do not write a component from memory.
- A **checkout of `cocoar-ui-vue` with its packages built** (`pnpm install && pnpm build` there). The
  mockup kit is not on npm yet, so a mockup links to the checkout. In the repository itself you have it;
  anywhere else ask the user where it is when you do not know.
- A browser the user sees. In CodeAlta: `alta browser open <address>`.

## 1. Ask before you build

Unless the request already says it, ask briefly, in one message:

- What is the app for, and who uses it (staff all day, customers now and then, people in the field)?
- On which devices (desktop, tablet, phone)?
- Is there a brand: a colour, a typeface, an existing product it should sit next to?
- Which two or three screens matter most?

Then say in two or three sentences which **direction** you take and why: the preset you start from and
what you change. Offer a second direction when the brief leaves room ("sober and dense" against "friendly
and roomy"). Do not ask the user to choose controls; propose and show.

## 2. Create the mockup

```sh
node <checkout>/packages/mockup-kit/bin/cli.mjs init <folder> [--name <theme>]
cd <folder> && pnpm install
```

Inside another pnpm workspace (a folder of a repository that has `pnpm-workspace.yaml`, this repository
included) install it on its own: `pnpm install --ignore-workspace`. `init` says so when it sees one.

`<folder>` must be empty or new; put it beside or inside the project of the app (`mockup/`). The theme
name becomes the class `coar-theme--<name>` and the CSS file of the same name.

Start the dev server as a background job, not as a command you wait for, and open the page:

```text
alta job start --command "cd <folder> && pnpm dev" --title "Mockup dev server"
alta browser open http://localhost:5173        # the address the server prints
```

## 3. Build the screens

Each file under `<folder>/src/screens/` is a screen, named after the file (`Orders.vue` → "Orders"). The
page reloads as you save.

- Use the components of `@cocoar/vue-ui` and its companion packages as the app will (`CoarButton`,
  `CoarFormField`, `CoarDataGrid`, `CoarCalendar` …). Add a companion package to the mockup's
  `package.json` as `link:<checkout>/packages/<name>` and import its stylesheet, as its page in the skill says.
- Lay screens out with plain CSS and the tokens (`var(--coar-spacing-m)`, `var(--coar-text-neutral-tertiary)`).
  No hard-coded colours, radii or font sizes: they would not follow the theme.
- Realistic content, in the language of the product. Three believable rows say more than "Lorem ipsum".
- Build the screens that matter first, each complete enough to judge: its main list or form, its primary
  action, one state that is not the happy path (empty, error, a long name).
- Check every screen on the devices the app is for and in dark (step 4, `show`).

## 4. Shape the look, in front of the user

The tools below are the tools of the MCP server `cocoar-mockup`, which the mockup's `.mcp.json` registers.
In CodeAlta activate it with `alta mcp activate cocoar-mockup` when the folder of the mockup is the project.
For a mockup in a subfolder, do not add a server to the project's files: run each tool from the shell
instead, which needs no registration and answers with the same JSON:

```sh
node <checkout>/packages/mockup-kit/bin/cli.mjs tool --project <folder>                      # lists the tools
node <checkout>/packages/mockup-kit/bin/cli.mjs tool set_theme '{ "patch": { "preset": "saas" } }' --project <folder>
```

The tools, in the order you use them:

1. `mockup_status`: must say `ready: true` and `saving: true`. When it does not, it says why; fix that first.
2. `describe_theme_controls`: the presets, the screens, the sections of the editor, and under `inputs`
   everything of a theme that is set by name. Each input names its `source`, the part of a patch that takes
   it (`controls`, `roleValues` or `semantic`), and its range, options or format; start with the ones of
   `level: "basic"`. Read it once.
3. `set_theme` with a `preset` and the controls you change, in **one** patch, so the user sees one step:
   `{ "patch": { "preset": "saas", "controls": { "accent": "#0f766e", "fontBody": "Inter", "cardShadow": "none" } }, "show": "brand" }`.
   `show` opens the editor at the section (`brand`, `surfaces`, `shape`, `space`, `type`, `depth`, `motion`, `components`), so the user sees where you were.
4. `show` to walk through the screens, the devices and dark: `{ "screen": "Orders", "device": "phone", "scheme": "dark" }`.
   Look at each (a screenshot of the browser) and fix what breaks: a table that does not fit a phone is a
   screen to change, not a theme to change.
5. `mark_proposal` when the look is your proposal. It becomes a checkpoint named "Proposal" in the
   Checkpoints tab of the editor, marked as yours, which the user can return to at any time.

Every changing tool answers with `saved`. When it is `false`, stop and tell the user what the warning
says: the change is on the page but will be lost with the next reload.

**Checkpoints** are how the user and you go back. The editor has a Checkpoints tab beside the presets;
the list is kept in `<folder>/checkpoints.json`. `list_checkpoints` shows it, `save_checkpoint` sets one
under a name the user will read ("Warmer, rounder") before you try another direction, and
`restore_checkpoint` shows one again. The kit sets "On opening" by itself. Never use `reset_theme` to go
back: it removes the theme altogether, and the bare default look is then what is saved.

A theme is more than its accent. Decide these together, they carry the character:

| Decide | With | Think of |
| --- | --- | --- |
| Starting point | `preset` | enterprise library default · saas modern web product · workbench dense desktop tool · mobile-ios iOS grouped · mobile cross-platform app · editorial warm serif · swiss flat and square · calm-workspace quiet work surfaces, focus ring from the accent |
| Colour | `accent`, status colours | the brand colour; a red brand needs a darker `error` |
| Corners | `buttonRadius`, `inputRadius`, `cardRadius`, the radius scale | square reads technical, round friendly; keep one logic |
| Room | spacing scale, `density`, `fieldPaddingX` | how much fits a screen against how calm it feels |
| Depth | `cardShadow` and the other shadows | flat for tools, lifted for consumer products |
| Type | `fontBody`, `fontTitle` | one family is calmer; the app must load the font |
| Motion | `motionScale` | lower for tools people use all day |
| Sizes | `roleValues` | text sizes and weights, titles and headings, line height, control heights, row height, paddings |
| Surfaces and text | `roleValues` | surfaces, text down to tertiary, borders, icons; a colour for light and for dark: `"light-dark(#fffcf7, #3a302a)"` |
| Focus | `roleValues` | `--coar-focus-color`, `--coar-focus-width`: a ring that is seen on the brand's surfaces |

## 5. Hand over, and read what the user changed

Tell the user, in a few lines:

- what you built and where the page is;
- the direction of the look and the three or four decisions behind it;
- that they can change anything in the **Theme Editor** (the round button at the bottom right; you can
  open it with `open_editor`), and switch screen, device and dark in the bar at the top;
- in CodeAlta, that the toolbar of the browser lets them mark an element and write a note; the notes
  come with their next message.

Then end your turn. Do not wait or poll.

When they answer:

1. `get_user_changes`: what they changed since `mark_proposal`, value by value. When they say they went
   back to an earlier state or set a checkpoint of their own, `list_checkpoints` first: `current` is the
   checkpoint on screen, and `get_user_changes` takes the id of any checkpoint to compare with.
2. Read the **intent**, not only the values. Buttons made round: probably inputs, tags and cards too.
   A smaller control height: probably tighter spacing and smaller text as well. A warmer accent: check the
   status colours against it.
3. Say what you understood in a sentence, apply it with one `set_theme`, and `mark_proposal` again.
4. Their notes on elements and their message come first where they contradict the values: ask when the
   two disagree, do not guess.

Repeat until they are content. Changes of yours through the tools are added to the proposal, so
`get_user_changes` keeps showing only what the user did.

## 6. What the user gets

- `<folder>/src/screens/*.vue`: the screens, written as the app will write them.
- `<folder>/theme.json`: the state of the editor. With it the look can be continued later.
- `<folder>/checkpoints.json`: the directions that were tried, by name.
- `<folder>/coar-theme--<name>.css`: the theme for the app (`export_css` says where it is). In the app:
  import it after `@cocoar/vue-ui/styles`, put `class="coar-theme--<name>"` on `<html>`, and load the
  fonts its first comment names.
- `pnpm export` in the folder writes the mockup as static files (`dist/`) to pass on.

Stop the dev server job when the session ends, unless the user wants to keep looking. Commit nothing by
yourself; `.cocoar-mockup/` (the address and token of the running server) is ignored by git and stays so.

## Do not

- Do not leave the default look without saying that you chose it.
- Do not rebuild a component with `<div>`s because it is quicker: the mockup is worth what its components are.
- Do not hard-code colours, radii, spacing or font sizes in a screen.
- Do not edit `theme.json` by hand while the page is open and the tools work: change the theme through
  them, so it is validated and the user sees it.
- Do not tell the user a change is saved when the tool said `saved: false`.
- Do not publish, deploy or share the mockup anywhere unless the user asks.

## Use it in every project

The skill lives in this repository (`.alta/skills/cocoar-mockup`). To have it in all projects, copy or
link the folder to the skills of the user, for example:

```sh
ln -s <checkout>/.alta/skills/cocoar-mockup ~/.agents/skills/cocoar-mockup
npx @cocoar/vue-ui skill -g        # the component reference, cocoar-vue-ui
```
