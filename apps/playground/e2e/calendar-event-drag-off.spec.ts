import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * `eventDrag(false)` on `/calendar-time-selection?drag=off` (week of 19–25 Oct 2026, days as
 * columns): a press on an event starts no drag, so on touch the event lets the grid page and
 * scroll through it, and a tap still reaches `onEventClick`. Every hook logs a line into
 * `[data-testid=log]`.
 */

test.use({ hasTouch: true });

const log = (page: Page): Locator => page.getByTestId('log');
const event = (page: Page, title: string): Locator =>
  page.locator('.coar-time-grid-event', { hasText: title }).first();

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/calendar-time-selection?${query}`);
  await page.getByTestId('orientation-vertical').click();
  await expect(event(page, 'Backlog')).toBeVisible();
  await event(page, 'Backlog').scrollIntoViewIfNeeded();
}

/** A horizontal touch pan through CDP (Chromium only) that starts on `target`. */
async function swipeLeftFrom(page: Page, target: Locator): Promise<void> {
  const box = (await target.boundingBox())!;
  const a = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: a.x - i * 40, y: a.y }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.describe('eventDrag(false)', () => {
  test('an event takes the touch-action of its surface', async ({ page }) => {
    await open(page, 'drag=off');
    await expect(event(page, 'Backlog')).toHaveCSS('touch-action', 'auto');
    await open(page, '');
    await expect(event(page, 'Backlog')).toHaveCSS('touch-action', 'none');
  });

  // Not tagged @touch: drives touch through CDP, which exists in Chromium only.
  test('a swipe that starts on an event pages the grid and drops nothing', async ({ page }) => {
    await open(page, 'drag=off');
    await swipeLeftFrom(page, event(page, 'Backlog'));
    await expect(log(page)).toContainText('range: week 2026-10-26');
    await expect(log(page)).not.toContainText('drop:');
    await expect(log(page)).not.toContainText('click:');
  });

  test('with dragging on, the same swipe belongs to the event and does not page', async ({
    page,
  }) => {
    await open(page, '');
    await swipeLeftFrom(page, event(page, 'Backlog'));
    await page.waitForTimeout(700);
    await expect(log(page)).not.toContainText('range: week 2026-10-26');
    await expect(log(page)).not.toContainText('click:');
  });

  test('a tap on an event still clicks it', { tag: '@touch' }, async ({ page }, testInfo) => {
    // The demo page puts the week beside its form, wider than a phone: the event is off-screen.
    test.skip(testInfo.project.name === 'webkit-phone', 'the demo page does not fit a phone');
    await open(page, 'drag=off');
    await event(page, 'Backlog').tap();
    await expect(log(page)).toContainText('click: Backlog');
    await expect(log(page)).not.toContainText('drop:');
  });
});
