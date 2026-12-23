import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { viteFsUrl } from './helpers';

// Phase 3.2 of .alta/plans/2026-12-14-calm-workspace.md: CoarDataList `separated`.
// Measures what the browser paints for the lists of fixtures/data-list-separated-probe.ts
// in the existing theme and with the Calm Workspace preset, light and dark. Rows are
// read through their public role (`option`), not through the list's classes.
// Contrast is the WCAG 2 ratio of the resolved sRGB colours. Set
// SURFACE_EVIDENCE=<dir outside the repository> to keep the measurements.

const evidence = process.env.SURFACE_EVIDENCE;
const repo = resolve(import.meta.dirname, '../../..');
const fs = (path: string) => viteFsUrl(resolve(repo, path));
const stateUrl = fs('packages/ui/src/components/theme-editor/theme-editor-state.ts');
const probeUrl = fs('apps/playground/e2e/fixtures/data-list-separated-probe.ts');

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
const row = (page: Page, name: string, key: number | string) =>
  probe(page, name).locator(`[data-key="${key}"]`);
const bg = (el: Locator) => el.evaluate((n) => getComputedStyle(n).backgroundColor);

/** Box, colours and joints of the rendered rows of one list. */
async function paint(list: Locator) {
  return list.evaluate((box) => {
    const items = Array.from(box.querySelectorAll<HTMLElement>('[role=option], [role=listitem]'));
    const rects = items.map((el) => el.getBoundingClientRect());
    const s = items.length ? getComputedStyle(items[0]) : null;
    return {
      count: items.length,
      background: s?.backgroundColor,
      color: s?.color,
      radius: s?.borderTopLeftRadius,
      padding: s ? s.paddingTop + ' / ' + s.paddingBottom : null,
      borderBottom: s?.borderBottomWidth,
      heights: rects.map((r) => Math.round(r.height * 100) / 100),
      joints: rects.slice(1).map((r, i) => Math.round((r.top - rects[i].bottom) * 100) / 100),
      overlaps: rects.some(
        (r, i) => i > 0 && r.top < rects[i - 1].bottom - 0.01 && r.left < rects[i - 1].right,
      ),
    };
  });
}

