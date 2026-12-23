import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { viteFsUrl } from './helpers';

// Phase 3.4 of .alta/plans/2026-12-14-calm-workspace.md: a bounded feasibility probe of
// CoarDataGrid with neutral row tint and a 4 px optical gap inside the measured row
// height, against the grid as it is. Uses fixtures/data-grid-separated-probe.ts: two real
// CoarDataGrid, one above the other (reference first, then the probe), the same invented
// data in both, the opt-in only on the probe grid. No package code changes.
//
// Opt-in only: several cases assert negative findings as they are (hit area of the gap,
// autoHeight, cell range selection) and the run takes minutes, so the cases are registered
// only with CALM_GRID_PROBE=1; a normal `playwright test` (CI) lists none of them. From
// apps/playground:
//   CALM_GRID_PROBE=1 SURFACE_EVIDENCE=<dir outside the repository> \
//     pnpm exec playwright test e2e/data-grid-separated.spec.ts --project=chromium
// SURFACE_EVIDENCE keeps measurements (JSON) and screenshots (img/).

const evidence = process.env.SURFACE_EVIDENCE;
const repo = resolve(import.meta.dirname, '../../..');
const fs = (path: string) => viteFsUrl(resolve(repo, path));
const stateUrl = fs('packages/ui/src/components/theme-editor/theme-editor-state.ts');
const probeUrl = fs('apps/playground/e2e/fixtures/data-grid-separated-probe.ts');

type Variant = 'reference' | 'separated';
const VARIANTS: Variant[] = ['reference', 'separated'];

function record(name: string, data: unknown) {
  const body = JSON.stringify(data, null, 2);
  void test.info().attach(name + '.json', { body, contentType: 'application/json' });
  if (evidence) {
    mkdirSync(evidence, { recursive: true });
    writeFileSync(join(evidence, name + '.json'), body);
  }
}

async function shot(page: Page, name: string, selector = '[data-grid-probe-root]') {
  const buf = await page.locator(selector).first().screenshot({ animations: 'disabled' });
  if (evidence) {
    mkdirSync(join(evidence, 'img'), { recursive: true });
    writeFileSync(join(evidence, 'img', name + '.png'), buf);
  }
  return buf;
}

