import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// @cocoar/vue-mockup-kit against the real dev server: the page, its Theme Editor, the files
// the plugin keeps, and the calls a tool makes from outside.
const dir = resolve(import.meta.dirname, '../.mockup-kit-e2e');
const themeFile = resolve(dir, 'theme.json');
const cssFile = resolve(dir, 'coar-theme--playground.css');

async function bridge(): Promise<{ url: string; token: string }> {
  return JSON.parse(await readFile(resolve(dir, '.cocoar-mockup/bridge.json'), 'utf8'));
}

async function call(request: APIRequestContext, method: string, args: unknown[] = [], token?: string) {
  const { url, token: own } = await bridge();
  const response = await request.post(`${url}/__cocoar-mockup/call`, {
    headers: { 'x-cocoar-mockup-token': token ?? own },
    data: { method, args },
  });
  return { status: response.status(), body: await response.json() };
}

const savedTheme = async () => JSON.parse(await readFile(themeFile, 'utf8').catch(() => 'null'));
const accentOf = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--coar-theme-accent').trim());

async function open(page: Page) {
  await page.goto('/mockup-kit');
  await expect(page.locator('[data-mockup-frame] [data-screen]')).toBeVisible();
  // The shell is connected once the page answers.
  await expect.poll(async () => (await call(page.request, 'getPresentation')).status).toBe(200);
}

test.describe.configure({ mode: 'serial' });

test.beforeEach(async () => {
  await rm(themeFile, { force: true });
  await rm(cssFile, { force: true });
});

test.afterAll(async () => {
  await rm(themeFile, { force: true });
  await rm(cssFile, { force: true });
});

test('a tool reads what there is and changes the theme; the page and the files follow', async ({ page }) => {
  await open(page);

  const described = await call(page.request, 'describe');
  expect(described.body.value).toMatchObject({
    name: 'playground', screens: ['Orders', 'Settings'], devices: ['desktop', 'tablet', 'phone'],
    presentation: { screen: 'Orders', device: 'desktop' },
  });
  expect(described.body.value.controls.map((control: { id: string }) => control.id)).toContain('buttonRadius');
  expect(described.body.value.presets.map((preset: { id: string }) => preset.id)).toEqual(['enterprise', 'saas', 'playful', 'minimal', 'compact']);

  const changed = await call(page.request, 'setState', [{ preset: 'playful', controls: { accent: '#0f766e' } }]);
  expect(changed.body).toMatchObject({ ok: true, value: { preset: 'playful', controls: { accent: '#0f766e' } } });
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '999px');
  expect(await accentOf(page)).toBe('#0f766e');

  await expect.poll(savedTheme).toMatchObject({ preset: 'playful', controls: { accent: '#0f766e' } });
  expect(await savedTheme()).not.toHaveProperty('scheme');
  await expect.poll(() => readFile(cssFile, 'utf8').catch(() => '')).toContain('.coar-theme--playground');
  expect(await readFile(cssFile, 'utf8')).toContain('#0f766e');
});

test('a refused change says where it is wrong and changes nothing', async ({ page }) => {
  await open(page);
  const before = (await call(page.request, 'getState')).body.value.theme;

  const refused = await call(page.request, 'setState', [{ controls: { radiusM: 99, glow: 1 } }]);
  expect(refused.status).toBe(422);
  expect(refused.body.error.issues).toEqual([
    { path: 'controls.radiusM', message: 'expected a number from 0 to 32' },
    { path: 'controls.glow', message: 'not a control' },
  ]);
  expect((await call(page.request, 'setPresentation', [{ screen: 'Nope' }])).body.error.message).toContain('No screen "Nope"');
  expect((await call(page.request, 'eval', ['1'])).status).toBe(400);
  expect((await call(page.request, 'getState', [], 'not-the-token')).status).toBe(401);

  expect((await call(page.request, 'getState')).body.value.theme).toEqual(before);
  expect(await savedTheme()).toBeNull();
});

test('a tool chooses the screen, the device and the scheme', async ({ page }) => {
  await open(page);
  const shown = await call(page.request, 'setPresentation', [{ screen: 'Settings', device: 'phone', scheme: 'dark' }]);
  expect(shown.body.value).toEqual({ screen: 'Settings', device: 'phone', scheme: 'dark' });

  const frame = page.locator('[data-mockup-frame]');
  await expect(frame.locator('[data-screen="Settings"]')).toBeVisible();
  await expect(frame).toHaveClass(/coar-mobile/);
  await expect(frame).toHaveCSS('width', '390px');
  await expect(page.locator('html')).toHaveClass(/dark-mode/);
  // What the page shows is not the theme: nothing was saved.
  expect(await savedTheme()).toBeNull();

  await call(page.request, 'setPresentation', [{ scheme: 'light' }]);
  await expect(page.locator('html')).not.toHaveClass(/dark-mode/);
});

