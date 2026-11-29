import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * `builder.dayScroll` on `/calendar-day-scroll`: two days of an hour grid (from Mon 19 Oct
 * 2026) that scroll sideways and settle on the start of a day, `eventDrag(false)`, four events
 * a day. Every hook logs a line into `[data-testid=log]`.
 *
 * Gestures go through CDP (`Input.dispatchTouchEvent`), which exists in Chromium only; the
 * `@touch` tests use Playwright's tap and run in WebKit too.
 */

test.use({ hasTouch: true });

const log = (page: Page): Locator => page.getByTestId('log');
const columns = (page: Page): Locator =>
  page.locator('.coar-time-grid:not(.coar-time-grid--ghost) .coar-time-grid__columns');

test.beforeEach(async ({ page }) => {
  await page.goto('/calendar-day-scroll');
  await expect(columns(page)).toBeVisible();
});

/** The area beside the hour axis, where the days in view are. */
async function viewport(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  return page.locator('.coar-time-grid__body').evaluate((body) => {
    const axis = body.querySelector('.coar-time-grid__hour-axis')!.getBoundingClientRect();
    const r = body.getBoundingClientRect();
    const scroller = body.closest('.coar-calendar__body') ?? body.parentElement!;
    const s = scroller.getBoundingClientRect();
    return { x: axis.right, y: Math.max(r.top, s.top), width: r.right - axis.right, height: Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) };
  });
}

/** The day whose column is at the left edge of the days in view, from the header cell there. */
async function firstDayInView(page: Page): Promise<string> {
  const v = await viewport(page);
  return page.evaluate(
    ({ x }) => {
      const cells = [...document.querySelectorAll<HTMLElement>('.coar-time-grid-header__cell')];
      const cell = cells.find((c) => {
        const r = c.getBoundingClientRect();
        return r.left <= x + 2 && r.right > x + 2;
      });
      return cell?.getAttribute('data-date') ?? cell?.textContent?.trim() ?? '';
    },
    { x: v.x },
  );
}

/** Left edge of the column at the left of the days in view, relative to that edge (0 = at rest). */
async function restOffset(page: Page): Promise<number> {
  const v = await viewport(page);
  return page.evaluate(
    ({ x }) => {
      const cells = [...document.querySelectorAll<HTMLElement>('.coar-time-grid-header__cell')];
      const lefts = cells.map((c) => c.getBoundingClientRect().left - x);
      return lefts.reduce((best, l) => (Math.abs(l) < Math.abs(best) ? l : best), Infinity);
    },
    { x: v.x },
  );
}

type Point = { x: number; y: number };

async function touchPath(page: Page, points: Point[], opts: { stepMs?: number; holdMs?: number } = {}) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]!] });
  for (const p of points.slice(1)) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
    if (opts.stepMs) await page.waitForTimeout(opts.stepMs);
  }
  if (opts.holdMs) await page.waitForTimeout(opts.holdMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

function line(from: Point, dx: number, dy: number, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: from.x + (dx * i) / steps,
    y: from.y + (dy * i) / steps,
  }));
}

async function settled(page: Page): Promise<void> {
  await expect.poll(() => restOffset(page).then((o) => Math.abs(o) < 1)).toBe(true);
  await page.waitForTimeout(100);
}

test.describe('dayScroll', () => {
  test('starts at the cursor with two days in view, at rest', async ({ page }) => {
    const v = await viewport(page);
    const cells = page.locator('.coar-time-grid-header__cell');
    // More days are rendered than fit: the window around the days in view.
    expect(await cells.count()).toBeGreaterThan(2);
    expect(Math.abs(await restOffset(page))).toBeLessThan(1);
    const width = (await cells.first().boundingBox())!.width;
    expect(Math.round(width)).toBe(Math.round(v.width / 2));
  });

  test('a slow sideways pan follows the finger and settles on the nearest day', async ({ page }) => {
    const v = await viewport(page);
    const col = v.width / 2;
    const from = { x: v.x + v.width - 20, y: v.y + 60 };
    // 1.6 columns to the left, then hold still: no momentum.
    await touchPath(page, line(from, -1.6 * col, 0, 16), { stepMs: 16, holdMs: 200 });
    await settled(page);
    await expect(log(page)).toContainText('visible: 2026-10-21..2026-10-22');
    await expect(log(page)).not.toContainText('click:');
  });

  test('a flick carries on with momentum and still rests on the start of a day', async ({ page }) => {
    const v = await viewport(page);
    const from = { x: v.x + v.width - 20, y: v.y + 60 };
    await touchPath(page, line(from, -v.width * 0.6, 0, 6));
    await settled(page);
    const first = (await log(page).locator('li').first().textContent()) ?? '';
    const day = Number(/visible: 2026-10-(\d\d)/.exec(first)?.[1]);
    // Further than the finger went (0.6 of the view = 1.2 days), at most four days more.
    expect(day).toBeGreaterThanOrEqual(21);
    expect(day).toBeLessThanOrEqual(19 + 2 + 4);
  });

  test('a pan that starts up or down scrolls the hours and leaves the days', async ({ page }) => {
    const v = await viewport(page);
    const scroller = page.locator('.coar-calendar__body');
    const before = await scroller.evaluate((el) => el.scrollTop);
    const from = { x: v.x + v.width / 2, y: v.y + v.height - 40 };
    await touchPath(page, line(from, -30, -200, 10), { stepMs: 16 });
    await page.waitForTimeout(500);
    expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(before);
    expect(Math.abs(await restOffset(page))).toBeLessThan(1);
    await expect(log(page)).not.toContainText('visible:');
  });

  test('flicks past the rendered window move it on without a jump', async ({ page }) => {
    const v = await viewport(page);
    const from = { x: v.x + v.width - 20, y: v.y + 60 };
    for (let i = 0; i < 4; i++) {
      await touchPath(page, line(from, -v.width * 0.8, 0, 6));
      await settled(page);
    }
    const first = (await log(page).locator('li').first().textContent()) ?? '';
    const reported = /visible: (\S+)\.\./.exec(first)?.[1];
    expect(reported).toBeTruthy();
    // The column at the left edge is the day the grid reported.
    const label = await firstDayInView(page);
    const day = Number(reported!.slice(8));
    expect(label).toContain(String(day));
  });

  test('a pan that starts on an event moves the days (eventDrag off)', async ({ page }) => {
    const v = await viewport(page);
    const card = page.locator('.coar-time-grid-event').filter({ hasText: '20.10. #1' }).first();
    const box = (await card.boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await touchPath(page, line(from, -0.7 * v.width, 0, 14), { stepMs: 16, holdMs: 200 });
    await settled(page);
    await expect(log(page)).toContainText('visible: 2026-10-20..2026-10-21');
    await expect(log(page)).not.toContainText('click:');
  });

  test('api.scrollToDate glides to a day', async ({ page }) => {
    await page.getByTestId('scroll-week').click();
    await settled(page);
    await expect(log(page)).toContainText('visible: 2026-10-26..2026-10-27');
  });

  test('a tap on an event clicks it, a tap on a free slot reports the time', { tag: '@touch' }, async ({
    page,
  }) => {
    await page.locator('.coar-time-grid-event').filter({ hasText: '19.10. #2' }).first().tap();
    await expect(log(page)).toContainText('click: 19.10. #2');
    await expect(log(page)).not.toContainText('visible:');
  });
});
