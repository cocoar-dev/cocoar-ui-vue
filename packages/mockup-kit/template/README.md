# Mockup

A mockup built with the real Cocoar components (`@cocoar/vue-ui`) and its live Theme Editor.

```sh
pnpm install
pnpm dev
```

- **Screens** are the components under `src/screens/`; a file name is the name of its screen.
- **The bar** at the top switches the screen, the device (a phone uses the `coar-mobile` presentation) and light or dark.
- **The Theme Editor** (bottom right) shapes the look. Every change is saved at once:
  - `theme.json`: the state of the editor. Commit it; edit it by hand or with a tool and the page follows.
  - `coar-theme--mockup.css`: the same theme as the file an app loads (`<html class="coar-theme--mockup">`).
- **Checkpoints** (the tab beside the presets) are named themes to return to, kept in `checkpoints.json`. *On opening* is set for you: it is the theme the page opened with.
- `pnpm export` builds the mockup as static files (`dist/`) with the saved theme.

An AI agent can shape the look with you: `.mcp.json` registers `cocoar-mockup mcp`, whose tools
turn the controls of the Theme Editor in the open page and read back what you adjusted. It
needs `pnpm dev` running and the page open in a browser.
