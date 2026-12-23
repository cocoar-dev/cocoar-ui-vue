import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { viteFsUrl } from './helpers';

// Phase 2 of .alta/plans/2026-12-14-calm-workspace.md: the Calm Workspace preset.
// Roles and contrast are WCAG 2 contrast ratios of the sRGB colours the browser
// resolves; the editor's own text-on-fill warning uses APCA and is covered by
// text-on-fill.spec.ts. Set SURFACE_EVIDENCE=<dir outside the repository> to keep
// the measurements.

const evidence = process.env.SURFACE_EVIDENCE;
const repo = resolve(import.meta.dirname, '../../..');
const fs = (path: string) => viteFsUrl(resolve(repo, path));
const stateUrl = fs('packages/ui/src/components/theme-editor/theme-editor-state.ts');
const controllerUrl = fs('packages/ui/src/components/theme-editor/theme-editor-controller.ts');
const probeUrl = fs('apps/playground/e2e/fixtures/calm-workspace-probe.ts');
const accents = { calm: '#3a6ea5', copper: '#b0501c' } as const;
type Accent = keyof typeof accents;

function record(name: string, data: unknown) {
  const body = JSON.stringify(data, null, 2);
  void test.info().attach(name + '.json', { body, contentType: 'application/json' });
  if (evidence) {
    mkdirSync(evidence, { recursive: true });
    writeFileSync(join(evidence, name + '.json'), body);
  }
}

const helper = `
window.__rgb = (c) => { const k = document.createElement('canvas'); k.width = k.height = 1; const g = k.getContext('2d'); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3)); };
window.__contrast = (a, b) => { const l = (r) => r.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); const [x, y] = [l(window.__rgb(a)), l(window.__rgb(b))].sort((p, q) => q - p); return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100; };
window.__surface = (el) => { for (let n = el; n; n = n.parentElement) { const b = getComputedStyle(n).backgroundColor; if (b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent') return b; } return 'rgb(255, 255, 255)'; };
window.__role = (el, token) => { const d = document.createElement('i'); d.style.color = 'var(' + token + ')'; el.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };`;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(helper);
});

/** The playground page with the live editor, Calm Workspace loaded and the probe mounted. */
async function livePreview(
  page: Page,
  mode: 'light' | 'dark',
  accent: Accent,
  mobile = false,
  preset = 'calm-workspace',
) {
  await page.goto(`/design-review?frame=1&kind=states&profile=legacy&mode=${mode}&mobile=false`);
  await expect(page.locator('.core-samples')).toBeVisible();
  await page.evaluate(
    async ({ stateUrl, controllerUrl, probeUrl, accent, mobile, preset }) => {
      const state = await import(/* @vite-ignore */ stateUrl);
      const { useThemeEditorController } = await import(/* @vite-ignore */ controllerUrl);
      state.applyPreset(state.PRESETS.find((p: { id: string }) => p.id === preset));
      if (accent) useThemeEditorController().setState({ controls: { accent } });
      const host = document.createElement('div');
      host.dataset.probeHost = '';
      if (mobile) host.className = 'coar-mobile';
      document.querySelector('main')!.prepend(host);
      // The probe is an app of its own: its overlays need a host in that app.
      (await import(/* @vite-ignore */ probeUrl)).mountProbe(host, { host: true });
    },
    {
      stateUrl,
      controllerUrl,
      probeUrl,
      accent: accent === 'copper' ? accents.copper : null,
      mobile,
      preset,
    },
  );
  await page.evaluate(() => document.fonts.ready);
  // Let the theme's colour transitions finish.
  await page.waitForTimeout(400);
}

