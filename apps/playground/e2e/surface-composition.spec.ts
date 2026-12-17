import { expect, test, type Page } from '@playwright/test';

const route = '/design-review/surfaces';
const variants = [
  ['Classic · A', false, false],
  ['Separated · J', true, false],
  ['Inset · K', false, true],
  ['Combined', true, true],
] as const;
const scenes = ['metrics', 'table', 'cards', 'settings'] as const;
const current = (page: Page) => page.locator('[data-side=current]');
const sample = (page: Page) => current(page).locator('[data-scene]');

async function open(page: Page, query: string) {
  await page.goto(route + '?' + query);
  await expect(page.locator('[data-measure=current]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function fits(page: Page) {
  for (const selector of ['main', '.review', '[data-side=current]']) {
    expect(
      await page.locator(selector).evaluate((el) => el.scrollWidth - el.clientWidth),
      selector,
    ).toBeLessThanOrEqual(1);
  }
}

async function geometry(page: Page) {
  return sample(page).evaluate((el) => {
    const label = el.querySelector('[data-label]')!;
    const style = getComputedStyle(label);
    const entries = Array.from(el.querySelectorAll('[data-entry]'));
    const rect = entries[0].getBoundingClientRect();
    const next = entries.find((entry) => entry.getBoundingClientRect().top > rect.top + 1)!;
    return {
      font: [style.fontFamily, style.fontSize, style.lineHeight],
      width: el.getBoundingClientRect().width,
      columns: entries.filter((entry) => entry.getBoundingClientRect().top === rect.top).length,
      content: entries.slice(0, 5).map((entry) => entry.textContent),
      gap: next.getBoundingClientRect().top - rect.bottom,
      padding: getComputedStyle(el.querySelector('.group')!).paddingLeft,
    };
  });
}

test.describe('surface comparison', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  for (const mode of ['light', 'dark'])
    for (const scene of scenes) {
      test(scene + ' · ' + mode, async ({ page }) => {
        await open(page, 'scene=' + scene + '&mode=' + mode);
        const base = await geometry(page);
        if (scene === 'metrics') {
          expect(base.columns).toBe(4);
          await expect(current(page).locator('dd')).toHaveText([
            '160 kg',
            '48 kg',
            '112 kg',
            '1',
            '0 kg',
            '– nicht erfasst',
            '2',
            '3',
          ]);
          await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30');
        }
        for (const [title, separated, inset] of variants) {
          const button = page.getByRole('button', { name: title, exact: true });
          await button.click();
          await expect(button).toHaveAttribute('aria-pressed', 'true');
          await expect(page.getByRole('switch', { name: 'Einträge trennen' })).toBeChecked({
            checked: separated,
          });
          await expect(page.getByRole('switch', { name: 'Gruppe einfassen' })).toBeChecked({
            checked: inset,
          });
          const now = await geometry(page);
          expect(now).toMatchObject({
            font: base.font,
            width: base.width,
            columns: base.columns,
            content: base.content,
            padding: inset ? '4px' : '0px',
          });
          if (scene !== 'cards') expect(now.gap).toBeCloseTo(separated ? 2 : 0, 0);
          await expect(page.locator('[data-measure=current]')).toContainText(title);
          await fits(page);
        }
      });
    }
});

const probe = (page: Page) => page.getByRole('combobox', { name: 'Bausteinprobe' });
const production = [
  '160 kg Gleich wie gestern',
  '48 kg 6 kg mehr als gestern',
  '112 kg 6 kg weniger als gestern',
];

test('single reading: independent definition, zero, missing and incomparable values', async ({
  page,
}) => {
  await open(page, 'scene=metrics&probe=single&split=true&separated=1&inset=1');
  const pane = current(page);
  await expect(page.locator('[data-side=classic], .variants, .group, .probe-card')).toHaveCount(0);
  await expect(page.getByText('Classic daneben')).toHaveCount(0);
  await expect(pane.locator('dl')).toHaveCount(1);
  await expect(pane.locator('dt')).toHaveText('Geröstet');
  await expect(pane.locator('dd')).toHaveText(production[1]);
  await expect(pane.getByRole('progressbar')).toHaveCount(0);
  const item = page.getByRole('combobox', { name: 'Kennzahl', exact: true });
  for (const [id, label, text] of [
    ['waste', 'Ausschuss', '0 kg Gleich wie gestern'],
    ['moisture', 'Restfeuchte', '– nicht erfasst'],
    ['batch', 'Chargengewicht', '12,5 kg 0,5 kg mehr als gestern'],
    ['approvals', 'Freigaben', '1'],
    ['packed', 'Verpackt', '36 kg'],
    ['deviations', 'Röstungen mit abweichender Temperaturkurve', '2 2 mehr als gestern'],
  ]) {
    await item.selectOption(id);
    await expect(pane.locator('dt')).toHaveText(label);
    await expect(pane.locator('dd')).toHaveText(text);
    await expect(page).toHaveURL(new RegExp('item=' + id));
  }
  await page.reload();
  await expect(item).toHaveValue('deviations');
  await probe(page).selectOption('free');
  await expect(pane.locator('dl')).toHaveCount(1);
  await expect(pane.locator('dd')).toHaveCount(12);
  await expect(pane.locator('[data-reading=deviations] dd')).toHaveText('2 2 mehr als gestern');
  expect(page.url()).not.toContain('item=');
});

test('unsupported probe combinations return to the original surface comparison', async ({
  page,
}) => {
  for (const query of [
    'scene=settings&probe=single',
    'scene=metrics&probe=free&subset=production',
    'scene=metrics&probe=single&item=unknown',
    'scene=table&probe=card',
  ]) {
    await open(page, query);
    await expect(page).not.toHaveURL(/probe=|item=|subset=/);
    await expect(page.locator('.variants')).toBeVisible();
    await expect(page.locator('[data-probe]')).toHaveCount(0);
  }
});

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
]) {
  test(
    'reading grid, paired comparison and narrow production card at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, 'scene=metrics&probe=card&separated=1');
      const pane = current(page);
      const base = await geometry(page);
      expect(base.columns).toBe(4);
      await expect(pane.locator('dt')).toHaveCount(12);
      await expect(pane.locator('dd')).toHaveText([
        ...production,
        '1',
        '0 kg Gleich wie gestern',
        '– nicht erfasst',
        '2 2 mehr als gestern',
        '3 Gleich wie gestern',
        '12,5 kg 0,5 kg mehr als gestern',
        '36 kg',
        '4 1 mehr als gestern',
        '13 min 1,5 min weniger als gestern',
      ]);
      const bar = pane.getByRole('progressbar', { name: 'Tagesziel' });
      await expect(bar).toHaveAttribute('aria-valuenow', '30');
      await expect(bar).toHaveAttribute('aria-valuemax', '100');
      // A missing comparison must not shift the value down by one line.
      const tops = await pane
        .locator('dd')
        .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().top));
      for (let i = 0; i < tops.length; i += 4) expect(new Set(tops.slice(i, i + 4)).size).toBe(1);
      await page.getByText('Classic daneben', { exact: true }).click();
      await expect.poll(async () => (await geometry(page)).columns).toBe(2);
      await page.getByRole('switch', { name: 'Schmale Produktionsbilanz' }).press('Space');
      await expect.poll(async () => (await geometry(page)).columns).toBe(1);
      await expect(pane.locator('dd')).toHaveText(production);
      await expect(page.locator('[data-side=classic] dd')).toHaveText(production);
      const small = await geometry(page);
      expect(small.font).toEqual(base.font);
      expect(small.width).toBeLessThan(400);
      await expect(page.locator('[data-measure=current]')).toContainText(
        Math.round(small.width) + ' ×',
      );
      await page.reload();
      await expect(pane.locator('dd')).toHaveText(production);
      await fits(page);
    },
  );
}

