import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { mockupTools } from '../../../packages/mockup-kit/src/mcp/tools';

// @cocoar/vue-mockup-kit against the real dev server: the page, its Theme Editor, the files
// the plugin keeps, and the calls a tool makes from outside.
const dir = resolve(import.meta.dirname, '../.mockup-kit-e2e');
const themeFile = resolve(dir, 'theme.json');
const cssFile = resolve(dir, 'coar-theme--playground.css');
// A file read while the server writes it is empty for a moment: that is "not there yet" to a poll.
const json = async (file: string) => {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
};
const checkpointsFile = resolve(dir, 'checkpoints.json');
const savedCheckpoints = async (): Promise<{ id: string; name: string; by: string; theme: { preset: string | null } }[]> =>
  (await json(checkpointsFile)) ?? [];
const clean = () => Promise.all([themeFile, cssFile, checkpointsFile].map((file) => rm(file, { force: true })));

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

const savedTheme = () => json(themeFile);
const accentOf = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--coar-theme-accent').trim());

async function open(page: Page) {
  await page.goto('/mockup-kit');
  await expect(page.locator('[data-mockup-frame] [data-screen]')).toBeVisible();
  // The shell is connected once the page answers.
  await expect.poll(async () => (await call(page.request, 'getPresentation')).status).toBe(200);
}

test.describe.configure({ mode: 'serial' });

test.beforeEach(clean);
test.afterAll(clean);

test('a tool reads what there is and changes the theme; the page and the files follow', async ({ page }) => {
  await open(page);

  const described = await call(page.request, 'describe');
  expect(described.body.value).toMatchObject({
    name: 'playground', screens: ['Orders', 'Settings'], devices: ['desktop', 'tablet', 'phone'],
    presentation: { screen: 'Orders', device: 'desktop' },
  });
  expect(described.body.value.inputs.map((input: { id: string }) => input.id)).toEqual(expect.arrayContaining(['buttonRadius', '--coar-ui-font-size', '--coar-background-accent-hover']));
  expect(described.body.value.presets.map((preset: { id: string }) => preset.id)).toEqual(['enterprise', 'saas', 'workbench', 'mobile-ios', 'mobile', 'editorial', 'swiss', 'calm-workspace']);

  const changed = await call(page.request, 'setState', [{ preset: 'mobile', controls: { accent: '#0f766e' } }]);
  expect(changed.body).toMatchObject({ ok: true, value: { saved: true, theme: { preset: 'mobile', controls: { accent: '#0f766e' } } } });
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '999px');
  expect(await accentOf(page)).toBe('#0f766e');

  await expect.poll(savedTheme).toMatchObject({ preset: 'mobile', controls: { accent: '#0f766e' } });
  expect(await savedTheme()).not.toHaveProperty('scheme');
  await expect.poll(() => readFile(cssFile, 'utf8').catch(() => '')).toContain('.coar-theme--playground');
  expect(await readFile(cssFile, 'utf8')).toContain('#0f766e');

  // Calm Workspace comes from the same list: loaded by id, saved, written to the CSS file.
  const calm = await call(page.request, 'applyPreset', ['calm-workspace']);
  expect(calm.body).toMatchObject({ ok: true, value: { theme: { preset: 'calm-workspace' } } });
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '6px');
  await expect.poll(async () => (await savedTheme())?.preset).toBe('calm-workspace');
  await expect.poll(() => readFile(cssFile, 'utf8').catch(() => '')).toContain('#3a6ea5');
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
  // A section the panel had before leads to where its controls are now.
  await call(page.request, 'open', ['buttons']);
  await expect(page.locator('[data-te-section="shape"]')).toHaveAttribute('open', '');
  await page.locator('.te-preset-card', { hasText: 'Swiss / Minimal' }).click();

  await expect.poll(async () => (await savedTheme())?.preset).toBe('swiss');
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '0px');

  await page.reload();
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '0px');
  await expect.poll(async () => (await call(page.request, 'getState')).body.value?.theme.preset).toBe('swiss');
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
  // The change is shown, and the answer says that it is not saved.
  await expect.poll(async () => (await call(page.request, 'applyPreset', ['mobile'])).body.value)
    .toMatchObject({ saved: false, problem: expect.stringContaining('controls.accent'), theme: { preset: 'mobile' } });
  await page.waitForTimeout(500);
  expect(await readFile(themeFile, 'utf8')).toBe(broken);

  // The same for a file that is not JSON at all, written while the page is open.
  const notJson = '{ "preset": "saas", }\n';
  await writeFile(themeFile, notJson);
  await expect(page.locator('.cmk-notice')).toContainText('not valid JSON');
  await call(page.request, 'applyPreset', ['swiss']);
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
    await call(page.request, 'setState', [{ preset: 'mobile', controls: { accent: '#0f766e' } }]);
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
  expect((await savedTheme()).preset).toBe('mobile');
  await expect.poll(async () => (await call(page.request, 'getState')).body.value.theme.controls.motionScale).toBe(2);
});