/** Roles and real components of the probe, as the browser paints them. */
async function roles(page: Page, scope = '[data-calm-probe]') {
  return page
    .locator(scope)
    .first()
    .evaluate((probe) => {
      const w = window as unknown as {
        __contrast(a: string, b: string): number;
        __surface(el: Element | null): string;
        __role(el: Element, token: string): string;
      };
      const css = (el: Element, p: string) => getComputedStyle(el).getPropertyValue(p);
      const item = (where: string, key: number) =>
        probe.querySelector(`[data-probe-list=${where}] [data-key="${key}"]`)!;
      const page = w.__surface(probe.querySelector('[data-probe-free]'));
      const card = w.__surface(probe.querySelector('[data-probe-card] [data-probe-list]'));
      const role = (token: string) => w.__role(probe, token);
      const border = role('--coar-border-input');
      const focus = role('--coar-focus-color');
      const hover = role('--coar-background-neutral-tertiary');
      const selection = Object.fromEntries(
        ['free', 'card'].map((where) => {
          const normal = w.__surface(item(where, 1));
          const selected = css(item(where, 2), 'background-color');
          return [
            where,
            {
              surface: normal,
              selected,
              // Luminance ratio: what is left of the difference in greyscale.
              selectedVsRow: w.__contrast(selected, normal),
              selectedVsHover: w.__contrast(selected, hover),
              selectedText: w.__contrast(css(item(where, 2), 'color'), selected),
              textDiffers: css(item(where, 2), 'color') !== css(item(where, 1), 'color'),
              // The app's second feature, not a colour: a mark and a word from the item slot.
              markOnSelectedOnly:
                !!item(where, 2).querySelector('[data-probe-mark]') &&
                !item(where, 1).querySelector('[data-probe-mark]') &&
                !item(where, 3).querySelector('[data-probe-mark]'),
            },
          ];
        }),
      );
      const text = (kind: string) => {
        const el = probe.querySelector(`[data-probe-text=${kind}]`)!;
        return w.__contrast(css(el, 'color'), w.__surface(el));
      };
      const frame = probe.querySelector('[data-probe-field] .coar-text-input-frame')!;
      return {
        surfaces: { page, card, hover },
        text: { primary: text('primary'), secondary: text('secondary') },
        fieldBorder: {
          painted: css(frame, 'border-top-color'),
          vsPage: w.__contrast(border, page),
          vsCard: w.__contrast(border, card),
        },
        focus: {
          colour: focus,
          vsPage: w.__contrast(focus, page),
          vsCard: w.__contrast(focus, card),
          vsHover: w.__contrast(focus, hover),
          vsSelected: w.__contrast(focus, selection.free.selected),
        },
        hoverVsPage: w.__contrast(hover, page),
        selection,
        status: Array.from(probe.querySelectorAll('[data-status]')).map((el) => ({
          status: el.getAttribute('data-status'),
          contrast: w.__contrast(css(el, 'color'), w.__surface(el)),
        })),
        tags: Array.from(probe.querySelectorAll('.coar-tag')).map((el) => ({
          text: el.textContent,
          contrast: w.__contrast(css(el, 'color'), w.__surface(el)),
        })),
      };
    });
}