for (const preset of [null, 'calm-workspace'] as const)
  for (const mode of ['light', 'dark'] as const)
    test(`separated rows: surface, joint, hover, selection, focus · ${preset ?? 'existing theme'} · ${mode}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await mount(page, mode, preset);
      const list = probe(page, 'separated');
      const roles = await list.evaluate((el) => {
        const w = window as unknown as W;
        return {
          row: w.__role(el, '--coar-background-neutral-secondary'),
          primary: w.__role(el, '--coar-background-neutral-primary'),
          hover: w.__role(el, '--coar-background-neutral-tertiary'),
          selected: w.__role(el, '--coar-background-accent-tertiary'),
          selectedText: w.__role(el, '--coar-text-accent-primary'),
          focus: w.__role(el, '--coar-focus-color'),
          page: w.__surface(el),
          radius: (() => {
            const d = document.createElement('i');
            d.style.borderTopLeftRadius = 'var(--coar-radius-xl)';
            el.appendChild(d);
            const r = getComputedStyle(d).borderTopLeftRadius;
            d.remove();
            return r;
          })(),
        };
      });

      // Resting rows: the tint, the wide radius, the joint from gap's default.
      const geo = await paint(list);
      const one = row(page, 'separated', 1);
      await expect.poll(() => bg(one)).toBe(roles.row);
      expect(geo.radius).toBe(roles.radius);
      expect(geo.radius).not.toBe('0px');
      expect(geo.overlaps).toBe(false);
      // The joint is 4 px plus what Math.ceil adds to a fractional row height
      // (useVirtualList.recordSize): exactly that, nothing else.
      const ceilShare = geo.heights.slice(0, -1).map((h) => Math.round((Math.ceil(h) - h) * 100) / 100);
      geo.joints.forEach((joint, i) => expect(joint).toBeCloseTo(4 + ceilShare[i], 1));

      // Without the opt-in the list paints as before: no tint, no joint (only the ceil share).
      const plain = await paint(probe(page, 'plain'));
      expect(plain.background).toBe('rgba(0, 0, 0, 0)');
      plain.joints.forEach((j, i) =>
        expect(j).toBeCloseTo(Math.ceil(plain.heights[i]) - plain.heights[i], 1),
      );

      // Selection: the list's accent surface and text, a second sign from the template.
      const two = row(page, 'separated', 2);
      await expect(two).toHaveAttribute('aria-selected', 'true');
      await expect.poll(() => bg(two)).toBe(roles.selected);
      expect(await two.evaluate((n) => getComputedStyle(n).color)).toBe(roles.selectedText);
      await expect(two.locator('[data-mark]')).toHaveText('✓ Ausgewählt');
      await expect(list.locator('[data-mark]')).toHaveCount(1);

      // Hover tints a row; the selection keeps its surface under the pointer.
      await one.hover();
      await expect.poll(() => bg(one)).toBe(roles.hover);
      await two.hover();
      await page.waitForTimeout(250);
      await expect.poll(() => bg(two)).toBe(roles.selected);
      await page.mouse.move(0, 0);

      // Keyboard: with Ctrl the focus moves without selecting (the list's own rule),
      // a 2 px ring; Space selects.
      const listbox = list.getByRole('listbox');
      await listbox.focus();
      await page.keyboard.press('Control+Home');
      await page.keyboard.press('Control+ArrowDown');
      await page.keyboard.press('Control+ArrowDown');
      const three = row(page, 'separated', 3);
      const ring = await three.evaluate((n) => {
        const w = window as unknown as W;
        const s = getComputedStyle(n);
        return {
          style: s.outlineStyle,
          width: s.outlineWidth,
          offset: s.outlineOffset,
          color: s.outlineColor,
          background: s.backgroundColor,
          vsRow: w.__contrast(s.outlineColor, s.backgroundColor),
        };
      });
      expect(ring).toMatchObject({ style: 'solid', width: '2px', offset: '-2px', background: roles.row });
      await expect(three).toHaveAttribute('aria-selected', 'false');
      await page.keyboard.press('Space');
      await expect(three).toHaveAttribute('aria-selected', 'true');
      await expect(two).toHaveAttribute('aria-selected', 'false');
      await expect.poll(() => bg(three)).toBe(roles.selected);
      const ringOnSelected = await three.evaluate((n) => {
        const w = window as unknown as W;
        const s = getComputedStyle(n);
        return { width: s.outlineWidth, background: s.backgroundColor, vsSelected: w.__contrast(s.outlineColor, s.backgroundColor) };
      });
      expect(ringOnSelected.background).toBe(roles.selected);
      expect(ringOnSelected.width).toBe('2px');
      if (preset) expect(ringOnSelected.vsSelected).toBeGreaterThanOrEqual(3);
      await expect(three.locator('[data-mark]')).toHaveCount(1);
      // Back to the fixture's start for the lists below.
      await two.click();

      const selectionContrast = await page.evaluate(
        ([selected, rowBg, text]) => {
          const w = window as unknown as W;
          return { selectedVsRow: w.__contrast(selected, rowBg), selectedText: w.__contrast(text, selected) };
        },
        [roles.selected, roles.row, roles.selectedText],
      );
      expect(selectionContrast.selectedText).toBeGreaterThanOrEqual(4.5);

      // A neutral card has the rows' tint; the row surface set on the list fixes it.
      const unset = await probe(page, 'card-unset').evaluate((el) => {
        const w = window as unknown as W;
        const card = el.closest('.coar-card')!;
        const item = el.querySelector('[data-key="1"]')!;
        return w.__contrast(getComputedStyle(item).backgroundColor, getComputedStyle(card).backgroundColor);
      });
      await probe(page, 'card').scrollIntoViewIfNeeded();
      const card = await probe(page, 'card').evaluate((el) => {
        const w = window as unknown as W;
        const cardBg = getComputedStyle(el.closest('.coar-card')!).backgroundColor;
        const a = el.querySelector('[data-key="1"]')!.getBoundingClientRect();
        const b = el.querySelector('[data-key="2"]')!.getBoundingClientRect();
        const joint = document.elementFromPoint(a.left + a.width / 2, (a.bottom + b.top) / 2)!;
        const row = getComputedStyle(el.querySelector('[data-key="1"]')!).backgroundColor;
        return { card: cardBg, row, rowVsCard: w.__contrast(row, cardBg), jointRole: joint.getAttribute('role'), jointSurface: w.__surface(joint) };
      });
      expect(unset).toBe(1);
      expect(card.row).toBe(roles.primary);
      expect(card.row).not.toBe(card.card);
      expect(card.jointRole).toBeNull();
      expect(card.jointSurface).toBe(card.card);
      await expect.poll(() => bg(row(page, 'card', 2))).toBe(roles.selected);

      // Dividers give way, unstyledItems wins, the grid ignores the opt-in.
      expect((await paint(probe(page, 'dividers'))).borderBottom).toBe('0px');
      const unstyled = await paint(probe(page, 'unstyled'));
      expect(unstyled).toMatchObject({ background: 'rgba(0, 0, 0, 0)', padding: '0px / 0px', radius: '0px' });
      const tile = (name: string) =>
        row(page, name, 1).evaluate((n) => {
          const s = getComputedStyle(n);
          return [s.backgroundColor, s.borderTopWidth, s.borderTopLeftRadius, s.paddingTop, s.outlineStyle].join(' ');
        });
      expect(await tile('grid')).toBe(await tile('grid-plain'));

      // gap stays the only spacing, 0 included.
      const zero = await paint(probe(page, 'gap0'));
      const eight = await paint(probe(page, 'gap8'));
      zero.joints.forEach((j, i) =>
        expect(j).toBeCloseTo(Math.ceil(zero.heights[i]) - zero.heights[i], 1),
      );
      eight.joints.forEach((j, i) =>
        expect(j).toBeCloseTo(8 + Math.ceil(eight.heights[i]) - eight.heights[i], 1),
      );

      // Multiple selection: each selected row has the selection surface.
      await expect.poll(() => bg(row(page, 'multi', 1))).toBe(roles.selected);
      await expect.poll(() => bg(row(page, 'multi', 3))).toBe(roles.selected);
      await expect.poll(() => bg(row(page, 'multi', 2))).toBe(roles.row);

      // A disabled list keeps the tint, no hover.
      const off = row(page, 'disabled', 1);
      await off.hover();
      await page.waitForTimeout(250);
      await expect.poll(() => bg(off)).toBe(roles.row);
      await page.mouse.move(0, 0);

      // Nested rows: tinted, indented per level, levels announced.
      const nested = await probe(page, 'nested').evaluate((el) =>
        Array.from(el.querySelectorAll<HTMLElement>('[role=option]')).map((n) => ({
          key: n.dataset.key,
          level: n.getAttribute('aria-level'),
          paddingLeft: parseFloat(getComputedStyle(n).paddingLeft),
          background: getComputedStyle(n).backgroundColor,
        })),
      );
      expect(nested.map((n) => n.key)).toEqual(['1', '11', '12', '121', '2']);
      expect(nested.map((n) => n.level)).toEqual(['1', '2', '2', '3', '1']);
      expect(nested[1].paddingLeft).toBeGreaterThan(nested[0].paddingLeft);
      expect(nested[3].paddingLeft).toBeGreaterThan(nested[2].paddingLeft);
      for (const n of nested.filter((x) => x.key !== '2')) expect(n.background).toBe(roles.row);

      // Group headings stay untinted.
      const heading = probe(page, 'grouped').getByText('Gerade', { exact: true }).first();
      expect(await heading.evaluate((n) => (window as unknown as W).__surface(n))).toBe(roles.page);
      await expect.poll(() => bg(row(page, 'grouped', 1))).toBe(roles.row);

      record(`data-list-separated-${preset ?? 'existing'}-${mode}`, {
        roles,
        separated: geo,
        ceilShare,
        plain,
        ring,
        ringOnSelected,
        selectionContrast,
        cardUnsetRowVsCard: unset,
        card,
        unstyled,
        zero,
        eight,
        nested,
      });
    });

/** What the outer opt-in could change on an element: surface, corners, padding, ring. */
const look = (el: Locator) =>
  el.evaluate((n) => {
    const st = getComputedStyle(n);
    return [st.backgroundColor, st.borderTopLeftRadius, st.borderTopWidth, st.borderBottomWidth + ' ' + st.borderBottomStyle, st.paddingTop, st.paddingBottom, st.outlineStyle, st.outlineWidth].join(' | ');
  });

test('mixed cases keep their own look: a list inside an item, a grid child level', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page, 'light', null);
  const result: Record<string, unknown> = {};

  // An older list inside an item of a separated list looks as inside a plain one.
  for (const side of ['sep', 'plain'] as const) {
    const host = probe(page, 'host-' + side);
    await host.scrollIntoViewIfNeeded();
    const inner = host.locator('[data-inner]');
    const innerBox = inner.getByRole('listbox');
    await innerBox.focus();
    await page.keyboard.press('Control+Home');
    const items = inner.getByRole('option');
    result['inner-' + side] = {
      classes: await inner.getAttribute('class'),
      first: await look(items.nth(0)),
      second: await look(items.nth(1)),
      joint: await inner.evaluate((box) => {
        const [a, b] = Array.from(box.querySelectorAll('[role=option]')).map((n) => n.getBoundingClientRect());
        return Math.round((b.top - a.bottom) * 100) / 100;
      }),
    };
  }
  const sep = result['inner-sep'] as { classes: string; first: string; second: string; joint: number };
  const plain = result['inner-plain'] as typeof sep;
  expect(sep.classes).not.toContain('coar-data-list--separated');
  expect(sep.first).toBe(plain.first); // focused item: same ring
  expect(sep.second).toBe(plain.second);
  expect(sep.joint).toBe(plain.joint);
  // The outer list's own row is separated.
  const outerRow = probe(page, 'host-sep').getByRole('option').first();
  expect(await outerRow.evaluate((n) => getComputedStyle(n).borderTopLeftRadius)).not.toBe('0px');

  // A grid child level: the tiles keep their look, gap and 1 px ring; only the list rows change.
  for (const side of ['sep', 'plain'] as const) {
    const box = probe(page, 'childgrid-' + side);
    await box.scrollIntoViewIfNeeded();
    await box.getByRole('listbox').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+ArrowDown');
    const tile = row(page, 'childgrid-' + side, 11);
    await expect.poll(() => tile.evaluate((n) => getComputedStyle(n).outlineStyle)).toBe('solid');
    result['grid-' + side] = {
      tile: await look(tile),
      neighbour: await look(row(page, 'childgrid-' + side, 12)),
      // Space from the band's tiles to the next top-level row.
      afterBand: await box.evaluate((el) => {
        const t = el.querySelector('[data-key="11"]')!.getBoundingClientRect();
        const next = el.querySelector('[data-key="2"]')!.getBoundingClientRect();
        return Math.round((next.top - t.bottom) * 100) / 100;
      }),
      parentRadius: await row(page, 'childgrid-' + side, 1).evaluate((n) => getComputedStyle(n).borderTopLeftRadius),
    };
  }
  const gSep = result['grid-sep'] as { tile: string; neighbour: string; afterBand: number; parentRadius: string };
  const gPlain = result['grid-plain'] as typeof gSep;
  expect(gSep.tile).toBe(gPlain.tile);
  expect(gSep.tile).toMatch(/solid \| 1px$/);
  expect(gSep.neighbour).toBe(gPlain.neighbour);
  expect(gSep.parentRadius).not.toBe(gPlain.parentRadius);
  record('data-list-separated-mixed', result);
  // The band's distance differs only by the joint of the opt-in's own list rows.
  record('data-list-separated-mixed-band', { sep: gSep.afterBand, plain: gPlain.afterBand });
});

test('dividers on the outer list: the inner list keeps what it had, separated rows show no line', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page, 'light', null);
  const edge = (el: Locator) =>
    el.evaluate((n) => {
      const st = getComputedStyle(n);
      return { radius: st.borderTopLeftRadius, bottom: st.borderBottomWidth + ' ' + st.borderBottomStyle, background: st.backgroundColor };
    });
  const result: Record<string, unknown> = {};
  for (const name of ['hostdiv-sep', 'hostdiv-plain', 'hostdiv-inner-sep']) {
    const host = probe(page, name);
    await host.scrollIntoViewIfNeeded();
    const inner = host.locator('[data-inner]').getByRole('option');
    // The outer list's own row (no selection there: role listitem), not the inner list's options.
    const outer = host.locator('[role=listitem]').first();
    result[name] = {
      outerRow: await edge(outer),
      inner: [await edge(inner.nth(0)), await edge(inner.nth(1))],
    };
  }
  type Edge = { radius: string; bottom: string; background: string };
  type Side = { outerRow: Edge; inner: Edge[] };
  const sep = result['hostdiv-sep'] as Side;
  const plain = result['hostdiv-plain'] as Side;
  const innerSep = result['hostdiv-inner-sep'] as Side;
  // An inner list without its own opt-in looks the same whether the outer list is separated or not.
  expect(sep.inner).toEqual(plain.inner);
  // The outer list's own rows: separated ones without a line, plain ones with it.
  expect(sep.outerRow.bottom).toBe('0px none');
  expect(sep.outerRow.radius).not.toBe('0px');
  expect(plain.outerRow.bottom).toBe('1px solid');
  // A separated inner list under an outer dividers list: no line, rounded rows.
  for (const row of innerSep.inner) {
    expect(row.bottom).toBe('0px none');
    expect(row.radius).not.toBe('0px');
  }
  record('data-list-separated-dividers-mixed', result);
});

test('switching separated drops measured heights: a later jump lands exactly', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page, 'light', null);
  const many = probe(page, 'many');
  const listbox = many.getByRole('listbox');
  const state = (key: number) =>
    many.evaluate((box, key) => {
      const v = box.querySelector<HTMLElement>('[role=listbox]')!;
      const vr = v.getBoundingClientRect();
      const el = box.querySelector(`[data-key="${key}"]`);
      const rects = Array.from(box.querySelectorAll('[role=option]')).map((n) => n.getBoundingClientRect());
      const r = el?.getBoundingClientRect();
      return {
        rendered: !!el,
        inView: !!r && r.top >= vr.top - 0.5 && r.bottom <= vr.bottom + 0.5,
        // Bottom of the row in content coordinates against the content height.
        bottomVsContent: r ? Math.round((v.scrollTop + r.bottom - vr.top - v.scrollHeight) * 10) / 10 : null,
        joints: rects.slice(1).map((x, i) => Math.round((x.top - rects[i].bottom) * 10) / 10),
      };
    }, key);
  const log: Record<string, unknown> = {};
  for (const [from, to] of [['on', 'off'], ['off', 'on']] as const) {
    // Measure the late rows in one presentation, leave them, switch, jump back.
    await listbox.focus();
    await page.keyboard.press('End');
    await expect.poll(async () => (await state(500)).inView).toBe(true);
    await page.keyboard.press('Home');
    await expect.poll(async () => (await state(1)).inView).toBe(true);
    expect((await state(500)).rendered).toBe(false);
    await page.locator('[data-separated-toggle]').click();
    await listbox.focus();
    await page.keyboard.press('End');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const end = await state(500);
    log[from + '->' + to] = end;
    expect(end.inView, JSON.stringify(end)).toBe(true);
    expect(Math.abs(end.bottomVsContent!), JSON.stringify(end)).toBeLessThanOrEqual(1);
    const expected = to === 'on' ? 4 : 0;
    for (const j of end.joints) expect(j).toBeGreaterThanOrEqual(expected - 0.01);
    for (const j of end.joints) expect(j).toBeLessThan(expected + 1);
  }
  record('data-list-separated-switch', log);
});

test('500 stable keys: search, empty list, density, size and layout switches', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page, 'light', null);
  const many = probe(page, 'many');
  const listbox = many.getByRole('listbox');
  const option = (key: number) => many.locator(`[data-key="${key}"]`);
  const inView = (key: number) =>
    many.evaluate((box, key) => {
      const v = box.querySelector('[role=listbox]')!.getBoundingClientRect();
      const el = box.querySelector(`[data-key="${key}"]`);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.top >= v.top - 0.5 && r.bottom <= v.bottom + 0.5;
    }, key);
  const log: Record<string, unknown> = {};

  await listbox.focus();
  await page.keyboard.press('End');
  await expect.poll(() => inView(500)).toBe(true);
  await expect(option(500)).toHaveAttribute('aria-selected', 'true');
  log.end = await paint(many);
  expect((log.end as { overlaps: boolean }).overlaps).toBe(false);
  // Variable heights: entries with a second line are taller, joints stay.
  const end = log.end as { heights: number[]; joints: number[] };
  expect(Math.max(...end.heights) - Math.min(...end.heights)).toBeGreaterThan(10);
  end.joints.forEach((j) => expect(j).toBeGreaterThanOrEqual(4 - 0.01));
  end.joints.forEach((j) => expect(j).toBeLessThan(5));

  // Search narrows, an empty result shows the empty text, clearing brings all back.
  const search = many.getByRole('searchbox').or(many.locator('input')).first();
  await search.fill('A-2900');
  await expect(many.getByRole('option')).toHaveCount(1);
  await expect(option(500)).toHaveAttribute('aria-selected', 'true');
  await search.fill('kein Auftrag');
  await expect(many).toContainText('Keine Treffer');
  await expect(many.getByRole('option')).toHaveCount(0);
  await search.fill('');
  await expect(many.getByRole('option').first()).toBeVisible();
  log.afterSearch = await paint(many);
  expect((log.afterSearch as { overlaps: boolean }).overlaps).toBe(false);

  // Density: padding follows, rows re-measure, no overlap; the marker stays on 500.
  await listbox.focus();
  await page.keyboard.press('End');
  await expect.poll(() => inView(500)).toBe(true);
  for (const expected of ['2px / 2px', '16px / 16px', '8px / 8px']) {
    await page.locator('[data-density]').click();
    await expect.poll(async () => (await paint(many)).padding).toBe(expected);
    const g = await paint(many);
    expect(g.overlaps).toBe(false);
    log['density ' + expected] = g;
  }
  await listbox.focus();
  await page.keyboard.press('End');
  await expect.poll(() => inView(500)).toBe(true);

  // Size: a narrower window wraps the second lines, rows re-measure without overlap.
  await page.setViewportSize({ width: 420, height: 900 });
  await page.waitForTimeout(300);
  log.narrow = await paint(many);
  expect((log.narrow as { overlaps: boolean }).overlaps).toBe(false);

  // Layout: the grid drops the rows' tint (tiles side by side), the list brings it back.
  await page.setViewportSize({ width: 1280, height: 900 });
  const rowRole = await many.evaluate((el) =>
    (window as unknown as W).__role(el, '--coar-background-neutral-secondary'),
  );
  const sideBySide = () =>
    many.evaluate((box) => {
      const [a, b] = Array.from(box.querySelectorAll('[role=option]')).map((n) => n.getBoundingClientRect());
      return !!a && !!b && Math.abs(a.top - b.top) < 1;
    });
  await listbox.focus();
  await page.keyboard.press('Home');
  await page.locator('[data-layout]').click();
  await expect.poll(sideBySide).toBe(true);
  await expect.poll(() => bg(option(2))).not.toBe(rowRole);
  await page.locator('[data-layout]').click();
  await expect.poll(sideBySide).toBe(false);
  await listbox.focus();
  await page.keyboard.press('Home');
  await expect.poll(() => inView(1)).toBe(true);
  await expect.poll(() => bg(option(2))).toBe(rowRole);
  log.back = await paint(many);
  expect((log.back as { overlaps: boolean }).overlaps).toBe(false);
  record('data-list-separated-500', log);
});

test('reorder by pointer keeps the rows and reports the move', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page, 'light', null);
  await probe(page, 'reorder').scrollIntoViewIfNeeded();
  const from = row(page, 'reorder', 1);
  const to = row(page, 'reorder', 3);
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++)
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + ((b.y + b.height * 0.75 - a.y - a.height / 2) * step) / 10);
  await page.mouse.up();
  await expect(page.locator('[data-last-reorder]')).toHaveAttribute('data-last-reorder', /"keys":\[1\]/);
  expect((await paint(probe(page, 'reorder'))).overlaps).toBe(false);
});

test.describe('touch @touch', () => {
  test.use({ hasTouch: true });
  test('a tap selects; the second sign follows @touch', async ({ page }) => {
    await mount(page, 'light', null);
    const three = row(page, 'separated', 3);
    await three.tap();
    await expect(three).toHaveAttribute('aria-selected', 'true');
    await expect(three.locator('[data-mark]')).toHaveCount(1);
    await expect(row(page, 'separated', 2).locator('[data-mark]')).toHaveCount(0);
    const roles = await probe(page, 'separated').evaluate((el) =>
      (window as unknown as W).__role(el, '--coar-background-accent-tertiary'),
    );
    await expect.poll(() => bg(three)).toBe(roles);
  });
});