for (const mode of ['light', 'dark'])
  for (const scene of ['settings', 'metrics']) {
    test('paired probes: ' + scene + ' · ' + mode, async ({ page }) => {
      await open(page, 'scene=' + scene + '&mode=' + mode + '&probe=card&separated=1&split=true');
      const reference = page.locator('[data-side=classic]');
      await expect(reference).toBeVisible();
      for (const environment of ['card', 'free']) {
        await probe(page).selectOption(environment);
        await expect(page.locator('.probe-card')).toHaveCount(environment === 'card' ? 2 : 0);
        for (const name of ['Separated · J', 'Combined']) {
          await page.getByRole('button', { name, exact: true }).click();
          await expect(sample(page).locator('.group').first()).toHaveCSS(
            'padding-left',
            name === 'Combined' ? '4px' : '0px',
          );
          await expect(reference.locator('.group').first()).toHaveCSS('padding-left', '0px');
          const pair = await page.locator('[data-scene]').evaluateAll((els) =>
            els.map((el) => {
              const style = getComputedStyle(el.querySelector('[data-label]')!);
              const box = el.getBoundingClientRect();
              return {
                width: box.width,
                height: Math.round(box.height),
                font: [style.fontFamily, style.fontSize, style.lineHeight],
                text: el.textContent,
                overflow: el.scrollWidth - el.clientWidth,
              };
            }),
          );
          const [left, right] = pair;
          expect(left).toMatchObject({
            width: right.width,
            font: right.font,
            text: right.text,
            overflow: 0,
          });
          await expect(page.locator('.measurements h2')).toContainText(
            left.height - right.height + ' px Höhe',
          );
          await fits(page);
        }
      }
    });
  }