for (const mode of ['light', 'dark'] as const)
  for (const accent of ['calm', 'copper'] as const)
    test(`roles of Calm Workspace · ${mode} · ${accent} accent`, async ({ page }) => {
      await livePreview(page, mode, accent);
      const measured = await roles(page);
      // Hover a normal row: it changes, the selected row does not.
      const row = page.locator('[data-probe-list=free] [data-key="1"]');
      const before = await row.evaluate((el) => getComputedStyle(el).backgroundColor);
      await row.hover();
      await expect
        .poll(() => row.evaluate((el) => getComputedStyle(el).backgroundColor))
        .not.toBe(before);
      await page.mouse.move(0, 0);
      // Hover the selected row itself: it keeps its selection surface and accent text.
      const selectedRow = page.locator('[data-probe-list=free] [data-key="2"]');
      const resting = await selectedRow.evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.backgroundColor, s.color];
      });
      await selectedRow.hover();
      await page.waitForTimeout(250);
      const hovered = await selectedRow.evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.backgroundColor, s.color];
      });
      expect(hovered).toEqual(resting);
      expect(hovered[0]).toBe(measured.selection.free.selected);
      await page.mouse.move(0, 0);
      // Keyboard focus on a real button paints the role's colour.
      const button = page.locator('[data-probe-button]');
      await page.keyboard.press('Shift');
      await button.focus();
      await expect(button).toHaveCSS('outline-color', measured.focus.colour);
      const ring = await button.evaluate((el) => {
        const w = window as unknown as {
          __contrast(a: string, b: string): number;
          __surface(el: Element | null): string;
        };
        const s = getComputedStyle(el);
        return {
          width: s.outlineWidth,
          offset: s.outlineOffset,
          vsSurround: w.__contrast(s.outlineColor, w.__surface(el.parentElement)),
        };
      });
      record(`roles-${mode}-${accent}`, {
        ...measured,
        buttonRing: ring,
        selectedRowHovered: hovered,
      });

      expect(measured.text.primary).toBeGreaterThanOrEqual(7);
      expect(measured.text.secondary).toBeGreaterThanOrEqual(4.5);
      expect(measured.fieldBorder.vsPage).toBeGreaterThanOrEqual(3);
      expect(measured.fieldBorder.vsCard).toBeGreaterThanOrEqual(3);
      for (const key of ['vsPage', 'vsCard', 'vsHover', 'vsSelected'] as const)
        expect(measured.focus[key], key).toBeGreaterThanOrEqual(3);
      expect(ring.vsSurround).toBeGreaterThanOrEqual(3);
      for (const where of ['free', 'card'] as const) {
        // The preset cannot set the selection surface apart in greyscale (1.01–1.09 : 1,
        // measured in Phase 2): the selected row needs the app's mark as well.
        expect(measured.selection[where].markOnSelectedOnly).toBe(true);
        expect(measured.selection[where].textDiffers).toBe(true);
        expect(measured.selection[where].selectedText).toBeGreaterThanOrEqual(4.5);
      }
      for (const status of measured.status)
        expect(status.contrast, status.status!).toBeGreaterThanOrEqual(4.5);
      for (const tag of measured.tags) expect(tag.contrast, tag.text!).toBeGreaterThanOrEqual(4.5);
    });

test('.coar-mobile, the select overlay and a dialog keep the Calm Workspace values', async ({
  page,
}) => {
  for (const mode of ['light', 'dark'] as const) {
    await livePreview(page, mode, 'calm', true);
    const values = (el: Element) => {
      const w = window as unknown as { __role(el: Element, token: string): string };
      return Object.fromEntries(
        [
          '--coar-background-neutral-primary',
          '--coar-border-input',
          '--coar-focus-color',
          '--coar-theme-accent',
        ].map((token) => [
          token,
          token === '--coar-theme-accent'
            ? getComputedStyle(el).getPropertyValue(token).trim()
            : w.__role(el, token),
        ]),
      );
    };
    const outside = await page.locator('main.compact-review--frame').evaluate(values);
    const mobile = await page
      .locator('[data-probe-host].coar-mobile [data-calm-probe]')
      .evaluate(values);
    expect(mobile).toEqual(outside);
    await page.locator('[data-probe-select]').first().click();
    const overlay = page.locator('.coar-overlay-host').filter({ has: page.getByRole('option') });
    await expect(overlay.getByRole('option').first()).toBeVisible();
    const inOverlay = await overlay.evaluate(values);
    await page.keyboard.press('Escape');
    await page.locator('[data-probe-dialog]').click();
    const dialog = page.getByRole('dialog', { name: 'Speichern?' });
    await expect(dialog).toBeVisible();
    const inDialog = await dialog.evaluate(values);
    await page.keyboard.press('Escape');
    record(`scopes-${mode}`, { outside, mobile, overlay: inOverlay, dialog: inDialog });
    expect(inOverlay).toEqual(outside);
    expect(inDialog).toEqual(outside);
  }
});