test('what somebody changes in the panel is saved, and is there again after a reload', async ({ page }) => {
  await open(page);
  await call(page.request, 'open', ['buttons']);
  await expect(page.locator('[data-te-section="buttons"]')).toHaveAttribute('open', '');
  await page.locator('.te-preset-card', { hasText: 'Minimal' }).click();

  await expect.poll(async () => (await savedTheme())?.preset).toBe('minimal');
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '0px');

  await page.reload();
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '0px');
  await expect.poll(async () => (await call(page.request, 'getState')).body.value?.theme.preset).toBe('minimal');
});

test('a theme file written by hand reaches the open page; a broken one is shown and kept', async ({ page }) => {
  await open(page);
  await call(page.request, 'applyPreset', ['saas']);
  await expect.poll(async () => (await savedTheme())?.preset).toBe('saas');

  const theme = await savedTheme();
  theme.controls.accent = '#b45309';
  await writeFile(themeFile, `${JSON.stringify(theme, null, 2)}\n`);
  await expect.poll(() => accentOf(page)).toBe('#b45309');
  await expect.poll(() => readFile(cssFile, 'utf8')).toContain('#b45309');

  theme.controls.accent = 'blue';
  const broken = `${JSON.stringify(theme, null, 2)}\n`;
  await mkdir(dir, { recursive: true });
  await writeFile(themeFile, broken);
  await page.reload();
  await expect(page.locator('.cmk-notice')).toContainText('changes are not saved until theme.json is fixed or removed');
  await expect(page.locator('.cmk-notice')).toContainText('controls.accent');
  await expect.poll(async () => (await call(page.request, 'applyPreset', ['playful'])).status).toBe(200);
  await page.waitForTimeout(500);
  expect(await readFile(themeFile, 'utf8')).toBe(broken);

  // The same for a file that is not JSON at all, written while the page is open.
  const notJson = '{ "preset": "saas", }\n';
  await writeFile(themeFile, notJson);
  await expect(page.locator('.cmk-notice')).toContainText('not valid JSON');
  await call(page.request, 'applyPreset', ['minimal']);
  await page.waitForTimeout(500);
  expect(await readFile(themeFile, 'utf8')).toBe(notJson);
  await page.reload();
  await expect(page.locator('.cmk-notice')).toContainText('not valid JSON');

  // Fixed by hand: the page takes it, says nothing more, and saves again.
  theme.controls.accent = '#0f766e';
  await writeFile(themeFile, `${JSON.stringify(theme, null, 2)}\n`);
  await expect.poll(() => accentOf(page)).toBe('#0f766e');
  await expect(page.locator('.cmk-notice')).toHaveCount(0);
  await call(page.request, 'setState', [{ controls: { accent: '#7c2d12' } }]);
  await expect.poll(async () => (await savedTheme())?.controls.accent).toBe('#7c2d12');
});

test('a theme changed while no page was open is loaded, and its CSS file follows', async ({ page }) => {
  await open(page);
  await call(page.request, 'setState', [{ preset: 'saas', controls: { accent: '#0f766e' } }]);
  await expect.poll(() => readFile(cssFile, 'utf8').catch(() => '')).toContain('#0f766e');
  const theme = await savedTheme();

  await page.goto('about:blank');
  theme.controls.accent = '#b45309';
  const byHand = `${JSON.stringify(theme)}\n`;
  await writeFile(themeFile, byHand);

  await open(page);
  expect(await accentOf(page)).toBe('#b45309');
  await expect.poll(() => readFile(cssFile, 'utf8')).toContain('#b45309');
  // Loading is not a change: the file stays as somebody wrote it.
  expect(await readFile(themeFile, 'utf8')).toBe(byHand);
});

test('a second page follows the first, and neither saves over the other', async ({ page, context }) => {
  await open(page);
  const second = await context.newPage();
  await second.goto('/mockup-kit');
  await expect(second.locator('[data-mockup-frame] [data-screen]')).toBeVisible();
  // The page that opened last answers the calls.
  await expect.poll(async () => {
    await call(page.request, 'setState', [{ preset: 'playful', controls: { accent: '#0f766e' } }]);
    return accentOf(second);
  }).toBe('#0f766e');
  await expect.poll(() => accentOf(page)).toBe('#0f766e');
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '999px');

  // A change in the first page keeps what the second one set.
  await page.bringToFront();
  await page.locator('.te-fab').click();
  await page.locator('[data-te-section="motion"] > summary').click();
  await page.locator('[data-te-section="motion"] input[type=range]').fill('2');
  await expect.poll(async () => (await savedTheme())?.controls).toMatchObject({ motionScale: 2, accent: '#0f766e' });
  expect((await savedTheme()).preset).toBe('playful');
  await expect.poll(async () => (await call(page.request, 'getState')).body.value.theme.controls.motionScale).toBe(2);
});