test('order contexts compare the same rows and keep the open order and filters', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'scene=table&context=unknown&separated=1');
  const context = page.getByLabel('Einbettung');
  await expect(context).toHaveValue('isolated');
  const pane = current(page);
  const rows = pane.locator('tbody tr');
  const ids = await rows.locator('td:first-child').allTextContents();
  for (const value of ['workspace', 'dashboard', 'review']) {
    await context.selectOption(value);
    await expect(pane.locator('[data-context]')).toHaveAttribute('data-context', value);
    await expect(page).toHaveURL(new RegExp('context=' + value));
    for (const [title, separated, inset] of variants) {
      await page.getByRole('button', { name: title, exact: true }).click();
      await expect(pane.locator('table')).toHaveCSS(
        'border-collapse',
        separated ? 'separate' : 'collapse',
      );
      await expect(sample(page).locator('[data-order-table]')).toHaveCSS(
        'padding-left',
        inset ? '4px' : '0px',
      );
      expect(await rows.locator('td:first-child').allTextContents()).toEqual(ids);
    }
    await fits(page);
  }

  const details = pane.getByRole('complementary', { name: 'Auftragsdetail' });
  const table = pane.locator('[data-order-table]');
  expect((await details.boundingBox())!.x).toBeGreaterThan(
    (await table.boundingBox())!.x + (await table.boundingBox())!.width,
  );
  const action = pane.getByRole('button', { name: 'Details R-008' });
  await action.focus();
  await page.keyboard.press('Enter');
  await expect(details).toBeFocused();
  await expect(details).toContainText('R-008');
  await details.getByRole('button', { name: 'Zurück zur Zeile' }).click();
  await expect(action).toBeFocused();
  await rows.getByText('R-008', { exact: true }).click();
  const search = pane.getByRole('textbox', { name: 'Auftrag suchen' });
  await search.fill('Nord');
  await pane.getByRole('link', { name: 'Übersicht' }).click();
  await expect(context).toHaveValue('dashboard');
  await expect(pane.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30');
  await expect(pane.getByRole('complementary').locator('dl').first().locator('dd')).toHaveText([
    '160 kg',
    '48 kg',
    '112 kg',
  ]);
  await expect(rows).toHaveCount(2);
  await pane.getByRole('combobox', { name: 'Status' }).click();
  await page.getByRole('option', { name: 'Freigabe' }).click();
  await expect(rows).toHaveCount(1);
  await expect(page.locator('[data-measure=current]')).toContainText('1 sichtbar');
  await expect(rows.getByRole('checkbox')).toBeChecked();
  await search.fill('Keine Treffer');
  await expect(pane.getByRole('status')).toContainText('Keine passenden Aufträge');
  await expect(page.locator('[data-measure=current]')).toContainText('0 sichtbar');
  expect(page.url()).not.toContain('Treffer');
  await pane.getByRole('button', { name: 'Filter löschen' }).click();
  await page.goBack();
  await expect(context).toHaveValue('review');
  await expect(details).toContainText('R-008');
  await expect(rows).toHaveCount(8);
  await page.getByText('Classic daneben', { exact: true }).click();
  const reference = page.locator('[data-side=classic]');
  await expect(reference.getByRole('complementary')).toContainText('R-008');
  await search.fill('Nord');
  await expect(reference.locator('tbody tr')).toHaveCount(2);
  await context.selectOption('isolated');
  await expect(rows).toHaveCount(2);
  await expect(pane.getByRole('navigation')).toHaveCount(0);
  await context.selectOption('review');
  await expect(search).toHaveValue('Nord');
  await page.getByRole('button', { name: 'Daten zurücksetzen' }).click();
  await expect(rows).toHaveCount(8);
  await expect(details).toContainText('R-001');
  await page.reload();
  await expect(context).toHaveValue('review');
  await expect(reference.getByRole('complementary')).toBeVisible();
  await fits(page);
});