test('the Calm Workspace tile: keyboard, small height, reset', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  await page.goto('/design-review?frame=1&kind=states&profile=legacy&mode=light&mobile=false');
  await expect(page.locator('.core-samples')).toBeVisible();
  await page.evaluate(async (controllerUrl) => {
    const { useThemeEditorController } = await import(/* @vite-ignore */ controllerUrl);
    useThemeEditorController().open();
  }, controllerUrl);
  const tiles = page.locator('.te-preset-card');
  await expect(tiles).toHaveCount(8);
  expect(
    await tiles.evaluateAll((els) =>
      els.map((el) => el.querySelector('.te-preset-name')!.textContent),
    ),
  ).toEqual([
    'Enterprise',
    'Product / SaaS',
    'Workbench',
    'Mobile (iOS)',
    'Mobile (App)',
    'Editorial / Blog',
    'Swiss / Minimal',
    'Calm Workspace',
  ]);
  const calm = tiles.filter({ hasText: 'Calm Workspace' });
  // Reached from the Presets tab with Tab only.
  await page.locator('#te-tab-presets').focus();
  for (let i = 0; i < 12; i++) {
    if (await calm.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(calm).toBeFocused();
  await expect(calm).toBeInViewport();
  const scrolled = await calm.evaluate((el) => {
    for (let n = el.parentElement; n; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 1 && getComputedStyle(n).overflowY !== 'visible')
        return n.scrollTop;
    }
    return null;
  });
  await page.keyboard.press('Enter');
  const state = () =>
    page.evaluate(async (controllerUrl) => {
      const { useThemeEditorController } = await import(/* @vite-ignore */ controllerUrl);
      return useThemeEditorController().getState();
    }, controllerUrl);
  await expect.poll(async () => (await state()).preset).toBe('calm-workspace');
  await expect(page.locator('.core-samples .coar-button').first()).toHaveCSS(
    'border-radius',
    '6px',
  );
  await page.evaluate(async (controllerUrl) => {
    const { useThemeEditorController } = await import(/* @vite-ignore */ controllerUrl);
    useThemeEditorController().reset();
  }, controllerUrl);
  await expect.poll(async () => (await state()).preset).toBeNull();
  await expect(page.locator('.core-samples .coar-button').first()).toHaveCSS(
    'border-radius',
    '2px',
  );
  record('tile', { scrolledToReach: scrolled });
});

// ── A consumer built against the package, with the exported CSS and no editor ──
// Precondition: `pnpm --filter @cocoar/vue-ui build` of the current sources. The test
// checks that the built files are there and contain this preset; it builds nothing
// of the package itself.
const require = createRequire(import.meta.url);
const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
};
const dist = resolve(repo, 'packages/ui/dist');
const bundle = resolve(repo, 'packages/ui/styles/bundle.css');