test('the tools of the MCP server drive the open page and tell what the user changed', async ({ page }) => {
  await open(page);
  const tools = mockupTools(dir);
  const run = (name: string, args: Record<string, unknown> = {}) =>
    tools.find((tool) => tool.name === name)!.run(args) as Promise<Record<string, any>>;

  const status = await run('mockup_status');
  // The reason first: a mockup that is not ready says why.
  expect(status.why).toBeUndefined();
  expect(status).toMatchObject({ ready: true, name: 'playground', presentation: { screen: 'Orders' } });
  const described = await run('describe_theme_controls');
  expect(described.inputs.find((input: { id: string }) => input.id === 'motionScale')).toMatchObject({ source: 'controls', type: 'number', min: 0, max: 3 });

  // The agent proposes a theme and shows where it changed something.
  await run('set_theme', { patch: { preset: 'saas', controls: { accent: '#0f766e' } }, show: 'motion' });
  expect(await accentOf(page)).toBe('#0f766e');
  await expect(page.locator('[data-te-section="motion"]')).toHaveAttribute('open', '');
  await expect(run('set_theme', { patch: { controls: { radiusM: 99 } } })).rejects.toThrow('controls.radiusM: expected a number from 0 to 32');
  expect(await run('mark_proposal')).toMatchObject({ marked: true, checkpoint: { name: 'Proposal', by: 'agent' } });
  // The proposal is a checkpoint the user finds in the editor, kept in the folder of the mockup.
  await page.locator('.te-panel').getByRole('tab', { name: /Checkpoints/ }).click();
  await expect(page.locator('.te-checkpoint', { hasText: 'Proposal' }).locator('.te-checkpoint-by')).toHaveText('Agent');
  await expect.poll(async () => (await savedCheckpoints()).map((entry) => entry.name)).toEqual(['Proposal']);
  expect(await run('get_user_changes')).toMatchObject({ changed: false, changes: [] });

  // The user adjusts it in the panel.
  await page.locator('[data-te-section="motion"] input[type=range]').fill('2');
  await expect.poll(async () => (await run('get_user_changes')).changes).toEqual([
    { path: 'controls.motionScale', proposed: 0.75, now: 2 },
  ]);

  await run('show', { screen: 'Settings', device: 'phone' });
  await expect(page.locator('[data-mockup-frame]')).toHaveClass(/coar-mobile/);
  await expect(page.locator('[data-mockup-frame] [data-screen="Settings"]')).toBeVisible();

  const css = await run('export_css');
  expect(css).toMatchObject({ file: cssFile, className: 'coar-theme--playground' });
  expect(await readFile(css.file, 'utf8')).toContain('#0f766e');

  // What the agent changes itself after marking is its proposal, not the user's wish.
  expect(await run('set_theme', { patch: { controls: { buttonRadius: 'var(--coar-radius-full)' } }, show: 'nowhere' }))
    .toMatchObject({ saved: true, warning: expect.stringMatching(/^The patch WAS applied; the editor was not opened/) });
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '999px');
  expect((await run('get_user_changes')).changes).toEqual([{ path: 'controls.motionScale', proposed: 0.75, now: 2 }]);

  // The agent tries another direction and comes back to what the user had.
  const { checkpoint: tried } = await run('save_checkpoint', { name: 'With the user\'s motion' });
  await run('apply_preset', { preset: 'swiss' });
  expect(await run('restore_checkpoint', { id: tried.id })).toMatchObject({ saved: true, theme: { preset: 'saas', controls: { motionScale: 2 } } });
  expect(await run('list_checkpoints')).toMatchObject({ current: tried.id, checkpoints: [{ name: 'With the user\'s motion' }, { name: 'Proposal' }] });

  // With the page gone the saved theme is still read, and changing says what is missing.
  await page.goto('about:blank');
  await expect.poll(() => run('get_theme').catch((error: Error) => error.message))
    .toMatchObject({ from: 'file', theme: { preset: 'saas', controls: { motionScale: 2 } } });
  await expect(run('apply_preset', { preset: 'swiss' })).rejects.toThrow(/not open in a browser/);
});

