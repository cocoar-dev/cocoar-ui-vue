import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { viteFsUrl } from './helpers';

// Phase 3.1 of .alta/plans/2026-12-14-calm-workspace.md: CoarTable `separated`.
// Measures what the browser paints for native tables (fixtures/table-separated-probe.ts)
// in the existing theme and with the Calm Workspace preset, light and dark. Contrast is
// the WCAG 2 ratio of the resolved sRGB colours. Set SURFACE_EVIDENCE=<dir outside the
// repository> to keep the measurements.

const evidence = process.env.SURFACE_EVIDENCE;
const repo = resolve(import.meta.dirname, '../../..');
const fs = (path: string) => viteFsUrl(resolve(repo, path));
const stateUrl = fs('packages/ui/src/components/theme-editor/theme-editor-state.ts');
const probeUrl = fs('apps/playground/e2e/fixtures/table-separated-probe.ts');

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

type W = {
  __contrast(a: string, b: string): number;
  __surface(el: Element | null): string;
  __role(el: Element, token: string): string;
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(helper);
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
      const host = document.createElement('div');
      host.dataset.probeHost = '';
      document.querySelector('main')!.prepend(host);
      (await import(/* @vite-ignore */ probeUrl)).mountProbe(host);
    },
    { stateUrl, probeUrl, preset },
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

const probe = (page: Page, name: string) => page.locator(`[data-probe="${name}"]`);
const order = (page: Page, id: number, table = 'separated') =>
  probe(page, table).locator(`tr[data-order="${id}"]`);

/** Computed geometry and colours of one table, as painted. */
async function paint(table: Locator) {
  return table.evaluate((box) => {
    const w = window as unknown as W;
    const t = box.querySelector('table')!;
    const css = (el: Element) => getComputedStyle(el);
    const rows = Array.from(t.querySelectorAll('tbody tr'));
    const rects = rows.map((r) => r.getBoundingClientRect());
    const cells = (r: Element) => Array.from(r.children);
    const radii = (el: Element) => {
      const s = css(el);
      return [
        s.borderTopLeftRadius,
        s.borderTopRightRadius,
        s.borderBottomRightRadius,
        s.borderBottomLeftRadius,
      ].join(' ');
    };
    const first = rows[0];
    const td = first.querySelector('td')!;
    const headCell = t.querySelector('thead th')!;
    return {
      collapse: css(t).borderCollapse,
      spacing: css(t).borderSpacing,
      joint: rects.length > 1 ? Math.round((rects[1].top - rects[0].bottom) * 10) / 10 : null,
      rowBackground: css(first).backgroundColor,
      cellBackground: css(td).backgroundColor,
      cellPadding: css(td).paddingTop + ' / ' + css(td).paddingBottom,
      cellInline: css(td).paddingLeft + ' / ' + css(td).paddingRight,
      cellBorder: css(td).borderTopWidth + ' ' + css(td).borderBottomWidth,
      verticalAlign: css(td).verticalAlign,
      firstRadii: radii(cells(first)[0]),
      middleRadii: radii(cells(first)[1]),
      lastRadii: radii(cells(first).at(-1)!),
      headBackground: w.__surface(headCell) === w.__surface(t.parentElement),
      headBorderBottom: css(headCell).borderBottomWidth,
      captionBackground: css(t.querySelector('caption') ?? t).backgroundColor,
      footBackground: t.querySelector('tfoot td')
        ? css(t.querySelector('tfoot td')!).backgroundColor
        : null,
      rowHeights: rects.map((r) => Math.round(r.height * 10) / 10),
    };
  });
}