function requireBuiltPackage() {
  const missing = [
    join(dist, 'index.js'),
    join(dist, 'index.css'),
    join(dist, 'theme-editor.js'),
    bundle,
  ].filter((file) => !existsSync(file));
  if (missing.length)
    throw new Error(
      `run \`pnpm --filter @cocoar/vue-ui build\` first; missing: ${missing.join(', ')}`,
    );
  if (!/["']calm-workspace["']/.test(readFileSync(join(dist, 'theme-editor.js'), 'utf8')))
    throw new Error(
      'packages/ui/dist was built before the Calm Workspace preset: build the package again',
    );
}

/** The CSS target of the documented Vite configuration: it keeps `light-dark()`. */
const CONSUMER_CSS_TARGET = ['chrome123', 'edge123', 'firefox120', 'safari17.5'];

/**
 * A Vite app built against packages/ui/dist with exported theme files, as an app would
 * do it, in a temporary directory that `cleanup` removes. Without `cssTarget` Vite
 * uses its default target, which rewrites `light-dark()` (task 9vh4).
 */
async function buildConsumer(
  roots: string[],
  themes: Record<string, string>,
  cssTarget?: string[],
) {
  // The real path: Vite refuses an HTML entry it reaches through a symlinked tmp directory.
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'calm-consumer-')));
  roots.push(root);
  for (const [name, css] of Object.entries(themes))
    writeFileSync(join(root, `coar-theme--${name}.css`), css);
  writeFileSync(
    join(root, 'index.html'),
    // Like an app, every area paints the page surface of its theme behind the components.
    `<!doctype html><html lang="de"><head><meta charset="utf-8">
<style>section { background: var(--coar-background-neutral-primary); color: var(--coar-text-neutral-primary); }</style></head><body>
<main><section class="coar-theme--calm" id="calm"></section><section class="coar-theme--calm"><div class="coar-mobile" id="mobile"></div></section>
<section class="coar-theme--copper" id="copper"></section><section class="coar-theme--workbench" id="workbench"></section><section id="plain"></section></main>
<script type="module" src="./main.ts"></script></body></html>`,
  );
  writeFileSync(
    join(root, 'main.ts'),
    `import '@cocoar/vue-ui/styles';
${Object.keys(themes)
  .map((name) => `import './coar-theme--${name}.css';`)
  .join('\n')}
import { mountProbe } from ${JSON.stringify(resolve(import.meta.dirname, 'fixtures/calm-workspace-probe.ts'))};
// Several apps on one page: the overlay host shows the service of the last installed
// overlay plugin, so the app with the host is mounted last.
for (const id of ['plain', 'workbench', 'copper', 'mobile']) mountProbe(document.getElementById(id)!);
mountProbe(document.getElementById('calm')!, { host: true });
`,
  );
  const { build } = await import('vite');
  const vue = require.resolve('vue/dist/vue.runtime.esm-bundler.js', {
    paths: [resolve(repo, 'apps/playground')],
  });
  await build({
    root,
    logLevel: 'warn',
    configFile: false,
    resolve: {
      alias: [
        { find: /^@cocoar\/vue-ui$/, replacement: join(dist, 'index.js') },
        // The package's public style entry: tokens plus the built component CSS.
        { find: /^@cocoar\/vue-ui\/styles$/, replacement: bundle },
        { find: /^vue$/, replacement: vue },
      ],
    },
    build: { outDir: join(root, 'dist'), emptyOutDir: true, ...(cssTarget ? { cssTarget } : {}) },
  });
  const out = join(root, 'dist');
  const cssFile = readdirSync(join(out, 'assets')).find((file) => file.endsWith('.css'))!;
  const css = readFileSync(join(out, 'assets', cssFile), 'utf8');
  return {
    out,
    lowered: (css.match(/--lightningcss-light/g) ?? []).length,
    lightDark: (css.match(/light-dark\(/g) ?? []).length,
  };
}

function cleanup(roots: string[]) {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
}

async function serve(page: Page, dir: string) {
  await page.unrouteAll();
  await page.route('http://calm-consumer.test/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    const file = join(dir, path === '/' ? 'index.html' : path);
    if (!existsSync(file)) return route.fulfill({ status: 404 });
    return route.fulfill({
      body: readFileSync(file),
      contentType: types[extname(file)] ?? 'application/octet-stream',
    });
  });
}