test('a mockup that opens with a theme can return to it: the starting point is not where it started', async ({ page }) => {
  await mkdir(dir, { recursive: true });
  await writeFile(themeFile, JSON.stringify({ preset: 'swiss' }));
  await open(page);
  await expect.poll(async () => (await savedCheckpoints()).map(({ name, by }) => ({ name, by }))).toEqual([{ name: 'On opening', by: 'auto' }]);

  // The starting point of the editor is the look without any theme, and it is saved as that.
  const panel = page.locator('.te-panel');
  await call(page.request, 'open', ['checkpoints']);
  await expect(panel.locator('.te-checkpoint', { hasText: 'On opening' })).toHaveAttribute('class', /te-checkpoint--shown/);
  await panel.getByRole('button', { name: /Starting point/ }).click();
  await expect.poll(async () => (await savedTheme())?.preset).toBeNull();
  // Also after a reload: the page then opens with no theme, which is nothing to return to.
  await page.reload();
  await expect.poll(async () => (await call(page.request, 'getPresentation')).status).toBe(200);
  expect((await savedCheckpoints()).map(({ name, theme }) => [name, theme.preset])).toEqual([['On opening', 'swiss']]);
  await call(page.request, 'open', ['checkpoints']);
  // One click brings the theme back.
  await panel.locator('.te-checkpoint', { hasText: 'On opening' }).locator('.te-checkpoint-main').click();
  await expect.poll(async () => (await savedTheme())?.preset).toBe('swiss');
  await expect(page.locator('[data-mockup-frame] .coar-button--primary')).toHaveCSS('border-radius', '0px');

  // Somebody sets their own; after a reload both are there, and "On opening" is still one.
  await panel.getByLabel('Name of the new checkpoint').fill('Mine');
  await panel.getByRole('button', { name: 'Set checkpoint' }).click();
  await page.reload();
  await expect.poll(async () => (await call(page.request, 'listCheckpoints')).body.value?.checkpoints.map((entry: { name: string }) => entry.name))
    .toEqual(['Mine', 'On opening']);

  // Opened with another theme, the automatic checkpoint is the new one.
  await call(page.request, 'applyPreset', ['saas']);
  await expect.poll(async () => (await savedTheme())?.preset).toBe('saas');
  await page.reload();
  await expect.poll(async () => (await savedCheckpoints()).map(({ name, theme }) => [name, theme.preset]))
    .toEqual([['On opening', 'saas'], ['Mine', 'swiss']]);
});

test('a checkpoints file that cannot be used is kept, and the page says that nothing is saved', async ({ page }) => {
  await mkdir(dir, { recursive: true });
  await writeFile(checkpointsFile, '{ "mine": true }');
  await open(page);
  await expect(page.getByText(/Checkpoints are not saved until checkpoints\.json is fixed or removed/)).toBeVisible();
  expect((await call(page.request, 'saveCheckpoint', ['Tried'])).body.value).toMatchObject({ name: 'Tried', saved: false });
  expect(await readFile(checkpointsFile, 'utf8')).toBe('{ "mine": true }');

  // Removed: the page saves again, with the checkpoint it kept meanwhile.
  await rm(checkpointsFile);
  await expect(page.getByText(/Checkpoints are not saved/)).toHaveCount(0);
  expect((await call(page.request, 'saveCheckpoint', ['Again'])).body.value).toMatchObject({ saved: true });
  await expect.poll(async () => (await savedCheckpoints()).map((entry) => entry.name)).toEqual(['Again', 'Tried']);
});