test.describe('small desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test('invalid values, independent controls, deep links and reset', async ({ page }) => {
    await open(page, 'scene=no&mode=other&mobile=1&separated=true&inset=2');
    await expect(page).toHaveURL(/scene=metrics&separated=0&inset=0&mode=light&mobile=false/);
    await page.getByText('Einträge trennen', { exact: true }).click();
    await page.getByText('Gruppe einfassen', { exact: true }).click();
    await page.getByLabel('Fuge').selectOption('xs');
    await page.getByLabel('Einzug').selectOption('s');
    await page.getByText('Classic daneben', { exact: true }).click();
    await expect(page.locator('[data-side=classic]')).toBeVisible();
    await expect(page.locator('[data-side=classic]')).toHaveCSS(
      'width',
      await current(page).evaluate((el) => getComputedStyle(el).width),
    );
    await expect.poll(async () => (await geometry(page)).columns).toBe(2);
    const expected = await geometry(page);
    expect(expected).toMatchObject({ gap: 4, padding: '8px' });
    await page.reload();
    await expect(page.locator('[data-measure=current]')).toBeVisible();
    expect(await geometry(page)).toEqual(expected);
    await fits(page);
  });

  test('table keeps native headers, focus, selection, actions and hover', async ({ page }) => {
    await open(page, 'scene=table&separated=1');
    const table = page.getByRole('table', { name: /Röstaufträge/ });
    await expect(table.locator('th[scope=col]')).toHaveCount(6);
    const row = table.getByRole('row').nth(1);
    const cell = row.locator('td').first();
    const color = () => cell.evaluate((el) => getComputedStyle(el).backgroundColor);
    const before = await color();
    await row.hover();
    await expect.poll(color).not.toBe(before);
    const checkbox = row.getByRole('checkbox', { name: 'R-001' });
    await page.getByRole('region', { name: 'Auftragstabelle' }).focus();
    await page.keyboard.press('Tab');
    await expect(checkbox).toBeFocused();
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    await expect(row.getByRole('button')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toContainText('Café Ufer');
    await page.getByRole('button', { name: 'Inset · K' }).click();
    await expect(checkbox).toBeChecked();
    await expect(row.locator('td').nth(4)).toHaveCSS('text-align', 'right');
    await fits(page);
    await page.getByRole('button', { name: 'Daten zurücksetzen' }).click();
    await expect(checkbox).not.toBeChecked();
    await expect(page.getByRole('status')).toHaveCount(0);
  });

  test('form values stay local; nested accent, open overlay and neighbours stay isolated', async ({
    page,
  }) => {
    await open(page, 'scene=settings&mode=dark&mobile=true');
    const note = page.getByRole('textbox', { name: 'Notiz' });
    await note.fill('Nur im Arbeitsspeicher');
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('textbox', { name: 'Begründung' }).fill('Neue Probe');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Prüfstelle' })).toHaveJSProperty(
      'readOnly',
      true,
    );
    await expect(page.getByRole('switch', { name: 'Freigabe erteilen' })).toBeDisabled();
    const reset = page.getByRole('button', { name: 'Daten zurücksetzen' });
    const accent = (el: Element) => getComputedStyle(el).getPropertyValue('--coar-accent').trim();
    const outer = await reset.evaluate(accent);
    await page.getByRole('combobox', { name: 'Übergabe an' }).click();
    const host = page.locator('.coar-overlay-host');
    await expect(host).toHaveClass(/dark-mode/);
    await expect(host).toHaveClass(/coar-mobile/);
    expect(await host.evaluate(accent)).toBe('#0e8275');
    expect(outer).not.toBe('#0e8275');
    await page
      .getByRole('switch', { name: 'Dunkel' })
      .evaluate((el: HTMLInputElement) => el.click());
    await expect(host).toHaveClass(/light-mode/);
    await host.getByText('Spätschicht', { exact: true }).click();
    await page.getByRole('button', { name: 'Combined' }).click();
    await expect(note).toHaveValue('Nur im Arbeitsspeicher');
    await expect(current(page).getByRole('combobox')).toContainText('Spätschicht');
    expect(page.url()).not.toContain('Arbeitsspeicher');
    await fits(page);
    await reset.click();
    await expect(note).not.toHaveValue('Nur im Arbeitsspeicher');
    await page.getByRole('link', { name: 'Home', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Playground' })).toBeVisible();
    await expect(page.locator('html')).not.toHaveClass(/coar-mobile|coar-compact/);
  });

  test('settings probe keeps controls, focus and error association on reflow', async ({ page }) => {
    await open(page, 'scene=settings&probe=card&separated=1&mode=dark&split=true');
    const pane = current(page);
    const notify = pane.getByRole('switch', { name: 'Benachrichtigen' });
    const shift = pane.getByRole('combobox', { name: 'Übergabe an' });
    const note = pane.getByRole('textbox', { name: 'Notiz' });
    const reason = pane.getByRole('textbox', { name: 'Begründung' });
    await notify.press('Space');
    await expect(notify).not.toBeChecked();
    await page.keyboard.press('Tab');
    await expect(shift).toBeFocused();
    await shift.press('Enter');
    await expect(page.locator('.coar-overlay-host')).toHaveClass(/dark-mode/);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(shift).toContainText('Spätschicht');
    await page.keyboard.press('Tab');
    await expect(note).toBeFocused();
    await expect(note).toHaveAttribute('rows', '3');
    await note.fill('Probe nur lokal');
    await expect(
      page.locator('[data-side=classic]').getByRole('textbox', { name: 'Notiz' }),
    ).toHaveValue('Probe nur lokal');
    const id = await note.getAttribute('id');
    expect(id).toBeTruthy();
    await expect(page.locator('[id="' + id + '"]')).toHaveCount(1);
    await page.setViewportSize({ width: 390, height: 664 });
    await expect(note).toBeFocused();
    await expect(note).toHaveAttribute('id', id!);
    const explanation = pane.getByText('Die Notiz steht auf dem nächsten Arbeitsblatt.');
    expect((await note.boundingBox())!.y).toBeGreaterThan(
      (await explanation.boundingBox())!.y + (await explanation.boundingBox())!.height,
    );
    await page.keyboard.press('Tab');
    await expect(reason).toBeFocused();
    await expect(reason).toHaveAccessibleDescription('Bitte Abweichung erklären.');
    await expect(reason).toHaveAttribute('aria-invalid', 'true');
    await reason.fill('Probe geprüft');
    await expect(reason).not.toHaveAttribute('aria-invalid', 'true');
    await page.keyboard.press('Tab');
    await expect(pane.getByRole('textbox', { name: 'Prüfstelle' })).toBeFocused();
    await page.getByRole('button', { name: 'Combined' }).click();
    await probe(page).selectOption('free');
    await expect(note).toHaveValue('Probe nur lokal');
    await expect(shift).toContainText('Spätschicht');
    expect(decodeURIComponent(page.url())).not.toContain('Probe nur lokal');
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
      'Probe nur lokal',
    );
    await fits(page);
  });

  test('500 keyed orders: keyboard, layout, resize, empty search and return', async ({ page }) => {
    await open(page, 'scene=cards&separated=1');
    const list = page.getByRole('listbox');
    const last = list.locator('[data-order="500"]');
    await list.focus();
    await list.press('End');
    await expect(last).toBeInViewport();
    await expect(last).toHaveClass(/selected/);
    await expect(last).toHaveCSS('outline-style', 'solid');
    await page.getByRole('button', { name: 'Raster' }).click();
    await page.getByRole('button', { name: 'Combined' }).click();
    await expect(last).toBeInViewport();
    await page.setViewportSize({ width: 900, height: 720 });
    await list.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await expect(last).toHaveClass(/selected/);
    // Variable title lengths must not push a tile into the next virtual row.
    const tiles = await list.locator('[data-order]').evaluateAll((entries) =>
      entries.map((el) => {
        const { top, left, bottom, right } = el.getBoundingClientRect();
        return { id: Number(el.getAttribute('data-order')), top, left, bottom, right };
      }),
    );
    expect(tiles.length).toBeGreaterThan(3);
    for (const [i, tile] of tiles.entries()) {
      if (i) expect(tile.id).toBe(tiles[i - 1].id + 1);
      for (const next of tiles.slice(i + 1)) {
        expect(tile.right <= next.left || tile.bottom <= next.top).toBe(true);
      }
    }
    await page.getByRole('link', { name: 'Kennzahlen' }).click();
    await expect(sample(page)).toHaveAttribute('data-scene', 'metrics');
    await page.goBack();
    await list.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await expect(last).toHaveClass(/focused/);
    const search = current(page).getByPlaceholder('Auftrag suchen');
    await search.fill('R-500');
    await expect(list.getByRole('option')).toHaveCount(1);
    await expect(last).toHaveClass(/selected/);
    await search.fill('Kein Auftrag');
    await expect(current(page)).toContainText('Keine Treffer');
    await search.fill('');
    await list.scrollIntoViewIfNeeded();
    await expect(last).toHaveClass(/selected/);
    await expect(last).toBeInViewport();
    await list.press('Home');
    await expect(list.locator('[data-order="1"]')).toBeInViewport();
    await page.getByRole('button', { name: 'Liste', exact: true }).click();
    await fits(page);
    await page.getByRole('button', { name: 'Daten zurücksetzen' }).click();
    await expect(current(page)).toContainText('Keine Auswahl');
  });
});