for (const preset of [null, 'calm-workspace'] as const)
  for (const mode of ['light', 'dark'] as const)
    test(`separated rows: geometry, colours, selection and focus · ${preset ?? 'existing theme'} · ${mode}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await mount(page, mode, preset);
      const table = probe(page, 'separated');
      const geo = await paint(table);
      const roles = await table.evaluate((el) => {
        const w = window as unknown as W;
        return {
          row: w.__role(el, '--coar-background-neutral-secondary'),
          hover: w.__role(el, '--coar-background-neutral-tertiary'),
          selected: w.__role(el, '--coar-background-accent-tertiary'),
          selectedText: w.__role(el, '--coar-text-accent-primary'),
          page: w.__surface(el),
        };
      });

      // Separated border model, 4 px joint, transparent rows, tinted cells.
      expect(geo).toMatchObject({
        collapse: 'separate',
        spacing: '0px 4px',
        joint: 4,
        rowBackground: 'rgba(0, 0, 0, 0)',
        cellBackground: roles.row,
        cellPadding: '10px / 10px',
        cellBorder: '0px 0px',
        verticalAlign: 'middle',
        middleRadii: '0px 0px 0px 0px',
        headBackground: true,
        headBorderBottom: '0px',
        captionBackground: 'rgba(0, 0, 0, 0)',
        footBackground: 'rgba(0, 0, 0, 0)',
      });
      expect(geo.firstRadii).toMatch(/^(\d+px) 0px 0px \1$/);
      expect(geo.firstRadii).not.toBe('0px 0px 0px 0px');
      expect(geo.lastRadii).toMatch(/^0px (\d+px) \1 0px$/);

      // The row header reads as a cell: no caps, the cells' size, the row tint.
      const rowHeader = order(page, 1).locator('th');
      const header = await rowHeader.evaluate((th) => {
        const s = getComputedStyle(th);
        const td = getComputedStyle(th.parentElement!.querySelector('td')!);
        return {
          transform: s.textTransform,
          sameSize: s.fontSize === td.fontSize,
          background: s.backgroundColor,
          weight: Number(s.fontWeight),
        };
      });
      expect(header).toMatchObject({ transform: 'none', sameSize: true, background: roles.row });
      expect(header.weight).toBeGreaterThanOrEqual(500);

      // A long text wraps in its cell; the padding stays.
      const long = await order(page, 4)
        .locator('[data-label]')
        .evaluate((el) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          return {
            lines: r.getClientRects().length,
            padding: getComputedStyle(el).paddingTop,
          };
        });
      expect(long.padding).toBe('10px');

      // Selection: the app's row marker, accent surface and text, a mark and aria-pressed.
      const selected = order(page, 2);
      const cellOf = (row: Locator) => row.locator('td').first();
      const bg = (row: Locator) => cellOf(row).evaluate((el) => getComputedStyle(el).backgroundColor);
      await expect(selected).toHaveAttribute('data-selected', 'true');
      await expect(order(page, 1)).toHaveAttribute('data-selected', 'false');
      expect(await bg(selected)).toBe(roles.selected);
      expect(await cellOf(selected).evaluate((el) => getComputedStyle(el).color)).toBe(
        roles.selectedText,
      );
      expect(await bg(order(page, 1))).toBe(roles.row);
      await expect(selected.getByRole('button', { name: /A-2402/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(selected.getByRole('button', { name: /A-2402/ })).toContainText('✓');
      const selectionContrast = {
        selectedVsRow: await page.evaluate(
          ([a, b]) => (window as unknown as W).__contrast(a, b),
          [roles.selected, roles.row],
        ),
        selectedText: await page.evaluate(
          ([a, b]) => (window as unknown as W).__contrast(a, b),
          [roles.selectedText, roles.selected],
        ),
      };
      expect(selectionContrast.selectedText).toBeGreaterThanOrEqual(4.5);

      // Hover tints a row; the selection wins over hover; hover=false keeps the tint.
      await cellOf(order(page, 1)).hover();
      await expect.poll(() => bg(order(page, 1))).toBe(roles.hover);
      await cellOf(selected).hover();
      await page.waitForTimeout(250);
      expect(await bg(selected)).toBe(roles.selected);
      const quiet = order(page, 1, 'no-hover');
      await cellOf(quiet).hover();
      await page.waitForTimeout(250);
      expect(await bg(quiet)).toBe(roles.row);
      await page.mouse.move(0, 0);

      // The table adds no interaction: a click on a cell changes nothing, rows are no tab stops.
      await cellOf(order(page, 3)).click();
      await expect(order(page, 3)).toHaveAttribute('data-selected', 'false');
      await expect(selected).toHaveAttribute('data-selected', 'true');
      expect(
        await table.evaluate((el) =>
          Array.from(el.querySelectorAll('tr')).every(
            (r) => !r.hasAttribute('tabindex') && !r.hasAttribute('role') && r.tabIndex === -1,
          ),
        ),
      ).toBe(true);
      await expect(page.locator('[data-table-probe]').getByRole('grid')).toHaveCount(0);

      // Keyboard: the app's button selects; focus stays visible on the control.
      const pick1 = order(page, 1).getByRole('button', { name: /A-2401/ });
      await pick1.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(pick1).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(order(page, 1)).toHaveAttribute('data-selected', 'true');
      await expect(selected).toHaveAttribute('data-selected', 'false');
      const focusOnSelected = await pick1.evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          visible: el.matches(':focus-visible'),
          style: s.outlineStyle,
          width: parseFloat(s.outlineWidth),
        };
      });
      expect(focusOnSelected.visible).toBe(true);
      expect(focusOnSelected.style).not.toBe('none');
      expect(focusOnSelected.width).toBeGreaterThan(0);
      // Tab reaches the row action, the selection stays on row 1.
      await page.keyboard.press('Tab');
      const action = order(page, 1).locator('[data-action="1"]');
      await expect(action).toBeFocused();
      const ring = await action.evaluate((el) => {
        const w = window as unknown as W;
        const s = getComputedStyle(el);
        const cell = el.closest('td')!;
        return {
          style: s.outlineStyle,
          width: parseFloat(s.outlineWidth),
          offset: parseFloat(s.outlineOffset),
          vsSelectedCell: w.__contrast(s.outlineColor, getComputedStyle(cell).backgroundColor),
        };
      });
      expect(ring.style).toBe('solid');
      expect(ring.width).toBeGreaterThanOrEqual(2);
      // The ring colour is the theme's focus role: the preset sets one that holds on the
      // selection; the existing theme's ring is recorded only (Phase 1: accent 300).
      if (preset) expect(ring.vsSelectedCell).toBeGreaterThanOrEqual(3);
      await page.keyboard.press('Space');
      await expect(order(page, 1)).toHaveAttribute('data-selected', 'true');
      // Space on the selected pick button deselects again (the app's toggle).
      await pick1.focus();
      await page.keyboard.press('Space');
      await expect(order(page, 1)).toHaveAttribute('data-selected', 'false');

      // Compact: 6 px per side, same joint.
      const compact = await paint(probe(page, 'compact'));
      expect(compact).toMatchObject({ cellPadding: '6px / 6px', joint: 4, collapse: 'separate' });

      // Edge cases: an empty state in one colspan cell is rounded all round.
      const empty = await probe(page, 'empty')
        .locator('[data-empty]')
        .evaluate((el) => {
          const s = getComputedStyle(el);
          return {
            radii: [
              s.borderTopLeftRadius,
              s.borderTopRightRadius,
              s.borderBottomRightRadius,
              s.borderBottomLeftRadius,
            ],
            background: s.backgroundColor,
            width: Math.round(el.getBoundingClientRect().width),
            tableWidth: Math.round(el.closest('table')!.getBoundingClientRect().width),
          };
        });
      expect(new Set(empty.radii).size).toBe(1);
      expect(empty.radii[0]).not.toBe('0px');
      expect(empty.background).toBe(roles.row);
      expect(empty.width).toBe(empty.tableWidth);

      // rowspan is not supported: the spanning cell covers both rows and the joint,
      // the second row starts with a rounded cell in the middle of the table.
      const span = await probe(page, 'rowspan').evaluate((box) => {
        const cell = box.querySelector('[data-span]')!.getBoundingClientRect();
        const rows = Array.from(box.querySelectorAll('tbody tr')).map((r) =>
          r.getBoundingClientRect(),
        );
        const second = box.querySelector('[data-second] td')!;
        return {
          spanHeight: Math.round(cell.height),
          rowsAndJoint: Math.round(rows[1].bottom - rows[0].top),
          secondFirstRadius: getComputedStyle(second).borderTopLeftRadius,
        };
      });
      expect(span.spanHeight).toBe(span.rowsAndJoint);
      expect(span.secondFirstRadius).not.toBe('0px');

      // Right to left: the rounded corners follow the reading direction.
      const rtl = await paint(probe(page, 'rtl'));
      expect(rtl.firstRadii).toMatch(/^0px (\d+px) \1 0px$/);
      expect(rtl.lastRadii).toMatch(/^(\d+px) 0px 0px \1$/);

      // A neutral card has the rows' default tint: without a setting the rows vanish
      // (recorded). With --coar-table-row-surface on the table they stand apart from
      // the card, which shows in the joint; header, hover, selection and focus stay.
      const unset = await probe(page, 'card-unset').evaluate((el) => {
        const w = window as unknown as W;
        const cardBg = getComputedStyle(el).backgroundColor;
        const row = getComputedStyle(el.querySelector('td')!).backgroundColor;
        return { card: cardBg, row, rowVsCard: w.__contrast(row, cardBg) };
      });
      expect(unset.row).toBe(roles.row);
      const onCard = probe(page, 'card');
      const cardRow = (id: number) => onCard.locator(`tr[data-order="${id}"]`);
      await cardRow(2).getByRole('button', { name: /A-2402/ }).click();
      await expect(cardRow(2)).toHaveAttribute('data-selected', 'true');
      const cardGeo = await paint(onCard);
      const card = await onCard.evaluate((box) => {
        const w = window as unknown as W;
        const cardEl = box.querySelector('.coar-card')!;
        const cardBg = getComputedStyle(cardEl).backgroundColor;
        const table = box.querySelector('table')!;
        const [r1, r2] = Array.from(table.querySelectorAll('tbody tr'));
        const a = r1.getBoundingClientRect();
        const b = r2.getBoundingClientRect();
        // What is painted in the middle of the joint between row 1 and row 2.
        const hit = document.elementFromPoint(a.left + a.width / 2, (a.bottom + b.top) / 2)!;
        const row = getComputedStyle(r1.querySelector('td')!).backgroundColor;
        return {
          card: cardBg,
          primary: w.__role(box, '--coar-background-neutral-primary'),
          row,
          rowVsCard: w.__contrast(row, cardBg),
          jointHit: hit.tagName,
          jointSurface: w.__surface(hit),
          head: w.__surface(table.querySelector('thead th')),
          selected: getComputedStyle(r2.querySelector('td')!).backgroundColor,
          selectedText: getComputedStyle(r2.querySelector('td')!).color,
        };
      });
      expect(card.row).toBe(card.primary);
      expect(card.row).not.toBe(card.card);
      expect(card.jointHit).not.toBe('TD');
      expect(card.jointSurface).toBe(card.card);
      expect(card.head).toBe(card.card);
      expect(card.selected).toBe(roles.selected);
      expect(card.selectedText).toBe(roles.selectedText);
      expect(cardGeo).toMatchObject({ joint: 4, cellPadding: '10px / 10px', headBorderBottom: '0px' });
      await cardRow(1).locator('td').first().hover();
      await expect
        .poll(() => cardRow(1).locator('td').first().evaluate((el) => getComputedStyle(el).backgroundColor))
        .toBe(roles.hover);
      await cardRow(2).locator('td').first().hover();
      await page.waitForTimeout(250);
      expect(
        await cardRow(2).locator('td').first().evaluate((el) => getComputedStyle(el).backgroundColor),
      ).toBe(roles.selected);
      await page.mouse.move(0, 0);
      const cardAction = cardRow(2).locator('[data-action="2"]');
      await cardRow(2).getByRole('button', { name: /A-2402/ }).focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await expect(cardAction).toBeFocused();
      const cardRing = await cardAction.evaluate((el) => {
        const w = window as unknown as W;
        const s = getComputedStyle(el);
        return {
          style: s.outlineStyle,
          width: parseFloat(s.outlineWidth),
          vsSelectedCell: w.__contrast(s.outlineColor, getComputedStyle(el.closest('td')!).backgroundColor),
        };
      });
      expect(cardRing.style).toBe('solid');
      expect(cardRing.width).toBeGreaterThanOrEqual(2);
      if (preset) expect(cardRing.vsSelectedCell).toBeGreaterThanOrEqual(3);
      // The free surface is unchanged by the setting on the card's table.
      expect(await bg(order(page, 1))).toBe(roles.row);
      const cardResult = { unset, onCard: card, geometry: cardGeo, ring: cardRing };

      // The existing variants keep their model: no joint, no row corners.
      const others: Record<string, unknown> = {};
      for (const variant of ['default', 'plain', 'bordered']) {
        const g = await paint(probe(page, variant));
        expect(g.collapse).toBe('collapse');
        expect(g.firstRadii).toBe('0px 0px 0px 0px');
        expect(g.lastRadii).toBe('0px 0px 0px 0px');
        expect(g.verticalAlign).toBe('top');
        others[variant] = g;
      }
      expect((others.plain as { cellBorder: string }).cellBorder).toBe('0px 1px');
      expect((others.bordered as { cellBorder: string }).cellBorder).toBe('1px 1px');

      // Narrow: long texts wrap inside their cell, rows grow, padding and joint stay.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(100);
      const narrow = await probe(page, 'separated').evaluate((box) => {
        const rows = Array.from(box.querySelectorAll('tbody tr')).map((r) =>
          r.getBoundingClientRect(),
        );
        const label = box.querySelector('tr[data-order="4"] [data-label]')!;
        const r = document.createRange();
        r.selectNodeContents(label);
        const lines = new Set(Array.from(r.getClientRects()).map((c) => Math.round(c.top))).size;
        return {
          lines,
          padding: getComputedStyle(label).paddingTop,
          joints: rows.slice(1).map((row, i) => Math.round((row.top - rows[i].bottom) * 10) / 10),
          heights: rows.map((row) => Math.round(row.height)),
          tableWidth: Math.round(box.querySelector('table')!.getBoundingClientRect().width),
          boxWidth: Math.round(box.getBoundingClientRect().width),
        };
      });
      expect(narrow.lines).toBeGreaterThan(1);
      expect(narrow.padding).toBe('10px');
      expect(narrow.joints.every((j) => j === 4)).toBe(true);

      record(`table-separated-${preset ?? 'existing'}-${mode}`, {
        narrow,
        roles,
        separated: geo,
        header,
        long,
        selectionContrast,
        focusOnSelected,
        rowActionRing: ring,
        compact,
        empty,
        rowspan: span,
        rtl: { first: rtl.firstRadii, last: rtl.lastRadii },
        card: cardResult,
        others,
      });
    });

/** Everything the outer table could change on a nested table, as painted. */
async function nestedLook(page: Page, name: string) {
  return probe(page, name)
    .locator('[data-inner]')
    .evaluate((t) => {
      const pick = (el: Element) => {
        const s = getComputedStyle(el);
        return Object.fromEntries(
          [
            'background-color',
            'color',
            'border-top',
            'border-right',
            'border-bottom',
            'border-left',
            'padding-top',
            'padding-right',
            'padding-bottom',
            'padding-left',
            'border-top-left-radius',
            'border-top-right-radius',
            'border-bottom-right-radius',
            'border-bottom-left-radius',
            'vertical-align',
            'font-size',
            'font-weight',
            'text-transform',
            'width',
            'height',
          ].map((p) => [p, s.getPropertyValue(p)]),
        );
      };
      const rows = Array.from(t.querySelectorAll(':scope > tbody > tr'));
      const r = rows.map((row) => row.getBoundingClientRect());
      return {
        table: {
          collapse: getComputedStyle(t).borderCollapse,
          spacing: getComputedStyle(t).borderSpacing,
          joint: Math.round((r[1].top - r[0].bottom) * 10) / 10,
        },
        thead: getComputedStyle(t.querySelector(':scope > thead')!).backgroundColor,
        head: Array.from(t.querySelectorAll(':scope > thead > tr > th')).map(pick),
        rows: rows.map((row) => getComputedStyle(row).backgroundColor),
        cells: rows.flatMap((row) => Array.from(row.children).map(pick)),
      };
    });
}

for (const mode of ['light', 'dark'] as const)
  test(`a bordered table nested in a separated cell keeps its own look · ${mode}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mount(page, mode, null);
    // Same width for all three, so sizes compare too.
    await page.addStyleTag({
      content: '[data-probe^="nested"] [data-inner] { width: 320px !important; }',
    });
    const outer = await paint(probe(page, 'nested-in-separated'));
    expect(outer).toMatchObject({ collapse: 'separate', cellPadding: '10px / 10px' });
    const inSeparated = await nestedLook(page, 'nested-in-separated');
    const inDefault = await nestedLook(page, 'nested-in-default');
    const alone = await nestedLook(page, 'nested-alone');
    expect(inSeparated.table).toEqual({ collapse: 'collapse', spacing: '2px', joint: 0 });
    expect(inSeparated.cells[0]['border-top']).toMatch(/^1px solid/);
    expect(inSeparated.cells[0]['border-top-left-radius']).toBe('0px');
    expect(inSeparated).toEqual(inDefault);
    expect(inSeparated).toEqual(alone);
    record(`table-separated-nested-${mode}`, { outer, inSeparated, inDefault, alone });
  });

test.describe('touch @touch', () => {
  test.use({ hasTouch: true });
  test('a tap on the app button selects; a tap on a cell does nothing @touch', async ({ page }) => {
    await mount(page, 'light', null);
    await order(page, 3).locator('td').first().tap();
    await expect(order(page, 3)).toHaveAttribute('data-selected', 'false');
    await order(page, 3).getByRole('button', { name: /A-2403/ }).tap();
    await expect(order(page, 3)).toHaveAttribute('data-selected', 'true');
    await expect(order(page, 2)).toHaveAttribute('data-selected', 'false');
    const bg = await order(page, 3)
      .locator('td')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    const selected = await probe(page, 'separated').evaluate((el) =>
      (window as unknown as W).__role(el, '--coar-background-accent-tertiary'),
    );
    expect(bg).toBe(selected);
  });
});