async function openConsumer(page: Page, mode: 'light' | 'dark') {
  await page.goto('http://calm-consumer.test/');
  await page.evaluate((mode) => {
    document.documentElement.classList.add(`${mode}-mode`);
    document.documentElement.style.colorScheme = mode;
  }, mode);
  await expect(page.locator('#calm [data-calm-probe]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

/**
 * Computed CSS values of each real component of a probe. `font-family` is the family
 * the CSS names, not proof that the font file was loaded.
 */
async function paint(page: Page, scope: string) {
  return page.locator(scope).evaluate((root) => {
    const pick = (selector: string) => root.querySelector(selector)!;
    const parts: Record<string, Element> = {
      button: pick('[data-probe-button]'),
      field: pick('[data-probe-field] .coar-text-input-frame'),
      fieldError: pick('[data-probe-field-error] .coar-text-input-frame'),
      select: pick('[data-probe-select]'),
      tag: pick('.coar-tag'),
      card: pick('[data-probe-card]'),
      row: pick('[data-probe-list=free] [data-key="1"]'),
      selectedRow: pick('[data-probe-list=free] [data-key="2"]'),
    };
    return Object.fromEntries(
      Object.entries(parts).map(([name, el]) => {
        const s = getComputedStyle(el);
        return [
          name,
          Object.fromEntries(
            [
              'font-family',
              'font-size',
              'font-weight',
              'color',
              'background-color',
              'border-top-color',
              'border-top-left-radius',
              'height',
              'padding-left',
              'box-shadow',
            ].map((p) => [p, s.getPropertyValue(p)]),
          ),
        ];
      }),
    );
  });
}

/** The focus ring of the probe's button after keyboard focus. */
async function ring(page: Page, scope: string) {
  await page.keyboard.press('Shift');
  const button = page.locator(`${scope} [data-probe-button]`);
  await button.focus();
  return button.evaluate((el) => {
    const w = window as unknown as {
      __contrast(a: string, b: string): number;
      __surface(el: Element | null): string;
    };
    const s = getComputedStyle(el);
    return {
      visible: el.matches(':focus-visible'),
      style: s.outlineStyle,
      width: s.outlineWidth,
      colour: s.outlineColor,
      vsSurround: w.__contrast(s.outlineColor, w.__surface(el.parentElement)),
    };
  });
}

const roleValues = (el: Element) => {
  const w = window as unknown as { __role(el: Element, token: string): string };
  return ['--coar-background-neutral-primary', '--coar-border-input', '--coar-focus-color'].map(
    (token) => w.__role(el, token),
  );
};

/** The confirm dialog opened from a probe, as the overlay renders it. */
async function dialog(page: Page, scope: string) {
  await page.locator(`${scope} [data-probe-dialog]`).click();
  const panel = page.getByRole('dialog', { name: 'Speichern?' });
  await expect(panel).toBeVisible();
  const result = await panel.evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor,
    values: (() => {
      const w = window as unknown as { __role(el: Element, token: string): string };
      return ['--coar-background-neutral-primary', '--coar-border-input', '--coar-focus-color'].map(
        (token) => w.__role(el, token),
      );
    })(),
  }));
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  return result;
}

const exportTheme = (page: Page, name: string) =>
  page.evaluate(
    async ({ controllerUrl, name }) => {
      const { useThemeEditorController } = await import(/* @vite-ignore */ controllerUrl);
      return useThemeEditorController().toCss(name);
    },
    { controllerUrl, name },
  );

