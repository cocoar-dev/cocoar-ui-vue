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
- `pnpm export` builds the mockup as static files (`dist/`) with the saved theme.

A tool on this computer can drive the page while it is open: `.cocoar-mockup/bridge.json` holds
the address of the dev server and a token for `POST /__cocoar-mockup/call`.