if (process.env.CALM_GRID_PROBE === '1') {
  const errors: string[] = [];
  test.beforeEach(async ({ page }) => {
    errors.length = 0;
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`);
    });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  });

  async function mount(page: Page, mode: 'light' | 'dark', preset: string | null) {
    await page.goto(`/design-review?frame=1&kind=states&profile=legacy&mode=${mode}&mobile=false`);
    await expect(page.locator('.core-samples')).toBeVisible();
    await page.evaluate(
      async ({ stateUrl, probeUrl, preset }) => {
        if (preset) {
          const state = await import(/* @vite-ignore */ stateUrl);
          state.applyPreset(state.PRESETS.find((p: { id: string }) => p.id === preset));
        }
        // Keep the probe alone on the page: hide what the frame page renders.
        for (const el of Array.from(document.querySelector('main')!.children)) (el as HTMLElement).style.display = 'none';
        const host = document.createElement('div');
        document.querySelector('main')!.prepend(host);
        (await import(/* @vite-ignore */ probeUrl)).mountProbe(host);
      },
      { stateUrl, probeUrl, preset },
    );
    await page.evaluate(() => document.fonts.ready);
    for (const v of VARIANTS) await expect(grid(page, v).locator('.ag-center-cols-container .ag-row').first()).toBeVisible();
  }

  const grid = (page: Page, v: Variant) => page.locator(`[data-grid-probe="${v}"]`);

  async function set(page: Page, next: Record<string, unknown>) {
    await page.evaluate((n) => window.__gridProbe!.set(n), next);
    for (const v of (next.variants as Variant[] | undefined) ?? VARIANTS) await expect(grid(page, v).locator('.ag-center-cols-container .ag-row').first()).toBeVisible();
    await page.waitForTimeout(150);
  }

  /** Geometry of the rendered rows of one grid: per container, row box, border, cell box. */
  async function geometry(page: Page, v: Variant) {
    return grid(page, v).evaluate((root) => {
      const n = (x: number) => Math.round(x * 100) / 100;
      const box = (el: Element) => {
        const b = el.getBoundingClientRect();
        return { x: n(b.x), y: n(b.y), w: n(b.width), h: n(b.height) };
      };
      const css = (el: Element) => getComputedStyle(el);
      const containers = {
        left: '.ag-pinned-left-cols-container',
        center: '.ag-center-cols-container',
        right: '.ag-pinned-right-cols-container',
        top: '.ag-floating-top .ag-center-cols-container, .ag-floating-top-container',
        bottom: '.ag-floating-bottom .ag-center-cols-container, .ag-floating-bottom-container',
      };
      const out: Record<string, unknown> = {};
      const body = root.querySelector('.ag-body')!;
      out.vars = {
        rowHeight: css(root.querySelector('.ag-root-wrapper')!).getPropertyValue('--ag-row-height'),
        rowBorder: css(root.querySelector('.ag-root-wrapper')!).getPropertyValue('--ag-row-border'),
        bodyBg: css(body).backgroundColor,
      };
      for (const [name, sel] of Object.entries(containers)) {
        const c = root.querySelector(sel);
        if (!c) continue;
        const rows = Array.from(c.querySelectorAll(':scope > .ag-row')).slice(0, 8);
        out[name] = rows.map((r) => {
          const s = css(r);
          const cells = Array.from(r.querySelectorAll(':scope > .ag-cell'));
          return {
            index: r.getAttribute('row-index'),
            id: r.getAttribute('row-id'),
            box: box(r),
            bg: s.backgroundColor,
            borderBottom: `${s.borderBottomWidth} ${s.borderBottomStyle} ${s.borderBottomColor}`,
            boxSizing: s.boxSizing,
            cell: cells[0] ? box(cells[0]) : null,
            cellLineHeight: cells[0] ? css(cells[0]).lineHeight : null,
            cells: cells.length,
          };
        });
      }
      return out;
    });
  }


  // ---------------------------------------------------------------------------------------
  // Pixels: the viewport screenshot is decoded in the page and sampled in client pixels.

  const pixelHelper = `
  window.__rgb = (c) => { const k = document.createElement('canvas'); k.width = k.height = 1; const g = k.getContext('2d'); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3)); };
  window.__contrast = (a, b) => { const l = (r) => r.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); const [x, y] = [l(Array.isArray(a) ? a : window.__rgb(a)), l(Array.isArray(b) ? b : window.__rgb(b))].sort((p, q) => q - p); return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100; };
  window.__at = (x, y) => { const i = (Math.floor(y) * window.__img.w + Math.floor(x)) * 4; const d = window.__img.data; return [d[i], d[i + 1], d[i + 2]]; };
  window.__near = (a, b, t = 3) => a.every((v, i) => Math.abs(v - b[i]) <= t);
  // Bands of each fully visible row: the bottom border band (gap or line) and a line one
  // pixel below the row top (inside the tint, above any text). Counts pixels that are not
  // the page colour (gap) or not the row colour (tint), with their x positions grouped.
  // The pinned rows (top/bottom) are listed in the selectors, but in the recorded runs
  // none of them passed the visibility check below: only body rows of the three column
  // areas (left, centre, right) were scanned.
  window.__scan = (root) => {
    const page = window.__rgb(getComputedStyle(root.querySelector('.ag-body')).backgroundColor);
    const out = [];
    const groups = (xs) => { const g = []; for (const x of xs) { const last = g[g.length - 1]; if (last && x - last[1] <= 1) last[1] = x; else g.push([x, x]); } return g; };
    for (const sel of ['.ag-pinned-left-cols-container', '.ag-center-cols-container', '.ag-pinned-right-cols-container', '.ag-floating-top-container, .ag-floating-top .ag-center-cols-container', '.ag-floating-bottom-container, .ag-floating-bottom .ag-center-cols-container']) {
      for (const c of root.querySelectorAll(sel)) {
        const clip = (c.closest('.ag-center-cols-viewport, .ag-body-viewport, .ag-floating-top, .ag-floating-bottom') ?? c).getBoundingClientRect();
        const body = (c.closest('.ag-body') ?? c.closest('.ag-floating-top, .ag-floating-bottom')).getBoundingClientRect();
        const vp = c.closest('.ag-center-cols-viewport');
        const vr = vp ? vp.getBoundingClientRect() : c.getBoundingClientRect();
        for (const r of c.querySelectorAll(':scope > .ag-row')) {
          const b = r.getBoundingClientRect();
          if (b.top < body.top || b.bottom > body.bottom - 1 || b.top < clip.top || b.bottom > clip.bottom) continue;
          const s = getComputedStyle(r);
          const bw = parseFloat(s.borderBottomWidth);
          const x0 = Math.ceil(Math.max(b.left, vr.left)), x1 = Math.floor(Math.min(b.right, vr.right)) - 1;
          if (x1 <= x0) continue;
          const bg = window.__rgb(s.backgroundColor);
          const gapOff = [], tintOff = [], gapColors = new Set();
          for (let y = Math.ceil(b.bottom - bw); y <= Math.floor(b.bottom) - 1; y++) for (let x = x0; x <= x1; x++) {
            const p = window.__at(x, y); gapColors.add(p.join(','));
            if (!window.__near(p, page)) gapOff.push(x);
          }
          const ty = Math.ceil(b.top) + 1;
          for (let x = x0; x <= x1; x++) if (!window.__near(window.__at(x, ty), bg)) tintOff.push(x);
          out.push({ container: sel.split(',')[0].replace('.ag-', ''), index: r.getAttribute('row-index'), top: Math.round(b.top * 100) / 100, h: Math.round(b.height * 100) / 100, border: bw, x0, x1,
            gapOff: groups([...new Set(gapOff)]), gapColors: [...gapColors].slice(0, 4), tintOff: groups(tintOff) });
        }
      }
    }
    return { page, rows: out };
  };`;

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(pixelHelper);
  });

  async function capture(page: Page) {
    await page.mouse.move(0, 0);
    await page.waitForTimeout(250); // ag-theme-cocoar.css fades row backgrounds (0.15s)
    const buf = await page.screenshot({ animations: 'disabled' });
    await page.evaluate(async (b64) => {
      const blob = await (await fetch('data:image/png;base64,' + b64)).blob();
      const img = await createImageBitmap(blob);
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      (window as unknown as { __img: unknown }).__img = { w: img.width, data: g.getImageData(0, 0, img.width, img.height).data };
    }, buf.toString('base64'));
  }

  type Scan = { page: number[]; rows: { container: string; index: string; top: number; h: number; border: number; x0: number; x1: number; gapOff: number[][]; gapColors: string[]; tintOff: number[][] }[] };
  const scan = (page: Page, v: Variant) => grid(page, v).evaluate((root) => (window as unknown as { __scan(r: Element): Scan }).__scan(root));

  /** Summary of a scan for the separated grid: every gap band is the page colour, end to end. */
  function gapSummary(s: Scan) {
    const bad = s.rows.filter((r) => r.gapOff.length);
    const tintBreaks = [...new Set(s.rows.flatMap((r) => r.tintOff.map(([a, b]) => `${r.container}:${a}-${b}`)))];
    return { rows: s.rows.length, rowsWithForeignPixelsInGap: bad.map((r) => ({ c: r.container, i: r.index, off: r.gapOff })), tintBreaks };
  }

  const PRESETS = [null, 'calm-workspace'] as const;
  const MODES = ['light', 'dark'] as const;

  /** Colours of rest, hover, selection and focus against the row and the gap. */
  async function colours(page: Page, v: Variant) {
    return grid(page, v).evaluate((root) => {
      const w = window as unknown as { __rgb(c: string): number[]; __contrast(a: unknown, b: unknown): number };
      const row = root.querySelector('.ag-center-cols-container > .ag-row')!;
      const page = getComputedStyle(root.querySelector('.ag-body')!).backgroundColor;
      // Resolve the variables in the grid's own scope (light-dark() and var() included).
      const resolve = (name: string) => {
        const el = document.createElement('i');
        el.style.color = `var(${name})`;
        root.querySelector('.ag-body')!.append(el);
        const c = getComputedStyle(el).color;
        el.remove();
        return c;
      };
      const rest = getComputedStyle(row).backgroundColor;
      const hover = resolve('--ag-row-hover-color');
      const selected = resolve('--ag-selected-row-background-color');
      const focus = resolve('--ag-range-selection-border-color');
      const r = (c: string) => `rgb(${w.__rgb(c).join(' ')})`;
      return {
        page: r(page), rest: r(rest), hover: r(hover), selected: r(selected), focusBorder: r(focus),
        restVsPage: w.__contrast(rest, page), hoverVsRest: w.__contrast(hover, rest), selectedVsRest: w.__contrast(selected, rest),
        focusVsRest: w.__contrast(focus, rest), focusVsSelected: w.__contrast(focus, selected),
      };
    });
  }

  for (const preset of PRESETS) {
    for (const mode of MODES) {
      const name = `${preset ?? 'existing'}-${mode}`;

      test(`geometry, gaps and seams: pinned columns and rows, scrolling, virtualisation · ${name}`, async ({ page }) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width: 1400, height: 1100 });
        await mount(page, mode, preset);
        const result: Record<string, unknown> = {};
        const geo = { reference: await geometry(page, 'reference'), separated: await geometry(page, 'separated') };
        result.geometry = geo;
        result.colours = { reference: await colours(page, 'reference'), separated: await colours(page, 'separated') };
        // Row pitch, cell box and gap in every container, the pinned rows included.
        type Row = { box: { y: number; h: number }; cell: { y: number; h: number }; borderBottom: string; bg: string };
        const ref = geo.reference.center as Row[];
        const H = ref[0].box.h; // the reference row height of this theme
        for (const c of ['left', 'center', 'right', 'top', 'bottom']) {
          const rows = geo.separated[c] as Row[];
          expect(rows.length, c).toBeGreaterThan(0);
          for (const [i, r] of rows.entries()) {
            expect(r.box.h, `${c} row height`).toBe(H + 4);
            expect(r.cell.y, `${c} cell top`).toBe(r.box.y);
            expect(r.cell.h, `${c} cell height`).toBe(H);
            expect(r.borderBottom.startsWith('4px solid'), `${c} gap`).toBe(true);
            if (i) expect(Math.round((r.box.y - rows[i - 1].box.y) * 100) / 100, `${c} pitch`).toBe(H + 4);
          }
          // Rows of the three column containers line up.
          if (c !== 'top' && c !== 'bottom') {
            expect((geo.separated[c] as Row[]).map((r) => r.box.y)).toEqual((geo.separated.center as Row[]).map((r) => r.box.y));
          }
        }
        for (const c of ['left', 'center', 'right']) {
          for (const r of geo.reference[c] as Row[]) expect(r.cell.h, `reference ${c} cell`).toBe(H - 1);
        }

        await capture(page);
        const wide = { reference: await scan(page, 'reference'), separated: await scan(page, 'separated') };
        result.scanWide = { reference: gapSummary(wide.reference), separated: gapSummary(wide.separated), raw: wide };
        await shot(page, `${name}-01-rest`);

        // Vertical scrolling with the wheel: virtualised rows keep pitch and gap.
        const body = grid(page, 'separated').locator('.ag-body-viewport');
        await body.hover();
        await page.mouse.wheel(0, 6000);
        await page.waitForTimeout(400);
        const virt = await grid(page, 'separated').evaluate((root) => {
          const rows = Array.from(root.querySelectorAll('.ag-center-cols-container > .ag-row'));
          const vp = root.querySelector('.ag-body-viewport')!;
          return {
            scrollTop: vp.scrollTop, rendered: rows.length,
            indexes: rows.map((r) => Number(r.getAttribute('row-index'))).sort((a, b) => a - b),
            tops: rows.map((r) => [Number(r.getAttribute('row-index')), (r as HTMLElement).style.transform || (r as HTMLElement).style.top]),
            heights: [...new Set(rows.map((r) => r.getBoundingClientRect().height))],
          };
        });
        expect(virt.scrollTop).toBeGreaterThan(3000);
        expect(virt.rendered).toBeLessThan(60);
        expect(virt.heights).toEqual([H + 4]);
        for (const [i, t] of virt.tops as [number, string][]) expect(t, 'row offset = index × pitch').toContain(`${i * (H + 4)}px`);
        await capture(page);
        result.scanScrolled = gapSummary(await scan(page, 'separated'));
        result.virtualisation = { ...virt, tops: undefined };

        // Horizontal scrolling at a narrow width: the pinned boundaries while the centre moves.
        await page.setViewportSize({ width: 760, height: 1100 });
        await set(page, { width: '720px' });
        for (const v of VARIANTS) {
          await grid(page, v).locator('.ag-body-viewport').hover();
          await page.mouse.wheel(260, 0);
        }
        await page.waitForTimeout(400);
        const h = await grid(page, 'separated').evaluate((root) => {
          const vp = root.querySelector('.ag-body .ag-center-cols-viewport')!;
          return { scrollLeft: vp.scrollLeft, scrollWidth: vp.scrollWidth, clientWidth: vp.clientWidth };
        });
        expect(h.scrollWidth).toBeGreaterThan(h.clientWidth);
        expect(h.scrollLeft).toBeGreaterThan(100);
        await capture(page);
        const narrow = { reference: await scan(page, 'reference'), separated: await scan(page, 'separated') };
        result.horizontal = { ...h, reference: gapSummary(narrow.reference), separated: gapSummary(narrow.separated), raw: narrow.separated };
        await shot(page, `${name}-02-scrolled-x`);

        record(`geometry-${name}`, result);
        // Gaps are the page colour from the first to the last pixel, in every container.
        expect((result.scanWide as { separated: ReturnType<typeof gapSummary> }).separated.rowsWithForeignPixelsInGap).toEqual([]);
        expect((result.scanScrolled as ReturnType<typeof gapSummary>).rowsWithForeignPixelsInGap).toEqual([]);
        expect((result.horizontal as { separated: ReturnType<typeof gapSummary> }).separated.rowsWithForeignPixelsInGap).toEqual([]);
        expect(errors).toEqual([]);
      });
    }
  }

  const rowSel = (i: number | string) => `.ag-body .ag-center-cols-container > .ag-row[row-index="${i}"]`;
  const cellOf = (page: Page, v: Variant, i: number, col: string) =>
    grid(page, v).locator(`.ag-body .ag-row[row-index="${i}"] .ag-cell[col-id="${col}"]`);
  const api = <T>(page: Page, v: Variant, fn: string) =>
    page.evaluate(([v, fn]) => new Function('api', 'return (' + fn + ')(api)')(window.__gridProbe!.api(v as Variant)), [v, fn]) as Promise<T>;

  async function rowBox(page: Page, v: Variant, i: number) {
    return grid(page, v).locator(rowSel(i)).evaluate((r) => {
      const b = r.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height, client: r.clientHeight, border: parseFloat(getComputedStyle(r).borderBottomWidth) };
    });
  }

  /** Element and row under a client point. */
  const hit = (page: Page, x: number, y: number) =>
    page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y)!;
      const row = el.closest('.ag-row');
      const cell = el.closest('.ag-cell');
      return { el: el.className.toString().split(' ').slice(0, 2).join(' '), row: row?.getAttribute('row-index') ?? null, cell: cell?.getAttribute('col-id') ?? null };
    }, [x, y]);

  for (const preset of PRESETS) {
    for (const mode of MODES) {
      const name = `${preset ?? 'existing'}-${mode}`;

      test(`hover, hit areas, selection, keyboard focus, sorting, filters, editing · ${name}`, async ({ page }) => {
        test.setTimeout(90_000);
        await page.setViewportSize({ width: 1400, height: 1100 });
        await mount(page, mode, preset);
        const out: Record<string, Record<string, unknown>> = { reference: {}, separated: {} };
        for (const v of VARIANTS) {
          const r = out[v];
          await page.evaluate(() => window.__gridProbe!.clearEvents());
          const r2 = await rowBox(page, v, 2);
          const cust = await cellOf(page, v, 2, 'customer').boundingBox();
          const x = cust!.x + cust!.width / 2;
          const H = r2.h - r2.border;
          r.row2 = r2;

          // Hit areas: inside the tint, in the gap (or on the line), just above the next row.
          r.hits = {
            tintMiddle: await hit(page, x, r2.y + H / 2),
            tintBottom: await hit(page, x, r2.y + H - 0.5),
            gapMiddle: await hit(page, x, r2.y + H + r2.border / 2),
            nextTop: await hit(page, x, r2.y + r2.h + 0.5),
          };
          // Hover in the tint, then in the gap: which row is lit?
          await page.mouse.move(x, r2.y + H / 2);
          await page.waitForTimeout(250);
          const lit = () => grid(page, v).evaluate((root) => [...new Set(Array.from(root.querySelectorAll('.ag-row-hover')).map((e) => e.getAttribute('row-index')))]);
          r.hoverTint = await lit();
          r.hoverBefore = await grid(page, v).locator(rowSel(2)).evaluate((row) => getComputedStyle(row, '::before').backgroundColor);
          await page.mouse.move(x, r2.y + H + r2.border / 2);
          await page.waitForTimeout(250);
          r.hoverGap = await lit();
          // A real click in the gap (or on the line): what does the grid make of it?
          await page.mouse.click(x, r2.y + H + r2.border / 2);
          await page.waitForTimeout(150);
          r.clickGap = {
            events: await page.evaluate(() => JSON.parse(JSON.stringify(window.__gridProbe!.events))),
            focused: await api(page, v, '(a) => { const f = a.getFocusedCell(); return f && { row: f.rowIndex, col: f.column.getColId() }; }'),
            selected: await api(page, v, '(a) => a.getSelectedNodes().map((n) => n.rowIndex)'),
          };
          await api(page, v, '(a) => { a.deselectAll(); a.clearFocusedCell(); }');
          await page.evaluate(() => window.__gridProbe!.clearEvents());

          // Hover in the tint: the gap stays the page colour (pixel scan with the pointer there).
          await page.mouse.move(x, r2.y + H / 2);
          await page.waitForTimeout(250);
          await page.screenshot().then(async (buf) => {
            await page.evaluate(async (b64) => {
              const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
              const c = new OffscreenCanvas(img.width, img.height);
              const g = c.getContext('2d')!;
              g.drawImage(img, 0, 0);
              (window as unknown as { __img: unknown }).__img = { w: img.width, data: g.getImageData(0, 0, img.width, img.height).data };
            }, buf.toString('base64'));
          });
          r.hoverScan = (await scan(page, v)).rows.filter((row) => row.index === '2').map((row) => ({ c: row.container, gapOff: row.gapOff, gapColors: row.gapColors }));

          // Row selection by checkbox (row 3), then shift + checkbox (row 5): row multi-selection.
          await cellOf(page, v, 3, 'ag-Grid-SelectionColumn').locator('input').click();
          await cellOf(page, v, 5, 'ag-Grid-SelectionColumn').locator('input').click({ modifiers: ['Shift'] });
          r.selectedRows = await api(page, v, '(a) => a.getSelectedNodes().map((n) => n.rowIndex)');

          // Keyboard: click a cell, then arrows; the focused cell lies inside its row's tint.
          await cellOf(page, v, 1, 'qty').click();
          for (const k of ['ArrowDown', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(k);
          const focused = await api<{ row: number; col: string }>(page, v, '(a) => { const f = a.getFocusedCell(); return { row: f.rowIndex, col: f.column.getColId() }; }');
          expect(focused).toEqual({ row: 3, col: 'amount' });
          const fc = await cellOf(page, v, 3, 'amount').evaluate((c) => {
            const b = c.getBoundingClientRect();
            const s = getComputedStyle(c);
            const row = c.closest('.ag-row')!;
            const rb = row.getBoundingClientRect();
            return {
              focusClass: c.classList.contains('ag-cell-focus'), active: document.activeElement === c,
              top: b.top - rb.top, bottom: rb.top + row.clientHeight - b.bottom, border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`,
              rowBg: getComputedStyle(row).backgroundColor, selected: row.classList.contains('ag-row-selected'),
            };
          });
          r.focusCell = { ...fc, vsRow: await page.evaluate(([a, b]) => (window as unknown as { __contrast(a: string, b: string): number }).__contrast(a, b), [fc.border.split(' ').slice(2).join(' '), fc.rowBg]) };
          await page.mouse.move(0, 0);
          await page.waitForTimeout(250);
          await shot(page, `${name}-03-hover-select-focus-${v}`, `[data-grid-probe="${v}"]`);

          // PageDown: AG Grid scrolls the virtualised rows; the focused cell stays whole in the viewport.
          await page.keyboard.press('PageDown');
          await page.waitForTimeout(400);
          r.pageDown = await grid(page, v).evaluate((root) => {
            const vp = root.querySelector('.ag-body-viewport')!.getBoundingClientRect();
            const c = root.querySelector('.ag-body .ag-cell-focus');
            const b = c?.getBoundingClientRect();
            return { scrollTop: root.querySelector('.ag-body-viewport')!.scrollTop, row: c?.closest('.ag-row')?.getAttribute('row-index'), inside: !!b && b.top >= vp.top - 0.5 && b.bottom <= vp.bottom + 0.5 };
          });
          await api(page, v, '(a) => a.ensureIndexVisible(0, "top")');

          // Sorting by a real click on the header text.
          await grid(page, v).locator('.ag-header-cell[col-id="amount"]').getByText('Betrag').click();
          await page.waitForTimeout(900); // rows animate to their sorted place (0.4s)
          r.sorted = await api<number[]>(page, v, '(a) => Array.from({ length: 8 }, (_, i) => a.getDisplayedRowAtIndex(i).data.amount)');
          const sorted = r.sorted as number[];
          expect([...sorted].sort((a, b) => a - b)).toEqual(sorted);
          const pitch = await grid(page, v).evaluate((root, s) => {
            const rows = Array.from(root.querySelectorAll(s)).map((e) => e.getBoundingClientRect()).sort((a, b) => a.top - b.top);
            return [...new Set(rows.slice(1).map((b, i) => Math.round((b.top - rows[i].top) * 100) / 100))];
          }, '.ag-body .ag-center-cols-container > .ag-row');
          r.sortedPitch = pitch;
          await grid(page, v).locator('.ag-header-cell[col-id="amount"]').getByText('Betrag').click();
          await grid(page, v).locator('.ag-header-cell[col-id="amount"]').getByText('Betrag').click();

          // Column filter typed into the floating filter, then the quick filter of the toolbar.
          const ff = grid(page, v).locator('.ag-header-row-filter .ag-floating-filter[col-id="customer"] input');
          await ff.fill('verlag');
          await expect.poll(() => api<number>(page, v, '(a) => a.getDisplayedRowCount()')).toBe(134);
          await page.waitForTimeout(200);
          r.filterLast = await grid(page, v).evaluate((root) => {
            const vp = root.querySelector('.ag-body-viewport')!;
            vp.scrollTop = vp.scrollHeight;
            return null;
          });
          await page.waitForTimeout(400);
          r.filterLast = await grid(page, v).evaluate((root) => {
            const last = root.querySelector('.ag-body .ag-center-cols-container > .ag-row-last');
            const page = getComputedStyle(root.querySelector('.ag-body')!).backgroundColor;
            return last && { index: last.getAttribute('row-index'), border: getComputedStyle(last).borderBottomColor, page, h: last.getBoundingClientRect().height };
          });
          await ff.fill('');
          await expect.poll(() => api<number>(page, v, '(a) => a.getDisplayedRowCount()')).toBe(400);
          const quick = grid(page, v).locator('.coar-grid-toolbar input');
          await quick.fill('Lindenhof');
          await expect.poll(() => api<number>(page, v, '(a) => a.getDisplayedRowCount()')).toBe(66);
          r.quickFilter = 66;
          await quick.fill('');
          await expect.poll(() => api<number>(page, v, '(a) => a.getDisplayedRowCount()')).toBe(400);
          await api(page, v, '(a) => a.ensureIndexVisible(0, "top")');
          await page.waitForTimeout(300);

          // Editing in the cell: number editor and text editor; neither is cut off.
          const editors: Record<string, unknown> = {};
          for (const [col, value] of [['qty', '77'], ['note', 'Neu geprüft']] as const) {
            const cell = cellOf(page, v, 0, col);
            await cell.dblclick();
            const input = cell.locator('input').first();
            await expect(input).toBeVisible();
            await expect(input).toBeFocused();
            editors[col] = await cell.evaluate((c) => {
              const row = c.closest('.ag-row')!;
              const rb = row.getBoundingClientRect();
              const cb = c.getBoundingClientRect();
              const input = c.querySelector('input')!;
              const ib = input.getBoundingClientRect();
              const frame = (input.closest('.coar-input-frame, .coar-text-input, .coar-number-input') ?? input).getBoundingClientRect();
              const n = (x: number) => Math.round(x * 100) / 100;
              return {
                rowTint: n(row.clientHeight), cell: n(cb.height), cellTop: n(cb.top - rb.top),
                frameTop: n(frame.top - cb.top), frameBottom: n(cb.bottom - frame.bottom), frameH: n(frame.height),
                inputTop: n(ib.top - cb.top), inputBottom: n(cb.bottom - ib.bottom),
                insideTint: frame.top >= rb.top - 0.5 && frame.bottom <= rb.top + row.clientHeight + 0.5,
                clipped: c.scrollHeight > c.clientHeight + 1,
              };
            });
            if (col === 'qty') await shot(page, `${name}-04-editing-${v}`, `[data-grid-probe="${v}"]`);
            await input.fill(value);
            await page.keyboard.press('Enter');
            await expect(cell).toContainText(value);
          }
          r.editors = editors;
          r.editEvents = await page.evaluate(() => window.__gridProbe!.events.filter((e) => e.type === 'valueChanged'));
        }
        record(`interaction-${name}`, out);

        // Assertions: what must hold for the separated grid.
        type Hit = { el: string; row: string | null; cell: string | null };
        const s = out.separated as unknown as {
          hits: Record<'tintMiddle' | 'gapMiddle', Hit>; hoverTint: string[]; hoverGap: string[];
          clickGap: { selected: number[]; focused?: unknown; events: unknown[] }; sortedPitch: number[]; row2: { h: number };
          hoverScan: { gapOff: unknown[] }[]; selectedRows: number[]; focusCell: { focusClass: boolean; top: number; bottom: number };
          pageDown: { inside: boolean }; filterLast: { border: string; page: string };
          editors: Record<string, { insideTint: boolean; clipped: boolean }>; editEvents: unknown[];
        };
        expect(s.hits.tintMiddle.cell).toBe('customer');
        expect(s.hoverTint).toEqual(['2']);
        // Finding, asserted as it is: the gap belongs to the row above. Hover lights it, a
        // click selects it (click selection is on by default), without cell click or focus.
        expect(s.hits.gapMiddle).toEqual({ el: expect.stringContaining('ag-row'), row: '2', cell: null });
        expect(s.hoverGap).toEqual(['2']);
        expect(s.clickGap.selected).toEqual([2]);
        expect(s.clickGap.focused ?? null).toBeNull();
        expect(s.clickGap.events).toEqual([{ variant: 'separated', type: 'rowClicked', row: 'o2403' }]);
        expect(s.sortedPitch).toEqual([s.row2.h]);
        expect(s.hoverScan.every((x) => x.gapOff.length === 0)).toBe(true);
        expect(s.selectedRows).toEqual([3, 4, 5]);
        expect(s.focusCell.focusClass && s.focusCell.top >= 0 && s.focusCell.bottom >= 0).toBe(true);
        expect(s.pageDown.inside).toBe(true);
        expect(s.filterLast.border).toBe(s.filterLast.page);
        for (const e of Object.values(s.editors)) {
          expect(e.insideTint).toBe(true);
          expect(e.clipped).toBe(false);
        }
        expect(s.editEvents.length).toBe(2);
        expect(errors).toEqual([]);
      });
    }
  }

  /** Row, cell and text boxes of the rendered body rows (for tree and variable height). */
  async function rowsDetail(page: Page, v: Variant, col: string) {
    return grid(page, v).evaluate((root, col) => {
      const n = (x: number) => Math.round(x * 100) / 100;
      return Array.from(root.querySelectorAll('.ag-body .ag-center-cols-container > .ag-row'))
        .map((r) => {
          const rb = r.getBoundingClientRect();
          const cell = r.querySelector(`.ag-cell[col-id="${col}"]`)!;
          const cb = cell.getBoundingClientRect();
          // Text: the client rects of every text node in the cell.
          const range = document.createRange();
          range.selectNodeContents(cell);
          const rects = Array.from(range.getClientRects()).filter((x) => x.height > 0);
          const textTop = Math.min(...rects.map((x) => x.top)), textBottom = Math.max(...rects.map((x) => x.bottom));
          const lines = new Set(rects.map((x) => Math.round(x.top))).size;
          const toggle = r.querySelector('.coar-tree-cell__toggle');
          const tb = toggle?.getBoundingClientRect();
          return {
            index: Number(r.getAttribute('row-index')), id: r.getAttribute('row-id'),
            rowTop: n(rb.top), rowH: n(rb.height), tint: r.clientHeight, border: parseFloat(getComputedStyle(r).borderBottomWidth),
            cellTop: n(cb.top - rb.top), cellH: n(cb.height),
            textTop: n(textTop - cb.top), textBottom: n(cb.bottom - textBottom), lines,
            clipped: cell.scrollHeight > cell.clientHeight + 1 || textBottom > cb.bottom + 0.5,
            toggle: tb ? { top: n(tb.top - rb.top), bottom: n(rb.top + r.clientHeight - tb.bottom), centreOffset: n(tb.top + tb.height / 2 - (rb.top + r.clientHeight / 2)) } : null,
          };
        })
        .sort((a, b) => a.index - b.index);
    }, col);
  }

  for (const preset of PRESETS) {
    for (const mode of MODES) {
      const name = `${preset ?? 'existing'}-${mode}`;

      test(`tree and variable row height · ${name}`, async ({ page }) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width: 1400, height: 1100 });
        await mount(page, mode, preset);
        const out: Record<string, unknown> = {};

        // Tree (the package's own tree: TreeCellRenderer, no AG Grid Enterprise tree data).
        await set(page, { scene: 'tree', width: '900px' });
        const tree: Record<string, unknown> = {};
        for (const v of VARIANTS) {
          const before = await api<number>(page, v, '(a) => a.getDisplayedRowCount()');
          const toggle = grid(page, v).locator('.ag-body .ag-row[row-id="o2402"] .coar-tree-cell__toggle');
          await toggle.click();
          await expect.poll(() => api<number>(page, v, '(a) => a.getDisplayedRowCount()')).toBe(before + 3);
          await page.waitForTimeout(500);
          tree[v] = { before, after: before + 3, rows: await rowsDetail(page, v, 'number') };
        }
        await capture(page);
        tree.scan = gapSummary(await scan(page, 'separated'));
        await shot(page, `${name}-05-tree`);
        out.tree = tree;

        // Variable height: wrapped text with autoHeight, then a getRowHeight function.
        for (const [heightMode, autoPad] of [['auto', false], ['auto', true], ['auto-lh', false], ['auto-lh', true], ['fn', false]] as const) {
          await set(page, { scene: 'auto', heightMode, autoPad, width: '900px' });
          await page.waitForTimeout(400);
          const res: Record<string, unknown> = {};
          for (const v of VARIANTS) res[v] = await rowsDetail(page, v, 'customer');
          await capture(page);
          res.scan = gapSummary(await scan(page, 'separated'));
          const key = heightMode + (autoPad ? '-pad' : '');
          await shot(page, `${name}-06-height-${key}`);
          out[key] = res;
        }
        record(`tree-height-${name}`, out);

        type D = Awaited<ReturnType<typeof rowsDetail>>;
        const t = tree as Record<Variant, { rows: D }> & { scan: ReturnType<typeof gapSummary> };
        const H = t.reference.rows[0].rowH;
        for (const r of t.separated.rows) {
          expect(r.rowH).toBe(H + 4);
          expect(r.tint).toBe(H);
          expect(r.toggle === null || (r.toggle.top >= 0 && r.toggle.bottom >= 0)).toBe(true);
        }
        expect(t.scan.rowsWithForeignPixelsInGap).toEqual([]);
        const over = (rows: D) => rows.filter((r) => r.lines > 2).map((r) => r.textBottom);
        for (const mode of ['auto', 'auto-pad', 'auto-lh', 'auto-lh-pad', 'fn']) {
          const res = out[mode] as Record<Variant, D> & { scan: ReturnType<typeof gapSummary> };
          for (const r of res.separated) expect(r.border, `${mode} gap`).toBe(4);
          for (const r of res.reference) expect(r.clipped, `${mode} reference row ${r.index}`).toBe(false);
          expect(res.scan.rowsWithForeignPixelsInGap, mode).toEqual([]);
        }
        // Finding, asserted as it is: with autoHeight the wrapped cell loses 3 px (gap − the
        // 1 px cell border AG Grid measures); the experiment's padding gives them back.
        const auto = out as Record<string, Record<Variant, D>>;
        for (const mode of ['auto', 'auto-lh']) {
          expect(over(auto[mode].separated).every((b) => Math.round(b - over(auto[mode].reference)[0]) === -3), mode).toBe(true);
        }
        for (const mode of ['auto-pad', 'auto-lh-pad']) {
          for (const r of auto[mode].separated) expect(r.clipped, `${mode} row ${r.index}`).toBe(false);
          expect(over(auto[mode].separated), mode).toEqual(over(auto[mode].reference));
        }
        for (const r of auto.fn.separated) expect(r.clipped, `fn row ${r.index}`).toBe(false);
        expect(errors).toEqual([]);
      });
    }
  }

  test('cell range selection is not available with AG Grid Community · existing-light', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 1100 });
    await mount(page, 'light', null);
    errors.length = 0;
    await set(page, { scene: 'range', variants: ['reference', 'separated'] });
    const out: Record<string, unknown> = {};
    const pkg = JSON.parse(await (await import('node:fs/promises')).readFile(resolve(repo, 'packages/data-grid/package.json'), 'utf8'));
    out.dependencies = { ...pkg.dependencies, ...pkg.peerDependencies };
    out.enterpriseInstalled = await import('node:fs').then((f) => f.existsSync(resolve(repo, 'node_modules/ag-grid-enterprise')) || f.existsSync(resolve(repo, 'packages/data-grid/node_modules/ag-grid-enterprise')));
    for (const v of VARIANTS) {
      // A real drag from one cell to another, then shift + click and shift + arrows.
      const a = await cellOf(page, v, 0, 'qty').boundingBox();
      const b = await cellOf(page, v, 3, 'amount').boundingBox();
      await page.mouse.move(a!.x + 10, a!.y + 10);
      await page.mouse.down();
      await page.mouse.move(b!.x + 10, b!.y + 10, { steps: 8 });
      await page.mouse.up();
      await cellOf(page, v, 2, 'due').click({ modifiers: ['Shift'] });
      await page.keyboard.press('Shift+ArrowDown');
      await page.keyboard.press('Shift+ArrowRight');
      out[v] = await grid(page, v).evaluate((root) => ({
        rangeCells: root.querySelectorAll('.ag-cell-range-selected').length,
        rangeHandles: root.querySelectorAll('.ag-cell-range-handle, .ag-fill-handle').length,
      }));
      (out[v] as Record<string, unknown>).getCellRanges = await api(page, v, '(a) => { try { return { result: a.getCellRanges() ?? null }; } catch (e) { return { threw: String(e).slice(0, 200) }; } }');
      (out[v] as Record<string, unknown>).selectedRows = await api(page, v, '(a) => a.getSelectedNodes().map((n) => n.rowIndex)');
    }
    out.console = [...errors];
    record('range-selection', out);
    for (const v of VARIANTS) expect((out[v] as { rangeCells: number }).rangeCells).toBe(0);
    expect(out.enterpriseInstalled).toBe(false);
    expect(errors.some((e) => /CellSelection|cellSelection|Enterprise/i.test(e))).toBe(true);
  });

  test('experiment: gap passes pointer events through (rows none, cells auto) · existing-light and calm-dark', async ({ page }) => {
    test.setTimeout(60_000);
    const out: Record<string, unknown> = {};
    for (const [preset, mode] of [[null, 'light'], ['calm-workspace', 'dark']] as const) {
      await page.setViewportSize({ width: 1400, height: 1100 });
      await mount(page, mode, preset);
      await set(page, { gapPassThrough: true, variants: ['separated'] });
      const v = 'separated';
      const r2 = await rowBox(page, v, 2);
      const cust = await cellOf(page, v, 2, 'customer').boundingBox();
      const x = cust!.x + cust!.width / 2;
      const H = r2.h - r2.border;
      await page.evaluate(() => window.__gridProbe!.clearEvents());
      const lit = () => grid(page, v).evaluate((root) => [...new Set(Array.from(root.querySelectorAll('.ag-row-hover')).map((e) => e.getAttribute('row-index')))]);
      const res: Record<string, unknown> = { gapHit: await hit(page, x, r2.y + H + 2), tintHit: await hit(page, x, r2.y + H / 2) };
      await page.mouse.move(x, r2.y + H / 2);
      await page.waitForTimeout(250);
      res.hoverTint = await lit();
      await page.mouse.move(x, r2.y + H + 2);
      await page.waitForTimeout(250);
      res.hoverGap = await lit();
      await page.mouse.click(x, r2.y + H + 2);
      await page.waitForTimeout(150);
      res.clickGap = { events: await page.evaluate(() => JSON.parse(JSON.stringify(window.__gridProbe!.events))), selected: await api(page, v, '(a) => a.getSelectedNodes().map((n) => n.rowIndex)') };
      await page.evaluate(() => window.__gridProbe!.clearEvents());
      await page.mouse.click(x, r2.y + H / 2);
      await page.waitForTimeout(150);
      res.clickTint = { events: await page.evaluate(() => JSON.parse(JSON.stringify(window.__gridProbe!.events))), selected: await api(page, v, '(a) => a.getSelectedNodes().map((n) => n.rowIndex)') };
      await cellOf(page, v, 0, 'qty').dblclick();
      res.editorOpens = await cellOf(page, v, 0, 'qty').locator('input').isVisible();
      await page.keyboard.press('Escape');
      // Wheel scrolling over a gap still scrolls the body.
      await page.mouse.move(x, r2.y + H + 2);
      await page.mouse.wheel(0, 800);
      await page.waitForTimeout(300);
      res.wheelScrollTop = await grid(page, v).evaluate((root) => root.querySelector('.ag-body-viewport')!.scrollTop);
      out[`${preset ?? 'existing'}-${mode}`] = res;
    }
    record('experiment-gap-pass-through', out);
  });

  test('cost: the gap taken from the existing row height (keepHeight) · existing-light and calm-light', async ({ page }) => {
    const out: Record<string, unknown> = {};
    for (const preset of [null, 'calm-workspace'] as const) {
      await page.setViewportSize({ width: 1400, height: 1100 });
      await mount(page, 'light', preset);
      await set(page, { keepHeight: true });
      const res: Record<string, unknown> = {};
      for (const v of VARIANTS) {
        const r = await rowBox(page, v, 1);
        const fit = await grid(page, v).locator(rowSel(1)).evaluate((row) => {
          const rb = row.getBoundingClientRect();
          const inner = (sel: string) => {
            const el = row.querySelector(sel);
            if (!el) return null;
            const b = el.getBoundingClientRect();
            return { top: Math.round((b.top - rb.top) * 100) / 100, bottom: Math.round((rb.top + row.clientHeight - b.bottom) * 100) / 100, h: b.height };
          };
          return { tag: inner('.coar-tag'), checkbox: inner('.ag-checkbox-input-wrapper'), lineHeight: getComputedStyle(row.querySelector('.ag-cell')!).lineHeight };
        });
        const cell = cellOf(page, v, 1, 'note');
        await cell.dblclick();
        await expect(cell.locator('input')).toBeFocused();
        const editor = await cell.evaluate((c) => {
          const cb = c.getBoundingClientRect();
          const f = (c.querySelector('.coar-input-frame, .coar-text-input') ?? c.querySelector('input')!).getBoundingClientRect();
          return { cell: cb.height, frame: f.height, top: Math.round((f.top - cb.top) * 100) / 100, bottom: Math.round((cb.bottom - f.bottom) * 100) / 100 };
        });
        await page.keyboard.press('Escape');
        res[v] = { row: r, ...fit, editor };
      }
      await shot(page, `${preset ?? 'existing'}-light-07-keep-height`);
      out[preset ?? 'existing'] = res;
    }
    record('cost-keep-height', out);
  });
}