test('a consumer built with the documented CSS target paints what the editor showed', async ({
  page,
}) => {
  test.setTimeout(240_000);
  requireBuiltPackage();
  const roots: string[] = [];
  try {
    type Live = {
      calm: Awaited<ReturnType<typeof paint>>;
      mobile: Awaited<ReturnType<typeof paint>>;
      copper: Awaited<ReturnType<typeof paint>>;
      ring: Awaited<ReturnType<typeof ring>>;
      copperRing: Awaited<ReturnType<typeof ring>>;
      dialog: Awaited<ReturnType<typeof dialog>>;
    };
    const live: Partial<Record<'light' | 'dark', Live>> = {};
    const themes: Record<string, string> = {};
    for (const mode of ['light', 'dark'] as const) {
      await livePreview(page, mode, 'calm');
      const calm = await paint(page, '[data-calm-probe]');
      const calmRing = await ring(page, '[data-calm-probe]');
      const calmDialog = await dialog(page, '[data-calm-probe]');
      themes.calm = await exportTheme(page, 'calm');
      await livePreview(page, mode, 'calm', true);
      const mobile = await paint(page, '[data-probe-host].coar-mobile [data-calm-probe]');
      await livePreview(page, mode, 'copper');
      const copper = await paint(page, '[data-calm-probe]');
      const copperRing = await ring(page, '[data-calm-probe]');
      themes.copper = await exportTheme(page, 'copper');
      live[mode] = { calm, mobile, copper, ring: calmRing, copperRing, dialog: calmDialog };
    }
    const built = await buildConsumer(roots, themes, CONSUMER_CSS_TARGET);
    const reference = await buildConsumer(roots, {}, CONSUMER_CSS_TARGET);
    expect(built.lowered).toBe(0);
    expect(built.lightDark).toBeGreaterThan(0);
    const report: Record<string, unknown> = {
      lowered: built.lowered,
      lightDark: built.lightDark,
      live,
    };
    for (const mode of ['light', 'dark'] as const) {
      const expected = live[mode]!;
      await serve(page, reference.out);
      await openConsumer(page, mode);
      const unchanged = await paint(page, '#plain [data-calm-probe]');
      await serve(page, built.out);
      await openConsumer(page, mode);
      const calm = await paint(page, '#calm [data-calm-probe]');
      const mobile = await paint(page, '#mobile [data-calm-probe]');
      const copper = await paint(page, '#copper [data-calm-probe]');
      const neighbour = await paint(page, '#plain [data-calm-probe]');
      // The select of the Calm area opens its options in the overlay of the app.
      await page.locator('#calm [data-probe-select]').click();
      const overlay = page.locator('.coar-overlay-host').filter({ has: page.getByRole('option') });
      await expect(overlay.getByRole('option').first()).toBeVisible();
      const overlayValues = await overlay.evaluate(roleValues);
      await page.keyboard.press('Escape');
      const calmValues = await page.locator('#calm [data-calm-probe]').evaluate(roleValues);
      const builtDialog = await dialog(page, '#calm');
      const calmRing = await ring(page, '#calm');
      const copperRing = await ring(page, '#copper');
      report[mode] = {
        calm,
        mobile,
        copper,
        neighbour,
        unchanged,
        overlayValues,
        calmValues,
        dialog: builtDialog,
        ring: calmRing,
        copperRing,
      };
      record('consumer', report);

      expect(calm, `Calm Workspace · ${mode}`).toEqual(expected.calm);
      expect(copper, `Calm Workspace with copper · ${mode}`).toEqual(expected.copper);
      // `.coar-mobile` inside the theme: touch heights and the theme's colours.
      expect(mobile, `.coar-mobile · ${mode}`).toEqual(expected.mobile);
      expect(mobile.button.height).not.toBe(calm.button.height);
      // The area without a theme class is what an app without the theme file shows.
      expect(neighbour, `neighbour · ${mode}`).toEqual(unchanged);
      expect(overlayValues).toEqual(calmValues);
      expect(builtDialog).toEqual(expected.dialog);
      expect(builtDialog.values).toEqual(calmValues);
      for (const [name, focus, before] of [
        ['calm', calmRing, expected.ring],
        ['copper', copperRing, expected.copperRing],
      ] as const) {
        expect(focus, `${name} focus ring · ${mode}`).toEqual(before);
        expect(focus.visible).toBe(true);
        expect(focus.style).toBe('solid');
        expect(focus.vsSurround).toBeGreaterThanOrEqual(3);
      }
    }
  } finally {
    cleanup(roots);
  }
});

test('diagnosis 9vh4: Vite’s default CSS target rewrites light-dark() of an exported theme', async ({
  page,
}) => {
  test.info().annotations.push({ type: 'issue', description: 'task 9vh4, not fixed in Phase 2' });
  test.setTimeout(180_000);
  requireBuiltPackage();
  const roots: string[] = [];
  try {
    const themes: Record<string, string> = {};
    const live: Record<string, Awaited<ReturnType<typeof paint>>> = {};
    for (const [name, preset] of [
      ['calm', 'calm-workspace'],
      ['workbench', 'workbench'],
    ] as const) {
      await livePreview(page, 'light', 'calm', false, preset);
      live[name] = await paint(page, '[data-calm-probe]');
      themes[name] = await exportTheme(page, name);
    }
    const built = await buildConsumer(roots, themes);
    await serve(page, built.out);
    await openConsumer(page, 'light');
    const painted = {
      calm: await paint(page, '#calm [data-calm-probe]'),
      workbench: await paint(page, '#workbench [data-calm-probe]'),
    };
    // Recorded, not asserted: what the default build paints is the subject of 9vh4.
    record('diagnosis-9vh4', {
      lowered: built.lowered,
      lightDark: built.lightDark,
      calmMatchesEditor: JSON.stringify(painted.calm) === JSON.stringify(live.calm),
      workbenchMatchesEditor: JSON.stringify(painted.workbench) === JSON.stringify(live.workbench),
      live,
      painted,
    });
    // The mechanism only: every light-dark() was rewritten into helper variables.
    expect(built.lowered).toBeGreaterThan(0);
    expect(built.lightDark).toBe(0);
  } finally {
    cleanup(roots);
  }
});
