import { expect, test, type Locator, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { viteFsUrl } from './helpers';

const source = (file: string) => viteFsUrl(resolve(import.meta.dirname, '../../../packages/ui/src/components/theme-editor', file));
const urls = { state: source('theme-editor-state.ts'), inputs: source('theme-controls.ts') };

// Every value of a theme the editor offers is written so that the page takes it: on the document
// root, and in a `.coar-compact` area inside the page, where the library derives many tokens
// anew and a value that is only set on the scope would be lost. The second and third page are
// the story whose editor edits such an area, without and with `.coar-mobile`.
const PAGES = [
  { name: 'the document root', url: '/', target: 'html' },
  { name: 'an area inside the page', url: '/visual.html#/visual/compact-interaction-theme-editor-open?mode=default&scheme=light', target: '[data-visual-root] > .coar-compact' },
  { name: 'an area inside the page, mobile', url: '/visual.html#/visual/compact-interaction-theme-editor-open?mode=mobile&scheme=light', target: '[data-visual-root] > .coar-compact' },
];

for (const { name, url, target } of PAGES) {
  test(`every value of the theme reaches ${name}`, async ({ page }) => {
    await page.goto(url);
    await expect(page.locator('.te-fab')).toBeVisible();
    const lost = await page.evaluate(async ({ urls, target }) => {
      const state = await import(/* @vite-ignore */ urls.state);
      const { THEME_INPUTS } = await import(/* @vite-ignore */ urls.inputs);
      const scope = document.querySelector(target)!;
      // Deep inside the scope, past whatever boundaries it has.
      const inner = [...scope.querySelectorAll('*')].at(-1) ?? scope;
      const read = (token: string) => [scope, inner].map((element) => getComputedStyle(element).getPropertyValue(token).replace(/\s+/g, ''));
      const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const lost: string[] = [];
      // Where the scope meets `.coar-mobile`, the loaded theme has sizes of its own for touch (a
      // row a finger hits, field text a phone does not zoom into): those stay.
      const touch = new Set(scope.closest('.coar-mobile') ? Object.keys(state.roleTheme.value.mobileTokens) : []);
      for (const input of THEME_INPUTS.filter((entry: { source: string; id: string }) => entry.source === 'roleValues' && !touch.has(entry.id))) {
        const before = read(input.id);
        const marker: string = {
          length: '7px', number: '555', 'color-pair': 'light-dark(#010203,#040506)',
          // An option other than what the page has now, whether the theme or the library says so.
          choice: String(input.options?.map((option: { value: string }) => option.value)
            .find((value: string) => value.replace(/\s+/g, '') !== before[0] && value !== state.roleValue(input.id))),
        }[input.format as string]!;
        state.setRoleValue(input.id, marker);
        await frame();
        const after = read(input.id);
        // A literal value is what the elements compute; a choice names a token and computes to what that is.
        const taken = input.format === 'choice'
          ? after.every((value, index) => value !== '' && value !== before[index])
          : after.every((value) => value === marker);
        if (!taken) lost.push(`${input.id}: ${before.join(' | ')} -> ${after.join(' | ')}`);
        state.resetRoleValue(input.id);
        await frame();
        if (read(input.id).join('|') !== before.join('|')) lost.push(`${input.id}: not back to ${before.join(' | ')}`);
      }
      return lost;
    }, { urls, target });
    expect(lost).toEqual([]);
  });
}

test('the values a theme keeps for touch are the ones the mobile presentation needs', async ({ page }) => {
  await page.goto('/visual.html#/visual/compact-interaction-theme-editor-open?mode=mobile&scheme=light');
  await expect(page.locator('.te-fab')).toBeVisible();
  const kept = await page.evaluate(async (urls) => {
    const state = await import(/* @vite-ignore */ urls.state);
    const { THEME_INPUTS } = await import(/* @vite-ignore */ urls.inputs);
    const touch = Object.keys(state.roleTheme.value.mobileTokens);
    return THEME_INPUTS.filter((input: { id: string }) => touch.includes(input.id)).map((input: { id: string }) => input.id);
  }, urls);
  // Named here so that a new input which a theme overrides for touch is noticed.
  expect(kept.sort()).toEqual(['--coar-field-font-size', '--coar-interactive-row-height', '--coar-navbar-height', '--coar-ui-font-size']);
});

// The role contract of a theme does not carry every value the editor offers: the smallest
// spacing step, the width and offset of the focus ring and the easing are tokens of the library
// that a theme writes on its own scope. The editor of this story edits a `.coar-compact` area
// inside the page: such a value must reach that area, under `.coar-mobile` too, and nothing
// outside it.
const VALUES = [
  { token: '--coar-spacing-xxs', set: (row: Locator) => type(row, '7'), value: '7px' },
  { token: '--coar-focus-width', set: (row: Locator) => type(row, '5'), value: '5px' },
  { token: '--coar-focus-offset', set: (row: Locator) => type(row, '4'), value: '4px' },
  // Written as `var(--coar-ease-linear)`; what an element computes is the curve it names.
  { token: '--coar-ease-out', set: (row: Locator) => row.getByRole('button', { name: 'Linear', exact: true }).click(), value: 'linear' },
];

/** Types a number into the field beside a slider. */
async function type(row: Locator, value: string) {
  const field = row.locator('input[type=number]');
  await field.fill(value);
  await field.press('Enter');
  await field.blur();
}

const read = (page: Page, token: string) => page.evaluate((name) => {
  const area = document.querySelector('[data-visual-root] > .coar-compact')!;
  const value = (element: Element) => getComputedStyle(element).getPropertyValue(name).trim();
  return { area: value(area), control: value(area.querySelector('button, input')!), page: value(document.documentElement) };
}, token);

for (const mode of ['default', 'mobile'] as const) {
  test(`a value outside the role contract reaches the edited area and nothing else (${mode})`, async ({ page }) => {
    await page.goto(`/visual.html#/visual/compact-interaction-theme-editor-open?mode=${mode}&scheme=light`);
    await expect(page.locator('[data-visual-state]')).toHaveAttribute('data-visual-state', 'ready');
    await page.locator('.te-fab').click();
    const panel = page.locator('.te-panel');
    const search = panel.locator('.te-find-input');
    const button = page.locator('[data-visual-root] > .coar-compact .coar-button').first();
    const easing = () => button.evaluate((element) => getComputedStyle(element).transitionTimingFunction.split(',')[0].trim());
    expect(await easing()).not.toBe('linear');

    for (const { token, set, value } of VALUES) {
      const before = await read(page, token);
      // Found by its token, whichever section it stands in and whether it is advanced or not.
      await search.fill(token);
      const row = panel.locator(`[data-te-input="${token}"]`);
      await set(row);
      await expect.poll(() => read(page, token)).toEqual({ area: value, control: value, page: before.page });
      await expect(row.locator('.te-icon-btn--reset')).toBeEnabled();
    }
    // The value is not only written, the components take it.
    expect(await easing()).toBe('linear');

    // "Changed" lists the four, and each goes back to what the library has.
    await search.fill('');
    await panel.getByRole('button', { name: /^Changed/ }).click();
    await expect(panel.locator('[data-te-input]')).toHaveCount(VALUES.length);
    for (const { token } of VALUES) await panel.locator(`[data-te-input="${token}"] .te-icon-btn--reset`).click();
    await expect(panel.locator('.te-empty')).toHaveText('Nothing differs from the preset.');
    expect(await easing()).not.toBe('linear');
  });
}
