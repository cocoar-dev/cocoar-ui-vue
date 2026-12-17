import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

// Phase 1 of .alta/plans/2026-12-14-calm-workspace.md: one complete task in the
// surface review, as a table and as a multi-line list, in two colour worlds.
// Set SURFACE_EVIDENCE=<dir outside the repository> to keep the measurements and
// screenshots; they are attached to the test results either way.
//
// Expected values are written out here, not computed with the app's functions:
// 120 orders A-2401…A-2520, customer = index mod 5, status = index mod 3,
// amount = 49 € + (index × 217.25 €) mod 1,800 €. „verlag“ matches customers 0 and 2,
// „In Prüfung“ is status 1; sorted by amount, highest first.

const route = '/design-review/surfaces';
const evidence = process.env.SURFACE_EVIDENCE;
const accents = { teal: '#0e8275', graphite: '#b0501c' } as const;
type View = 'table' | 'list';
type Palette = keyof typeof accents;

const ids = [
  2483, 2516, 2408, 2441, 2498, 2423, 2456, 2513, 2438, 2471, 2453, 2486, 2411, 2468, 2501, 2426,
];
// Rank 15 of 16: outside the first window in both presentations.
const target = { id: 2501, number: 'A-2501', customer: 'Verlag Morgenrot' };
const criteria = { search: 'verlag', status: 'In Prüfung' };
const sortLabel = 'Betrag, höchster zuerst';
// Control sample of the design guide.
const ruler = { window: 348, line: 22, pad: 10, joint: 4, expected: 7 };

async function record(name: string, data: unknown) {
  const body = JSON.stringify(data, null, 2);
  await test.info().attach(name + '.json', { body, contentType: 'application/json' });
  if (evidence) {
    mkdirSync(evidence, { recursive: true });
    writeFileSync(join(evidence, name + '.json'), body);
  }
}
async function shot(page: Page, name: string) {
  if (evidence) await page.screenshot({ path: join(evidence, name + '.png'), fullPage: true });
}

// WCAG contrast of two CSS colours as the browser resolves them (oklch included).
const contrastHelper = `
window.__rgb = (color) => {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillStyle = color; g.fillRect(0, 0, 1, 1);
  return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
};
window.__contrast = (a, b) => {
  const lum = (rgb) => rgb.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(window.__rgb(a)), lum(window.__rgb(b))].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
};
window.__surface = (el) => {
  for (let node = el; node; node = node.parentElement) {
    const bg = getComputedStyle(node).backgroundColor;
    if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
  }
  return 'rgb(255, 255, 255)';
};`;
test.beforeEach(async ({ page }) => {
  await page.addInitScript(contrastHelper);
});

