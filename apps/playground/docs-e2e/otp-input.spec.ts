import { expect, test, type Locator, type Page } from '@playwright/test';

// Correcting a code on the OTP Input page: a click only puts the caret into a cell, where
// maxlength refuses a second character and Backspace depends on the side the caret is on.

const demo = (page: Page) => page.locator('.coar-otp-input').first();
const code = (field: Locator) =>
  field.locator('input').evaluateAll((cells) =>
    cells.map((cell) => (cell as HTMLInputElement).value || '_').join(''),
  );

/** Clicks the cell off its centre: the caret lands before (`left`) or behind the digit. */
async function clickCell(field: Locator, index: number, side: 'left' | 'right') {
  const cell = field.locator('input').nth(index);
  const { width, height } = (await cell.boundingBox())!;
  await cell.click({ position: { x: side === 'left' ? 4 : width - 4, y: height / 2 } });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/components/otp-input');
  const field = demo(page);
  await field.scrollIntoViewIfNeeded();
  await field.locator('input').first().click();
  await page.keyboard.type('111111');
  await expect.poll(() => code(field)).toBe('111111');
  await field.locator('input').last().blur();
});

for (const side of ['left', 'right'] as const) {
  test(`a click ${side} of the digit lets the whole code be typed again`, async ({ page }) => {
    const field = demo(page);
    await clickCell(field, 0, side);
    await page.keyboard.type('234567');
    await expect.poll(() => code(field)).toBe('234567');
  });

  test(`a click ${side} of the digit lets one digit be replaced`, async ({ page }) => {
    const field = demo(page);
    await clickCell(field, 2, side);
    await page.keyboard.type('9');
    await expect.poll(() => code(field)).toBe('119111');
    await expect(field.locator('input').nth(3)).toBeFocused();
  });

  test(`Backspace empties the code after a click ${side} of the last digit`, async ({ page }) => {
    const field = demo(page);
    await clickCell(field, 5, side);
    for (let i = 0; i < 6; i++) await page.keyboard.press('Backspace');
    await expect.poll(() => code(field)).toBe('______');
  });
}

test('a second click on the focused cell still lets its digit be replaced', async ({ page }) => {
  const field = demo(page);
  await clickCell(field, 2, 'right');
  // Longer than a double click.
  await page.waitForTimeout(700);
  await clickCell(field, 2, 'right');
  await page.keyboard.type('9');
  await expect.poll(() => code(field)).toBe('119111');
});

test('a refused character does not stop the next one', async ({ page }) => {
  const field = demo(page);
  await clickCell(field, 2, 'right');
  await page.keyboard.type('x9');
  await expect.poll(() => code(field)).toBe('119111');
});

test('a cell focused by script takes a new digit', async ({ page }) => {
  const field = demo(page);
  await field.locator('input').nth(1).focus();
  await page.keyboard.type('8');
  await expect.poll(() => code(field)).toBe('181111');
});