test.describe('touch profiles', () => {
  test.use({ hasTouch: true });
  for (const mobile of [false, true])
    test('settings probe · mobile=' + mobile + ' @touch', async ({ page }) => {
      await open(page, 'scene=settings&probe=card&separated=1&inset=1&mode=dark&mobile=' + mobile);
      const pane = current(page);
      await pane.getByText('Benachrichtigen', { exact: true }).tap();
      await expect(pane.getByRole('switch', { name: 'Benachrichtigen' })).not.toBeChecked();
      await pane.getByRole('combobox').tap();
      const host = page.locator('.coar-overlay-host');
      await expect(host).toHaveClass(/dark-mode/);
      expect(await host.evaluate((el) => el.classList.contains('coar-mobile'))).toBe(mobile);
      expect(
        await host.evaluate((el) => getComputedStyle(el).getPropertyValue('--coar-accent').trim()),
      ).toBe('#0e8275');
      await host.getByText('Spätschicht', { exact: true }).tap();
      const note = pane.getByRole('textbox', { name: 'Notiz' });
      await expect(note).toHaveAttribute('rows', '3');
      await note.tap();
      await note.fill('Probe auf Touch');
      await pane.getByRole('textbox', { name: 'Begründung' }).fill('Erledigt');
      await expect(pane.getByRole('alert')).toHaveCount(0);
      await expect(pane.getByRole('textbox', { name: 'Prüfstelle' })).toHaveJSProperty(
        'readOnly',
        true,
      );
      await expect(pane.getByRole('switch', { name: 'Freigabe erteilen' })).toBeDisabled();
      await page.getByRole('button', { name: 'Separated · J' }).tap();
      await expect(note).toHaveValue('Probe auf Touch');
      await expect(pane.getByRole('combobox')).toContainText('Spätschicht');
      await fits(page);
      await page.getByRole('button', { name: 'Daten zurücksetzen' }).tap();
      await expect(pane.getByRole('alert')).toHaveText('Bitte Abweichung erklären.');
      await expect(pane.getByRole('switch', { name: 'Benachrichtigen' })).toBeChecked();
      await expect(note).not.toHaveValue('Probe auf Touch');
    });

  test('order navigation and detail return without page overflow @touch', async ({ page }) => {
    await open(page, 'scene=table&context=workspace&mode=dark&mobile=true&separated=1');
    const pane = current(page);
    await fits(page);
    await pane.getByRole('link', { name: 'Übersicht' }).tap();
    await expect(pane.getByRole('heading', { name: 'Tagesbilanz' })).toBeVisible();
    await fits(page);
    await pane.getByRole('link', { name: 'Prüfung' }).tap();
    const action = pane.getByRole('button', { name: 'Details R-002' });
    await action.tap();
    const details = pane.getByRole('complementary', { name: 'Auftragsdetail' });
    await expect(details).toContainText('R-002');
    await expect(details).toBeInViewport();
    await details.getByRole('button', { name: 'Zurück zur Zeile' }).tap();
    await expect(action).toBeFocused();
    await expect(action).toBeInViewport();
    await fits(page);
  });
  for (const mode of ['light', 'dark'])
    for (const mobile of [false, true]) {
      test(mode + ' · mobile=' + mobile + ' @touch', async ({ page }) => {
        await open(page, 'mode=' + mode + '&mobile=' + mobile + '&split=true');
        const width = page.viewportSize()!.width;
        if (width < 1100) await expect(page.locator('[data-side=classic]')).toBeHidden();
        for (const scene of scenes) {
          await page.locator('nav[aria-label="Aufgabe"] a[href*="scene=' + scene + '"]').tap();
          await expect(sample(page)).toHaveAttribute('data-scene', scene);
          for (const [title] of variants) {
            const button = page.getByRole('button', { name: title, exact: true });
            await button.tap();
            await expect(button).toHaveAttribute('aria-pressed', 'true');
            await fits(page);
          }
          if (scene === 'metrics' && width < 1100)
            expect((await geometry(page)).columns).toBe(width < 600 ? 1 : 2);
          if (scene === 'table') {
            await current(page).getByText('R-001', { exact: true }).tap();
            await expect(current(page).getByRole('checkbox', { name: 'R-001' })).toBeChecked();
            if (width < 600)
              expect(
                await current(page)
                  .getByRole('region')
                  .evaluate((el) => el.scrollWidth > el.clientWidth),
              ).toBe(true);
          }
          if (scene === 'cards') {
            await current(page).locator('[data-order="1"]').tap();
            await page.getByRole('button', { name: 'Raster' }).tap();
            await expect(current(page).locator('[data-order="1"]')).toHaveClass(/selected/);
          }
          if (scene === 'settings') {
            await current(page).getByText('Benachrichtigen', { exact: true }).tap();
            await expect(
              current(page).getByRole('switch', { name: 'Benachrichtigen' }),
            ).not.toBeChecked();
            await current(page).getByRole('combobox').tap();
            await page
              .locator('.coar-overlay-host')
              .getByText('Spätschicht', { exact: true })
              .tap();
            await expect(current(page).getByRole('combobox')).toContainText('Spätschicht');
            await page.goBack();
            await expect(current(page).locator('[data-order="1"]')).toHaveClass(/selected/);
          }
        }
      });
    }
});