async function open(page: Page, query: string) {
  await page.goto(route + '?' + query);
  await expect(page.locator('[data-flow]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const stage = (page: Page) => page.locator('.flow-stage');
const flow = (page: Page) => page.locator('[data-flow]');
const scroller = (page: Page, view: View) =>
  view === 'table' ? page.locator('[data-window]') : flow(page).getByRole('listbox');
// Entries are only read while the list page is shown.
const entry = (page: Page, id: number) => flow(page).locator('[data-order="' + id + '"]');
const action = (page: Page, number: string) =>
  flow(page).getByRole('button', { name: number + ' bearbeiten' });
const detailHeading = (page: Page, number: string) =>
  flow(page).getByRole('heading', { name: number + ' bearbeiten' });

async function choose(page: Page, name: string, option: string) {
  await flow(page).getByRole('combobox', { name, exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await expect(flow(page).getByRole('combobox', { name, exact: true })).toContainText(option);
}

/** Scroll offsets of the window and position of an entry in it. */
async function placement(page: Page, view: View, id: number) {
  return scroller(page, view).evaluate((box, id) => {
    const window = box.getBoundingClientRect();
    const head = box.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    const row = box.querySelector('[data-order="' + id + '"]')?.getBoundingClientRect();
    return {
      scrollTop: box.scrollTop,
      scrollLeft: box.scrollLeft,
      offset: row ? Math.round((row.top - window.top) * 10) / 10 : null,
      inside: !!row && row.top >= window.top + head - 0.5 && row.bottom <= window.bottom + 0.5,
    };
  }, id);
}

/** Wait until focus and layout have settled, then read the placement. */
async function settled(page: Page, view: View, id: number) {
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  await page.waitForTimeout(150);
  return placement(page, view, id);
}

async function scrollTo(page: Page, view: View, id: number) {
  const box = scroller(page, view);
  await box.hover();
  for (let step = 0; step < 40 && !(await placement(page, view, id)).inside; step++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(30);
  }
  expect((await placement(page, view, id)).inside).toBe(true);
}

async function renderedIds(page: Page) {
  return flow(page)
    .locator('[data-order]')
    .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-order'))));
}

async function focusDescription(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return null;
    const style = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute('role'),
      label: el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40),
      outline: style.outlineStyle + ' ' + style.outlineWidth + ' ' + style.outlineColor,
      focusVisible: el.matches(':focus-visible'),
    };
  });
}

async function fits(page: Page) {
  for (const selector of ['main', '.review', '.flow-stage']) {
    expect(
      await page.locator(selector).evaluate((el) => el.scrollWidth - el.clientWidth),
      selector,
    ).toBeLessThanOrEqual(1);
  }
}

async function setFilters(page: Page) {
  await flow(page).getByRole('textbox', { name: 'Suchen' }).fill(criteria.search);
  await choose(page, 'Status', criteria.status);
  await choose(page, 'Sortierung', sortLabel);
  await expect(flow(page).locator('[data-count]')).toHaveText(ids.length + ' von 120');
}

async function switchWorld(page: Page, palette: Palette) {
  await page.getByLabel('Farbwelt').selectOption(palette);
  await expect(stage(page)).toHaveAttribute('data-palette', palette);
  await expect
    .poll(() =>
      stage(page).evaluate((el) => getComputedStyle(el).getPropertyValue('--coar-accent').trim()),
    )
    .toBe(accents[palette]);
}

async function switchView(page: Page, view: View) {
  await page
    .getByRole('button', { name: view === 'table' ? 'Tabelle' : 'Mehrzeilige Liste' })
    .click();
  await expect(flow(page)).toHaveAttribute('data-view', view);
}

async function surfaceColours(page: Page, id: number) {
  return entry(page, id).evaluate((el) => {
    // Table: the cell paints the row; list: the row of the list (role option) around the entry.
    const cell = el.tagName === 'TR' ? el.querySelector('td')! : (el.closest('[role=option]') ?? el);
    const style = getComputedStyle(cell);
    return { background: style.backgroundColor, color: style.color };
  });
}

/** Select the target after scrolling to it. */
async function selectTarget(page: Page, view: View) {
  if (view === 'table') {
    const pick = entry(page, target.id).getByRole('button', { name: target.number, exact: true });
    await pick.click();
    await expect(pick).toHaveAttribute('aria-pressed', 'true');
  } else {
    await entry(page, target.id).click();
    await expect(flow(page).getByRole('option', { selected: true })).toContainText(target.number);
  }
}

/** Focus is back on the trigger of the view, with the right marker. */
async function expectReturnFocus(page: Page, view: View, trigger: 'row' | 'list' | 'open') {
  if (view === 'table') await expect(action(page, target.number)).toBeFocused();
  else if (trigger === 'open')
    await expect(
      flow(page).getByRole('button', { name: 'Ausgewählten Auftrag bearbeiten' }),
    ).toBeFocused();
  else {
    await expect(flow(page).getByRole('listbox')).toBeFocused();
    await expect(entry(page, target.id)).toHaveClass(/focused/);
  }
  if (view === 'table')
    await expect(
      entry(page, target.id).getByRole('button', { name: target.number, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
  else await expect(entry(page, target.id)).toHaveClass(/selected/);
}

for (const view of ['table', 'list'] as const)
  for (const palette of ['teal', 'graphite'] as const)
    for (const mode of ['light', 'dark'] as const)
      test(`complete task · ${view} · ${palette} · ${mode}`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        const other: Palette = palette === 'teal' ? 'graphite' : 'teal';
        await open(page, `scene=flow&view=${view}&palette=${palette}&mode=${mode}`);
        await expect(stage(page)).toHaveAttribute('data-palette', palette);
        expect(
          await stage(page).evaluate((el) =>
            getComputedStyle(el).getPropertyValue('--coar-accent').trim(),
          ),
        ).toBe(accents[palette]);
        const page0 = await stage(page).evaluate((el) => getComputedStyle(el).backgroundColor);

        // Find: search, status filter and sort; the expected IDs in the expected order.
        await setFilters(page);
        const shown = await renderedIds(page);
        if (view === 'table') expect(shown).toEqual(ids);
        else expect(shown).toEqual(ids.slice(0, shown.length));
        const before = await placement(page, view, target.id);
        expect(before.inside).toBe(false);

        // Scroll with the wheel to an order outside the first window, select it.
        await scrollTo(page, view, target.id);
        const normal = await surfaceColours(page, target.id);
        await selectTarget(page, view);
        await page.mouse.move(0, 0);
        const selected = await surfaceColours(page, target.id);
        expect(selected.background).not.toBe(normal.background);
        const selectionContrast = await page.evaluate(
          ([a, b]) =>
            (window as unknown as { __contrast(a: string, b: string): number }).__contrast(a, b),
          [selected.background, normal.background],
        );
        const opened = await placement(page, view, target.id);

        // Open the detail page from the keyboard.
        if (view === 'table') await action(page, target.number).focus();
        await page.keyboard.press('Enter');
        const heading = detailHeading(page, target.number);
        await expect(heading).toBeFocused();
        await expect(
          flow(page).getByRole('complementary', { name: 'Auftragsschein' }),
        ).toContainText(target.customer);

        // Save with an invalid quantity: the page stays, the field is marked and focused.
        const quantity = flow(page).getByRole('textbox', { name: 'Menge' });
        await quantity.fill('0');
        await flow(page).getByRole('button', { name: 'Speichern' }).click();
        await expect(heading).toBeVisible();
        await expect(quantity).toHaveAttribute('aria-invalid', 'true');
        await expect(quantity).toBeFocused();
        // statusTrigger="click": focusing the field after the failed save opens nothing.
        await expect(
          flow(page).getByRole('button', { name: 'Show details for Menge' }),
        ).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.coar-popover-panel')).toHaveCount(0);
        const message = 'Die Menge muss zwischen 1 und 500 Stück liegen.';
        await expect(quantity).toHaveAccessibleDescription(new RegExp(message));
        // Is the message readable on screen without opening the status popover?
        // A visually hidden live-region copy (1 px, clipped) does not count.
        const errorNodes = await page.evaluate((message) => {
          const nodes = Array.from(document.querySelectorAll<HTMLElement>('body *')).filter(
            (el) => el.childElementCount === 0 && el.textContent?.trim() === message,
          );
          return nodes.map((el) => {
            const rect = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return {
              role: el.getAttribute('role'),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
              clipped: style.clipPath !== 'none' || style.clip !== 'auto',
              readable: rect.width > 2 && rect.height > 2 && style.visibility !== 'hidden',
            };
          });
        }, message);
        await shot(page, `flow-${view}-${palette}-${mode}-error`);

        // Change colour world and scheme: the draft and its error stay.
        await switchWorld(page, other);
        await page.getByRole('switch', { name: 'Dunkel' }).click({ force: true });
        await expect(quantity).toHaveValue(/^0/);
        await expect(quantity).toHaveAttribute('aria-invalid', 'true');
        const switched = await stage(page).evaluate((el) => getComputedStyle(el).backgroundColor);
        await switchWorld(page, palette);
        await page.getByRole('switch', { name: 'Dunkel' }).click({ force: true });
        await expect(page).toHaveURL(new RegExp('mode=' + mode));
        await expect(heading).toBeVisible();

        // Correct and save from the keyboard: back on the list, on the same pixel.
        await quantity.fill('120');
        await quantity.press('Tab');
        await expect(quantity).not.toHaveAttribute('aria-invalid', 'true');
        await flow(page).getByRole('button', { name: 'Speichern' }).focus();
        await page.keyboard.press('Enter');
        await expect(flow(page).getByRole('status')).toHaveText(target.number + ' gespeichert.');
        await expectReturnFocus(page, view, view === 'table' ? 'row' : 'list');
        const afterReturn = await settled(page, view, target.id);
        expect(afterReturn).toEqual(opened);
        const focus = await focusDescription(page);
        expect(focus?.focusVisible).toBe(true);
        await expect(flow(page).getByRole('textbox', { name: 'Suchen' })).toHaveValue(
          criteria.search,
        );
        await expect(flow(page).getByRole('combobox', { name: 'Status' })).toContainText(
          criteria.status,
        );
        await expect(flow(page).getByRole('combobox', { name: 'Sortierung' })).toContainText(
          sortLabel,
        );
        await expect(flow(page).locator('[data-count]')).toHaveText(ids.length + ' von 120');
        await expect(entry(page, target.id)).toContainText('120 Stk.');
        await shot(page, `flow-${view}-${palette}-${mode}-return`);

        // Same IDs in the other presentation; selection and filters stay.
        const otherView: View = view === 'table' ? 'list' : 'table';
        await switchView(page, otherView);
        await expect
          .poll(async () => (await placement(page, otherView, target.id)).inside)
          .toBe(true);
        if (otherView === 'table') expect(await renderedIds(page)).toEqual(ids);
        await expect(flow(page).locator('[data-count]')).toHaveText(ids.length + ' von 120');
        await fits(page);

        await record(`flow-${view}-${palette}-${mode}`, {
          url: route + `?scene=flow&view=${view}&palette=${palette}&mode=${mode}`,
          viewport: '1440x1000',
          criteria: { ...criteria, sort: sortLabel },
          matches: ids.length,
          target: { ...target, rank: ids.indexOf(target.id) + 1 },
          initiallyInside: before.inside,
          beforeOpen: opened,
          afterReturn,
          focusAfterReturn: focus,
          errorMessageNodes: errorNodes,
          colours: { page: page0, pageOtherWorld: switched, row: normal, selected },
          selectedVersusRowContrast: selectionContrast,
        });
      });

// Cancel must land on the same pixel as save, for each trigger.
for (const [view, trigger] of [
  ['table', 'row'],
  ['list', 'list'],
  ['list', 'open'],
] as const)
  test(`cancel returns to the same pixel · ${view} · ${trigger}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await open(page, `scene=flow&view=${view}&palette=teal&mode=dark`);
    await setFilters(page);
    await scrollTo(page, view, target.id);
    await selectTarget(page, view);
    const opened = await placement(page, view, target.id);
    const openButton = flow(page).getByRole('button', { name: 'Ausgewählten Auftrag bearbeiten' });
    if (trigger === 'row') {
      await action(page, target.number).focus();
      await page.keyboard.press('Enter');
    } else if (trigger === 'list') await page.keyboard.press('Enter');
    else {
      await openButton.focus();
      await page.keyboard.press('Enter');
    }
    const quantity = flow(page).getByRole('textbox', { name: 'Menge' });
    const stored = await quantity.inputValue();
    await quantity.fill('7');
    await flow(page).getByRole('button', { name: 'Abbrechen' }).focus();
    await page.keyboard.press('Enter');
    await expectReturnFocus(page, view, trigger);
    const returned = await settled(page, view, target.id);
    expect(returned).toEqual(opened);
    expect((await focusDescription(page))?.focusVisible).toBe(true);
    // The draft was discarded.
    if (trigger === 'open') await openButton.click();
    else if (view === 'table') await action(page, target.number).click();
    else await entry(page, target.id).dblclick();
    await expect(quantity).toHaveValue(stored);
    await record(`cancel-${view}-${trigger}`, { opened, returned });
  });

test('after a mouse click the returned focus has no visible ring', async ({ page }) => {
  await open(page, 'scene=flow&view=list&palette=teal&mode=light');
  await entry(page, 2403).click();
  const button = flow(page).getByRole('button', { name: 'Ausgewählten Auftrag bearbeiten' });
  await button.click();
  await flow(page).getByRole('button', { name: 'Abbrechen' }).click();
  await expect(button).toBeFocused();
  const focus = await focusDescription(page);
  expect(focus?.focusVisible).toBe(false);
  await record('cancel-mouse-focus', focus);
});

test('table at 390 px: tab to the action, open, return with both scroll offsets', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'scene=flow&view=table&palette=graphite&mode=light');
  await setFilters(page);
  await scrollTo(page, 'table', target.id);
  const pick = entry(page, target.id).getByRole('button', { name: target.number, exact: true });
  await pick.focus();
  await page.keyboard.press('Space');
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  // Tab through the row: the browser scrolls the window sideways to the action.
  for (let i = 0; i < 6; i++) {
    if (await action(page, target.number).evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(action(page, target.number)).toBeFocused();
  const opened = await settled(page, 'table', target.id);
  expect(opened.scrollLeft).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await expect(detailHeading(page, target.number)).toBeFocused();
  await flow(page).getByRole('button', { name: 'Abbrechen' }).focus();
  await page.keyboard.press('Enter');
  await expectReturnFocus(page, 'table', 'row');
  const returned = await settled(page, 'table', target.id);
  expect(returned).toEqual(opened);
  const horizontal = await action(page, target.number).evaluate((el) => {
    const box = el.closest('[data-window]')!.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    return { left: rect.left - box.left, right: box.right - rect.right };
  });
  expect(horizontal.left).toBeGreaterThanOrEqual(0);
  expect(horizontal.right).toBeGreaterThanOrEqual(0);
  await fits(page);
  await shot(page, 'table-390-return');
  await record('table-390-return', { opened, returned, horizontal });
});

test('view changed while editing: table → list returns to the opened ID in the list', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'scene=flow&view=table&palette=teal&mode=light');
  await setFilters(page);
  await scrollTo(page, 'table', target.id);
  // Open with Tab/Enter from the selection button of the row.
  const pick = entry(page, target.id).getByRole('button', { name: target.number, exact: true });
  await pick.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(action(page, target.number)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(detailHeading(page, target.number)).toBeFocused();
  await switchView(page, 'list');
  await expect(detailHeading(page, target.number)).toBeVisible();
  await flow(page).getByRole('textbox', { name: 'Menge' }).fill('33');
  await flow(page).getByRole('button', { name: 'Speichern' }).focus();
  await page.keyboard.press('Enter');
  await expectReturnFocus(page, 'list', 'row');
  const returned = await settled(page, 'list', target.id);
  expect(returned.inside).toBe(true);
  await expect(flow(page).getByRole('option', { selected: true })).toContainText(target.number);
  await expect(entry(page, target.id)).toContainText('33 Stk.');
  await record('switch-table-to-list', { returned });
});

test('view changed while editing at 390 px: list → table reveals the action', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'scene=flow&view=list&palette=graphite&mode=dark');
  await setFilters(page);
  await scrollTo(page, 'list', target.id);
  await selectTarget(page, 'list');
  const openButton = flow(page).getByRole('button', { name: 'Ausgewählten Auftrag bearbeiten' });
  await openButton.focus();
  await page.keyboard.press('Enter');
  await expect(detailHeading(page, target.number)).toBeFocused();
  await switchView(page, 'table');
  await flow(page).getByRole('button', { name: 'Abbrechen' }).focus();
  await page.keyboard.press('Enter');
  // The list's open button does not exist in the table: focus goes to the row action.
  await expectReturnFocus(page, 'table', 'open');
  const returned = await settled(page, 'table', target.id);
  expect(returned.inside).toBe(true);
  const horizontal = await action(page, target.number).evaluate((el) => {
    const box = el.closest('[data-window]')!.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    return { left: rect.left - box.left, right: box.right - rect.right };
  });
  expect(horizontal.left).toBeGreaterThanOrEqual(0);
  expect(horizontal.right).toBeGreaterThanOrEqual(0);
  await fits(page);
  await record('switch-list-to-table-390', { returned, horizontal });
});

test('switching table → list in the overview: first Tab marks the selected order, Enter opens it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'scene=flow&view=table&palette=teal&mode=light');
  await setFilters(page);
  await scrollTo(page, 'table', target.id);
  const pick = entry(page, target.id).getByRole('button', { name: target.number, exact: true });
  await pick.focus();
  await page.keyboard.press('Space');
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  // Switch with the keyboard; focus stays on the switch.
  const toggle = page.getByRole('button', { name: 'Mehrzeilige Liste' });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(flow(page)).toHaveAttribute('data-view', 'list');
  await expect(toggle).toBeFocused();
  // Tab forward until the list has the focus: the marker is on the selection.
  const listbox = flow(page).getByRole('listbox');
  for (let i = 0; i < 20; i++) {
    if (await listbox.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(listbox).toBeFocused();
  await expect(entry(page, target.id)).toHaveClass(/focused/);
  await expect(entry(page, target.id)).toHaveClass(/selected/);
  const marked = await placement(page, 'list', target.id);
  expect(marked.inside).toBe(true);
  await page.keyboard.press('Enter');
  await expect(detailHeading(page, target.number)).toBeFocused();
  await record('switch-overview-table-to-list', marked);
});

test('double switch while editing at 390 px: table → list → table keeps the table where it was', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'scene=flow&view=table&palette=graphite&mode=light');
  await setFilters(page);
  await scrollTo(page, 'table', target.id);
  const pick = entry(page, target.id).getByRole('button', { name: target.number, exact: true });
  await pick.focus();
  await page.keyboard.press('Space');
  for (let i = 0; i < 6; i++) {
    if (await action(page, target.number).evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(action(page, target.number)).toBeFocused();
  const opened = await settled(page, 'table', target.id);
  expect(opened.scrollLeft).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await expect(detailHeading(page, target.number)).toBeFocused();
  await switchView(page, 'list');
  await switchView(page, 'table');
  await flow(page).getByRole('button', { name: 'Abbrechen' }).focus();
  await page.keyboard.press('Enter');
  await expectReturnFocus(page, 'table', 'row');
  const returned = await settled(page, 'table', target.id);
  expect(returned).toEqual(opened);
  const horizontal = await action(page, target.number).evaluate((el) => {
    const box = el.closest('[data-window]')!.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    return { left: rect.left - box.left, right: box.right - rect.right };
  });
  expect(horizontal.left).toBeGreaterThanOrEqual(0);
  expect(horizontal.right).toBeGreaterThanOrEqual(0);
  await record('double-switch-table-390', { opened, returned, horizontal });
});

test('double switch while editing: list → table → list keeps the list where it was', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 'scene=flow&view=list&palette=teal&mode=dark');
  await setFilters(page);
  await scrollTo(page, 'list', target.id);
  await selectTarget(page, 'list');
  const opened = await placement(page, 'list', target.id);
  await page.keyboard.press('Enter');
  await expect(detailHeading(page, target.number)).toBeFocused();
  await switchView(page, 'table');
  await switchView(page, 'list');
  await flow(page).getByRole('textbox', { name: 'Menge' }).fill('44');
  await flow(page).getByRole('button', { name: 'Speichern' }).focus();
  await page.keyboard.press('Enter');
  await expectReturnFocus(page, 'list', 'list');
  const returned = await settled(page, 'list', target.id);
  expect(returned).toEqual(opened);
  await expect(entry(page, target.id)).toContainText('44 Stk.');
  await record('double-switch-list', { opened, returned });
});

for (const view of ['table', 'list'] as const)
  test(`an order that leaves the filter on save focuses the heading · ${view}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await open(page, `scene=flow&view=${view}&palette=graphite&mode=dark`);
    await setFilters(page);
    await scrollTo(page, view, target.id);
    await selectTarget(page, view);
    if (view === 'table') await action(page, target.number).focus();
    await page.keyboard.press('Enter');
    await choose(page, 'Status', 'Versandbereit');
    await flow(page).getByRole('button', { name: 'Speichern' }).click();
    await expect(flow(page).getByRole('status')).toHaveText(target.number + ' gespeichert.');
    await expect(flow(page).getByRole('heading', { name: 'Druckaufträge' })).toBeFocused();
    await expect(entry(page, target.id)).toHaveCount(0);
    await expect(flow(page).locator('[data-count]')).toHaveText(ids.length - 1 + ' von 120');
    // No neighbour was selected by accident.
    if (view === 'table') await expect(flow(page).locator('[aria-pressed=true]')).toHaveCount(0);
    else {
      await expect(flow(page).getByRole('option', { selected: true })).toHaveCount(0);
      await expect(
        flow(page).getByRole('button', { name: 'Ausgewählten Auftrag bearbeiten' }),
      ).toBeDisabled();
    }
  });

test('overlay of the second colour world: measured variables', async ({ page }) => {
  await open(page, 'scene=flow&view=table&palette=graphite&mode=dark');
  await flow(page).getByRole('combobox', { name: 'Status', exact: true }).click();
  const host = page.locator('.coar-overlay-host');
  await expect(host).toHaveClass(/dark-mode/);
  const read = (el: Element, n: string) => getComputedStyle(el).getPropertyValue(n).trim();
  const names = ['--coar-background-neutral-primary', '--coar-accent'];
  const values: Record<string, { stage: string; overlay: string }> = {};
  for (const name of names)
    values[name] = {
      stage: await stage(page).evaluate(read, name),
      overlay: await host.evaluate(read, name),
    };
  for (const name of names) expect(values[name].overlay).toBe(values[name].stage);
  await page.keyboard.press('Escape');
  await record('overlay-graphite-dark', values);
});

test('reset clears only the model of the open task', async ({ page }) => {
  await open(page, 'scene=flow&view=table&palette=teal&mode=light');
  const nav = (name: string) => page.getByRole('link', { name, exact: true });
  const reset = page.getByRole('button', { name: 'Daten zurücksetzen' });
  const saveQuantity = async (value: string) => {
    await action(page, 'A-2401').click();
    await flow(page).getByRole('textbox', { name: 'Menge' }).fill(value);
    await flow(page).getByRole('button', { name: 'Speichern' }).click();
    await expect(entry(page, 2401)).toContainText(value + ' Stk.');
  };
  // Settings note, then a saved value in the workflow; reset in the workflow.
  await nav('Einstellungen').click();
  const note = page.getByRole('textbox', { name: 'Notiz' });
  await note.fill('Notiz bleibt');
  await nav('Arbeitsablauf').click();
  await saveQuantity('77');
  await reset.click();
  await expect(entry(page, 2401)).toContainText('20 Stk.');
  await nav('Einstellungen').click();
  await expect(note).toHaveValue('Notiz bleibt');
  // And the other way round: reset in the settings keeps the saved value.
  await nav('Arbeitsablauf').click();
  await saveQuantity('78');
  await nav('Einstellungen').click();
  await reset.click();
  await expect(note).not.toHaveValue('Notiz bleibt');
  await nav('Arbeitsablauf').click();
  await expect(entry(page, 2401)).toContainText('78 Stk.');
});

// Focus rings against the colours that actually touch them.
type Ring = Record<string, string | number | boolean>;
async function ring(page: Page, locator: Locator, neighbours: Record<string, string>) {
  return locator.evaluate((el, neighbours) => {
    const w = window as unknown as {
      __contrast(a: string, b: string): number;
      __surface(el: Element | null): string;
    };
    const style = getComputedStyle(el);
    const result: Ring = {
      focusVisible: el.matches(':focus-visible'),
      ring: style.outlineColor,
      width: style.outlineWidth,
      offset: style.outlineOffset,
    };
    for (const [name, selector] of Object.entries(neighbours)) {
      const node =
        selector === 'self'
          ? el
          : selector === 'outside'
            ? el.parentElement
            : el.ownerDocument.querySelector(selector);
      const colour = w.__surface(node);
      result[name] = colour;
      result[name + 'Contrast'] = w.__contrast(style.outlineColor, colour);
    }
    return result;
  }, neighbours);
}
const expectRing = (measured: Ring, keys: string[]) => {
  expect(measured.focusVisible).toBe(true);
  for (const key of keys)
    expect(measured[key + 'Contrast'], key + ' ' + JSON.stringify(measured)).toBeGreaterThanOrEqual(
      3,
    );
};

for (const palette of ['teal', 'graphite'] as const)
  for (const mode of ['light', 'dark'] as const)
    test(`focus rings keep 3:1 against their neighbours · ${palette} · ${mode}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      const log: Record<string, Ring> = {};
      // List: frame of the listbox, ring of an unselected and of a selected entry.
      await open(page, `scene=flow&view=list&palette=${palette}&mode=${mode}`);
      await flow(page).getByRole('combobox', { name: 'Sortierung' }).focus();
      await page.keyboard.press('Tab');
      const listbox = flow(page).getByRole('listbox');
      await expect(listbox).toBeFocused();
      // The frame lies on the page surface outside and on the row tint inside.
      log.listFrame = await ring(page, listbox, {
        outside: 'outside',
        row: '[data-order="2401"]',
      });
      expectRing(log.listFrame, ['outside', 'row']);
      // A focused, unselected entry: ring inside its row on the tint, gap outside.
      // The list draws the ring on the row (role option) around the entry.
      const rowOf = (locator: Locator) => locator.locator('xpath=ancestor::*[@role="option"][1]');
      const first = entry(page, 2401);
      await expect(first).toHaveClass(/focused/);
      log.entryRing = await ring(page, rowOf(first), { tint: 'self', gap: '[data-flow]' });
      log.entryRing.focusVisible = true; // the entry is not the focused element; its marker is
      expectRing(log.entryRing, ['tint', 'gap']);
      await page.keyboard.press('ArrowDown');
      const second = entry(page, 2402);
      await expect(second).toHaveClass(/selected/);
      await expect(second).toHaveClass(/focused/);
      log.selectedEntryRing = await ring(page, rowOf(second), {
        selected: 'self',
        gap: '[data-flow]',
      });
      log.selectedEntryRing.focusVisible = true;
      expectRing(log.selectedEntryRing, ['selected', 'gap']);

      // Table: window, selection button and row action on a selected row.
      await switchView(page, 'table');
      await flow(page).getByRole('combobox', { name: 'Sortierung' }).focus();
      await page.keyboard.press('Tab');
      const window = page.locator('[data-window]');
      await expect(window).toBeFocused();
      log.tableWindow = await ring(page, window, { outside: 'outside' });
      expectRing(log.tableWindow, ['outside']);
      await page.keyboard.press('Tab');
      const pick = entry(page, 2401).getByRole('button', { name: 'A-2401', exact: true });
      await expect(pick).toBeFocused();
      await page.keyboard.press('Space');
      log.pick = await ring(page, pick, { selected: '[data-order="2401"] td' });
      expectRing(log.pick, ['selected']);
      await page.keyboard.press('Tab');
      const rowAction = action(page, 'A-2401');
      await expect(rowAction).toBeFocused();
      // The ring sits 2 px outside the button, on the selected cell.
      log.rowAction = await ring(page, rowAction, {
        selected: '[data-order="2401"] td:last-child',
        button: 'self',
      });
      expectRing(log.rowAction, ['selected']);
      await record(`focus-rings-${palette}-${mode}`, log);
    });

test.describe('touch return @touch', () => {
  test.use({ hasTouch: true });
  for (const view of ['table', 'list'] as const)
    test(`tap open and cancel keeps both offsets · ${view} @touch`, async ({ page }) => {
      await open(page, `scene=flow&view=${view}&palette=teal&mode=dark`);
      await setFilters(page);
      // Scroll the window itself (no wheel on mobile WebKit).
      const box = scroller(page, view);
      for (let step = 0; step < 40 && !(await placement(page, view, target.id)).inside; step++) {
        await box.evaluate((el) => el.scrollBy(0, 90));
        await page.waitForTimeout(40);
      }
      expect((await placement(page, view, target.id)).inside).toBe(true);
      if (view === 'table') {
        await entry(page, target.id)
          .getByRole('button', { name: target.number, exact: true })
          .tap();
        await action(page, target.number).scrollIntoViewIfNeeded();
      } else await entry(page, target.id).tap();
      const opened = await settled(page, view, target.id);
      const openButton = flow(page).getByRole('button', {
        name: 'Ausgewählten Auftrag bearbeiten',
      });
      if (view === 'table') await action(page, target.number).tap();
      else await openButton.tap();
      await expect(detailHeading(page, target.number)).toBeVisible();
      await flow(page).getByRole('button', { name: 'Abbrechen' }).tap();
      await expectReturnFocus(page, view, view === 'table' ? 'row' : 'open');
      const returned = await settled(page, view, target.id);
      expect(returned).toEqual(opened);
      await fits(page);
      await record(`touch-${view}-${test.info().project.name}`, { opened, returned });
    });
});

const viewports = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'laptop', width: 1280, height: 720 },
  { name: 'split', width: 720, height: 1000 },
  { name: 'tablet', width: 800, height: 900 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'narrow', width: 320, height: 640 },
];

async function geometry(page: Page, view: View) {
  return scroller(page, view).evaluate((box) => {
    const window = box.getBoundingClientRect();
    const head = box.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    const entries = Array.from(box.querySelectorAll<HTMLElement>('[data-entry]'));
    // The row box: the table row, or the list's row (role option) around the entry.
    const rowOf = (el: HTMLElement) => (el.tagName === 'TR' ? el : (el.closest<HTMLElement>('[role=option]') ?? el));
    const rects = entries.map((el) => rowOf(el).getBoundingClientRect());
    const first = entries[0];
    const cell = first.tagName === 'TR' ? first.querySelector('td')! : rowOf(first);
    const style = getComputedStyle(cell);
    const range = document.createRange();
    let wraps = 0;
    for (const el of entries) {
      range.selectNodeContents(el.querySelector('[data-label]')!);
      wraps += Math.max(0, range.getClientRects().length - 1);
    }
    return {
      width: Math.round(window.width),
      height: Math.round(window.height),
      header: Math.round(head),
      paddingBlock: style.paddingTop + ' / ' + style.paddingBottom,
      lineHeight: style.lineHeight,
      fontSize: style.fontSize,
      rowHeight: Math.round(rects[0].height * 10) / 10,
      joint: Math.round((rects[1].top - rects[0].bottom) * 10) / 10,
      visible: rects.filter(
        (r) => r.top >= window.top + head - 0.5 && r.bottom <= window.bottom + 0.5,
      ).length,
      wraps,
      horizontalScroll: box.scrollWidth > box.clientWidth + 1,
    };
  });
}

async function rulerGeometry(probe: Locator) {
  return probe.evaluate((box, window) => {
    const entries = Array.from(box.querySelectorAll<HTMLElement>('[data-entry]'));
    const rects = entries.map((el) => el.getBoundingClientRect());
    const cell = entries[0].tagName === 'TR' ? entries[0].querySelector('td')! : entries[0];
    const style = getComputedStyle(cell);
    const top = rects[0].top;
    const scroll = box.querySelector('.scroll');
    return {
      rows: entries.length,
      rowHeight: Math.round(rects[0].height * 10) / 10,
      joint: Math.round((rects[1].top - rects[0].bottom) * 10) / 10,
      lineHeight: style.lineHeight,
      padding: style.paddingTop + ' / ' + style.paddingBottom,
      complete: rects.filter((r) => r.bottom <= top + window + 0.5).length,
      wraps: entries.filter((el) => el.getBoundingClientRect().height > rects[0].height + 0.5)
        .length,
      // Single-line is not complete: count texts cut off with an ellipsis.
      truncated: entries.filter((el) => {
        const text = el.querySelector<HTMLElement>('[data-label]')!;
        return text.scrollWidth > text.clientWidth + 1;
      }).length,
      horizontalScroll: scroll ? scroll.scrollWidth > scroll.clientWidth + 1 : false,
    };
  }, ruler.window);
}

test('reference measurements across widths, both presentations and the 348 px control', async ({
  page,
}) => {
  const log = [];
  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const view of ['table', 'list'] as const) {
      await open(page, `scene=flow&view=${view}&palette=teal&mode=light&probe=ruler`);
      const surface = await geometry(page, view);
      // Keyboard focus reaches the first row action / the list and stays visible.
      if (view === 'table') {
        await page.locator('[data-window]').focus();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
      } else {
        await flow(page).getByRole('listbox').focus();
        await page.keyboard.press('ArrowDown');
      }
      const focus = await focusDescription(page);
      const control = {
        table: await rulerGeometry(page.locator('[data-ruler-probe=table]')),
        list: await rulerGeometry(page.locator('[data-ruler-probe=list]')),
      };
      for (const probe of [control.table, control.list]) {
        expect(probe).toMatchObject({
          rows: 10,
          rowHeight: ruler.line + 2 * ruler.pad,
          joint: ruler.joint,
          lineHeight: ruler.line + 'px',
          padding: ruler.pad + 'px / ' + ruler.pad + 'px',
          complete: ruler.expected,
          wraps: 0,
        });
      }
      // The table keeps every text whole and scrolls sideways instead.
      expect(control.table.truncated).toBe(0);
      await expect(page.locator('[data-ruler-count=table]')).toHaveText(String(ruler.expected));
      await expect(page.locator('[data-ruler-count=list]')).toHaveText(String(ruler.expected));
      log.push({
        viewport: `${viewport.width}x${viewport.height}`,
        name: viewport.name,
        view,
        surface,
        focus,
        control,
      });
      expect(Math.abs(surface.joint - 4), JSON.stringify(surface)).toBeLessThanOrEqual(0.5);
      await fits(page);
      if (viewport.width <= 390) await shot(page, `measure-${viewport.name}-${view}`);
    }
  }
  await record('measurements', {
    url: route + '?scene=flow&view=<table|list>&palette=teal&mode=light&probe=ruler',
    log,
  });
});

test('the existing comparison variants stay reachable from the workflow', async ({ page }) => {
  await open(page, 'scene=flow&view=list&palette=graphite');
  await page.getByRole('link', { name: 'Tabellenzeilen' }).click();
  await expect(page.locator('.variants')).toBeVisible();
  await expect(page).not.toHaveURL(/view=|palette=/);
  await page.getByRole('button', { name: 'Separated · J', exact: true }).click();
  await expect(page.locator('[data-side=current] table')).toHaveCSS('border-collapse', 'separate');
  await page.getByRole('link', { name: 'Arbeitsablauf' }).click();
  await expect(flow(page)).toHaveAttribute('data-view', 'table');
  await expect(page.locator('.variants')).toHaveCount(0);
});
