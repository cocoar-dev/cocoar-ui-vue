import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { viteFsUrl } from './helpers';

// Phase 3.3 of .alta/plans/2026-12-14-calm-workspace.md: CoarFormField
// `statusTrigger="click"`. The red icon sits before the label, the label moves a little,
// fields and actions stay where they are, and the popover opens only when the icon is
// activated on purpose. Uses fixtures/form-field-status-probe.ts with real inputs, a
// select, a checkbox, buttons and a dialog footer, in the existing theme and with Calm
// Workspace, light and dark. Set SURFACE_EVIDENCE=<dir outside the repository> to keep
// the measurements.

const evidence = process.env.SURFACE_EVIDENCE;
const repo = resolve(import.meta.dirname, '../../..');
const fs = (path: string) => viteFsUrl(resolve(repo, path));
const stateUrl = fs('packages/ui/src/components/theme-editor/theme-editor-state.ts');
const probeUrl = fs('apps/playground/e2e/fixtures/form-field-status-probe.ts');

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
window.__surface = (el) => { for (let n = el; n; n = n.parentElement) { const b = getComputedStyle(n).backgroundColor; if (b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent') return b; } return 'rgb(255, 255, 255)'; };`;

type Probe = NonNullable<Window['__ffProbe']>;
type W = Window & {
  __ffProbe: Probe;
  __contrast(a: string, b: string): number;
  __surface(el: Element | null): string;
};

const LABELS: Record<string, string> = {
  first: 'Vorname',
  address: 'Rechnungsanschrift für Sammelbestellungen der Zweigstellen',
  state: 'Status',
  quantity: 'Menge',
  accept: 'Bedingungen akzeptiert',
};
const KEYS = [...Object.keys(LABELS), 'code'];
const VALID = { first: 'Jana', address: 'Hauptstraße 1, 1010 Wien', state: 'neu', quantity: '120', accept: true, code: 'K-7' };
const icon = (page: Page, key: string) =>
  page.locator('[data-ff-probe]').getByRole('button', { name: 'Show details for ' + LABELS[key] });
const popover = (page: Page) => page.locator('.coar-popover-panel');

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
      document.querySelector('main')!.prepend(host);
      (await import(/* @vite-ignore */ probeUrl)).mountProbe(host);
    },
    { stateUrl, probeUrl, preset },
  );
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('[data-probe-form]')).toBeVisible();
}

const probe = (page: Page, fn: (p: Probe) => void | Promise<void>) =>
  page.evaluate(`(${fn.toString()})(window.__ffProbe)`);

/** Boxes of every field part and of the actions, rounded to 0.01 px. */
async function boxes(page: Page) {
  return page.evaluate((keys) => {
    const r = (el: Element | null) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const n = (v: number) => Math.round(v * 100) / 100;
      return { x: n(b.x), y: n(b.y), w: n(b.width), h: n(b.height) };
    };
    const out: Record<string, unknown> = {};
    for (const k of keys) {
      const field = document.querySelector(`[data-field="${k}"]`)!;
      const control = document.getElementById('ff-' + k);
      out[k] = {
        field: r(field),
        control: r(control?.closest('.coar-form-field__control') ?? control),
        label: r(field.querySelector('label .coar-form-field__label-text')),
        trigger: r(field.querySelector('.coar-popover-trigger')),
      };
    }
    out.actions = Array.from(document.querySelectorAll('[data-actions] button')).map(r);
    return out;
  }, KEYS) as Promise<Record<string, Record<string, { x: number; y: number; w: number; h: number } | null>>>;
}

type Boxes = Awaited<ReturnType<typeof boxes>>;
/**
 * Controls, fields, label widths and actions keep their boxes: without a status the
 * icon's place stays free at the end of the label row, so a label wraps the same way
 * with and without the icon. Returns labels whose line count changed (expected none).
 */
const stable = (a: Boxes, b: Boxes, label = true) => {
  const wraps = KEYS.filter((k) => a[k].label && b[k].label && a[k].label!.h !== b[k].label!.h);
  for (const k of KEYS) {
    expect(b[k].control, k + ' control').toEqual(a[k].control);
    expect(b[k].field, k + ' field').toEqual(a[k].field);
    if (label && a[k].label) {
      expect(b[k].label!.w, k + ' label width').toBe(a[k].label!.w);
      expect(b[k].label!.h, k + ' label lines').toBe(a[k].label!.h);
    }
  }
  expect(b.actions).toEqual(a.actions);
  return wraps;
};

for (const preset of [null, 'calm-workspace'] as const) {
  for (const mode of ['light', 'dark'] as const) {
    const name = `${preset ?? 'existing'}-${mode}`;

    test(`geometry, look and focus with 0, 1 and 5 errors · ${name}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width: 1280, height: 900 });
      await mount(page, mode, preset);
      const result: Record<string, unknown> = {};
      // Columns of at least 240 px at 960, 640 and 390 px; a dense form with 160 px
      // columns at 390 px, where long labels only just fit.
      for (const [width, min] of [['960px', '240px'], ['640px', '240px'], ['390px', '240px'], ['390px', '160px'], ['300px', '160px']]) {
        await probe(page, (p) => p.reset());
        await page.evaluate(([w, m]) => window.__ffProbe!.set({ width: w, min: m, trigger: 'click' }), [width, min]);
        const none = await boxes(page);
        // One error: only the quantity is wrong.
        await page.evaluate((v) => {
          window.__ffProbe!.fill({ ...v, quantity: '0' });
          window.__ffProbe!.validate();
        }, VALID);
        await expect(icon(page, 'quantity')).toBeVisible();
        const one = await boxes(page);
        expect(stable(none, one)).toEqual([]);
        // Five labelled fields wrong (the field without a label stays valid).
        await page.evaluate((v) => {
          window.__ffProbe!.reset();
          window.__ffProbe!.fill({ code: v.code });
          window.__ffProbe!.validate();
        }, VALID);
        for (const k of Object.keys(LABELS)) await expect(icon(page, k)).toBeVisible();
        const five = await boxes(page);
        const five5 = stable(none, five);
        // The default trigger: the same icon, the label moves by the same amount
        // (variant A). Its taller trigger row is recorded, not asserted.
        await page.evaluate(() => window.__ffProbe!.set({ trigger: 'both' }));
        await expect(page.locator('[data-ff-probe] .coar-form-field__status-button')).toHaveCount(0);
        const both = await boxes(page);
        const bothShift: Record<string, unknown> = {};
        for (const k of Object.keys(LABELS)) {
          expect(both[k].label!.x, k + ' label x, both vs click').toBe(five[k].label!.x);
          expect(both[k].trigger!.x, k + ' icon x, both vs click').toBe(five[k].trigger!.x);
          bothShift[k] = {
            trigger: [both[k].trigger!.h, five[k].trigger!.h],
            controlY: Math.round((both[k].control!.y - five[k].control!.y) * 100) / 100,
          };
        }
        await page.evaluate(() => window.__ffProbe!.set({ trigger: 'click' }));
        // Correct everything: back to the geometry without errors.
        await page.evaluate((v) => {
          window.__ffProbe!.fill(v);
          window.__ffProbe!.validate();
        }, VALID);
        await expect(page.locator('[data-ff-probe] .coar-form-field__status-button')).toHaveCount(1); // the hint
        const fixed = await boxes(page);
        expect(stable(none, fixed)).toEqual([]);
        const shift = Object.fromEntries(
          Object.keys(LABELS).map((k) => [
            k,
            {
              label: Math.round(((five[k].label?.x ?? 0) - (none[k].label?.x ?? 0)) * 100) / 100,
              lines: [none[k].label?.h, five[k].label?.h],
            },
          ]),
        );
        result[`${width}/${min}`] = { shift, five: five5, bothShift, icon: five.first.trigger };
      }
      // Icon before the label: on the same row, left of the label text.
      await page.evaluate(() => window.__ffProbe!.set({ width: '640px', min: '240px' }));
      // Only the first name is wrong; the address field is the clean reference.
      await page.evaluate((v) => {
        window.__ffProbe!.fill({ ...v, first: '' });
        window.__ffProbe!.validate();
      }, VALID);
      const look = await page.evaluate(async () => {
        await Promise.all(
          document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished),
        );
        const w = window as unknown as W;
        const field = document.querySelector('[data-field="first"]')!;
        const button = field.querySelector('button')!;
        const label = field.querySelector('label')!;
        const input = document.getElementById('ff-first')!;
        const frame = input.closest('.coar-input-frame')!;
        const clean = document.getElementById('ff-address')!.closest('.coar-input-frame')!;
        const s = (el: Element) => getComputedStyle(el);
        const svg = button.querySelector('svg')!;
        const surface = w.__surface(field);
        return {
          iconLeftOfLabel: button.getBoundingClientRect().right <= label.getBoundingClientRect().left,
          iconCentreToLabelCentre:
            Math.round(
              (button.getBoundingClientRect().top +
                button.getBoundingClientRect().height / 2 -
                (label.getBoundingClientRect().top + label.getBoundingClientRect().height / 2)) *
                100,
            ) / 100,
          iconColour: s(svg).color,
          iconContrast: w.__contrast(s(svg).color, surface),
          error: { border: s(frame).borderTopWidth, colour: s(frame).borderTopColor, bg: s(frame).backgroundColor },
          clean: { border: s(clean).borderTopWidth, colour: s(clean).borderTopColor, bg: s(clean).backgroundColor },
          labelColour: s(label).color,
          cleanLabelColour: s(document.querySelector('[data-field="address"] label')!).color,
          inputColour: s(input).color,
          cleanInputColour: s(document.getElementById('ff-address')!).color,
          errorBorderContrast: w.__contrast(s(frame).borderTopColor, surface),
          surface,
        };
      });
      expect(look.iconLeftOfLabel).toBe(true);
      expect(Math.abs(look.iconCentreToLabelCentre)).toBeLessThanOrEqual(3.5);
      expect(look.error.border).toBe(look.clean.border);
      expect(look.error.bg).toBe(look.clean.bg);
      expect(look.error.colour).not.toBe(look.clean.colour);
      expect(look.inputColour).toBe(look.cleanInputColour);
      expect(look.labelColour).toBe(look.cleanLabelColour);
      expect(look.iconContrast).toBeGreaterThanOrEqual(3);

      // Focus, by keyboard and after a save. The existing theme's focus role is weak on
      // its page (phase 1): there the probe sets it locally to the text colour, as the
      // docs demo does; the role of the theme itself is measured first and recorded.
      const ring = (selector: string) =>
        page.evaluate(async (selector) => {
          await Promise.all(
            document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished),
          );
          const w = window as unknown as W;
          const el = document.activeElement as HTMLElement;
          const target = selector === 'self' ? el : (el.closest(selector) as HTMLElement);
          const s = getComputedStyle(target);
          const frame = el.closest('.coar-input-frame');
          const f = frame ? getComputedStyle(frame) : null;
          return {
            focused: el.id || el.getAttribute('aria-label') || el.tagName,
            outline: `${s.outlineWidth} ${s.outlineStyle}`,
            offset: s.outlineOffset,
            contrast: s.outlineStyle === 'none' ? 0 : w.__contrast(s.outlineColor, w.__surface(target)),
            frameBorder: f ? f.borderTopColor : null,
            frame: f
              ? { width: f.borderTopWidth, colour: f.borderTopColor, shadow: f.boxShadow, bg: f.backgroundColor }
              : null,
          };
        }, selector);
      const control = '.coar-form-field__control';
      await page.locator('#ff-first').focus();
      await page.keyboard.press('Shift+Tab');
      await expect(icon(page, 'first')).toBeFocused();
      const themeRole = await ring('self');
      if (!preset) await page.evaluate(() => window.__ffProbe!.set({ focusRole: true }));
      await page.locator('#ff-first').blur();

      // After a failed save the first invalid field has focus: red border, ring outside.
      await page.evaluate(() => window.__ffProbe!.reset());
      await page.locator('[data-ff-probe]').getByRole('button', { name: 'Speichern' }).click();
      await expect(page.locator('#ff-first')).toBeFocused();
      const focusedBoxes = await boxes(page);
      await expect(popover(page)).toHaveCount(0);
      const focus: Record<string, Awaited<ReturnType<typeof ring>>> = { themeRole };
      focus.afterSave = await ring(control);
      // Keyboard: back to the icon, forward to the field, on to the select.
      await page.keyboard.press('Shift+Tab');
      await expect(icon(page, 'first')).toBeFocused();
      focus.icon = await ring('self');
      await page.keyboard.press('Tab');
      await expect(page.locator('#ff-first')).toBeFocused();
      focus.text = await ring(control);
      for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
      await expect(page.locator('[data-field="state"] [role="combobox"]')).toBeFocused();
      focus.select = await ring(control);
      // The checkbox keeps its own ring: no second one around its control.
      await page.locator('#ff-accept').focus();
      focus.checkbox = await ring(control);
      for (const key of ['afterSave', 'icon', 'text', 'select'] as const) {
        expect(focus[key].outline, key).toMatch(/^[2-9](\.\d+)?px solid$/);
        expect(focus[key].contrast, key).toBeGreaterThanOrEqual(3);
      }
      for (const key of ['afterSave', 'text', 'select'] as const) {
        expect(parseFloat(focus[key].offset), key).toBeGreaterThan(0);
        expect(focus[key].frameBorder, key + ' keeps the red border').not.toBe(look.clean.colour);
      }
      expect(focus.checkbox.outline).toMatch(/none$/);
      // The ring is an outline: with and without focus nothing moves.
      await page.evaluate(() => (document.activeElement as HTMLElement).blur());
      stable(focusedBoxes, await boxes(page));
      // The red border keeps its visible strength: the same 1 px, colour and fill as
      // without focus, no red inset shadow on top; the ring outside replaces it.
      const resting = await page.evaluate(async () => {
        await Promise.all(
          document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished),
        );
        return Object.fromEntries(
          ['ff-first', 'ff-state'].map((id) => {
            const f = getComputedStyle(document.getElementById(id)!.closest('.coar-input-frame')!);
            return [id, { width: f.borderTopWidth, colour: f.borderTopColor, shadow: f.boxShadow, bg: f.backgroundColor }];
          }),
        );
      });
      for (const [key, id] of [['afterSave', 'ff-first'], ['text', 'ff-first'], ['select', 'ff-state']] as const) {
        expect(focus[key].frame, key + ' frame while focused').toEqual(resting[id]);
        expect(resting[id].shadow, id).toBe('none');
      }
      // The default trigger keeps the frame's own focus state: red inset, no outer ring.
      await page.evaluate(() => window.__ffProbe!.set({ trigger: 'both' }));
      await page.locator('#ff-first').focus();
      focus.defaultTrigger = await ring(control);
      expect(focus.defaultTrigger.outline).toMatch(/none$/);
      expect(focus.defaultTrigger.frame!.shadow).toMatch(/inset/);
      await page.evaluate(() => window.__ffProbe!.set({ trigger: 'click' }));
      record(`form-field-status-${name}`, { result, look, focus });
    });
  }
}

for (const mode of ['light', 'dark'] as const) {
  test(`opens only on deliberate activation · calm-${mode}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mount(page, mode, 'calm-workspace');
    // Save with empty fields: errors appear, focus goes to the first one, nothing opens.
    await page.locator('[data-ff-probe]').getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('#ff-first')).toBeFocused();
    await expect(page.locator('#ff-first')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#ff-first')).toHaveAccessibleDescription(/Vorname fehlt\./);
    await expect(icon(page, 'first')).toHaveAttribute('aria-expanded', 'false');
    // One alert per error, none in a panel.
    await expect(page.locator('[data-ff-probe] [role="alert"]')).toHaveCount(6);
    const submits = await page.evaluate(() => window.__ffProbe!.submits());

    // Hover and keyboard focus open nothing.
    await icon(page, 'first').hover();
    await page.waitForTimeout(300);
    await expect(popover(page)).toHaveCount(0);
    await page.keyboard.press('Shift+Tab');
    await expect(icon(page, 'first')).toBeFocused();
    await page.waitForTimeout(150);
    await expect(popover(page)).toHaveCount(0);

    // Enter and Space toggle; Escape closes; focus stays on the icon; no submit.
    await page.keyboard.press('Enter');
    await expect(popover(page)).toContainText('Vorname fehlt.');
    await expect(icon(page, 'first')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Enter');
    await expect(popover(page)).toHaveCount(0);
    await page.keyboard.press('Space');
    await expect(popover(page)).toHaveCount(1);
    await page.keyboard.press('Space');
    await expect(popover(page)).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(popover(page)).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(popover(page)).toHaveCount(0);
    await expect(icon(page, 'first')).toBeFocused();
    expect(await page.evaluate(() => window.__ffProbe!.submits())).toBe(submits);

    // Click toggles; an outside click closes; values stay.
    await page.locator('#ff-address').fill('Teil');
    await icon(page, 'state').click();
    await expect(popover(page)).toContainText('Status wählen.');
    await expect(popover(page).locator('[role="alert"]')).toHaveCount(0);
    // The panel is the one named dialog, and the icon points to it.
    const named = page.getByRole('dialog', { name: 'Details for Status' });
    await expect(named).toBeVisible();
    await expect(named).toHaveClass(/coar-popover-panel/);
    await expect(icon(page, 'state')).toHaveAttribute('aria-controls', (await named.getAttribute('id'))!);
    await expect(page.locator('.coar-overlay-host[role]')).toHaveCount(0);
    await expect(page.locator('.coar-overlay-host [role="dialog"]')).toHaveCount(1);
    await icon(page, 'state').click();
    await expect(popover(page)).toHaveCount(0);
    await expect(icon(page, 'state')).not.toHaveAttribute('aria-controls');
    await icon(page, 'state').click();
    await expect(popover(page)).toHaveCount(1);
    await page.locator('[data-ff-probe]').click({ position: { x: 4, y: 4 } });
    await expect(popover(page)).toHaveCount(0);
    await expect(page.locator('#ff-address')).toHaveValue('Teil');

    // Next to a checkbox: the icon opens, the checkbox stays as it was.
    await icon(page, 'accept').click();
    await expect(popover(page)).toContainText('Bitte bestätigen.');
    await expect(page.locator('#ff-accept')).not.toBeChecked();
    await icon(page, 'accept').click();
    await expect(popover(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.__ffProbe!.submits())).toBe(submits);

    // Corrected while open: with a hint left the panel updates, without one it goes.
    await icon(page, 'quantity').focus();
    await page.keyboard.press('Enter');
    await expect(popover(page)).toContainText('1 bis 500 Stück');
    await expect(popover(page)).toContainText('zwischen 1 und 500');
    await page.evaluate(() => {
      window.__ffProbe!.fill({ quantity: '12' });
      window.__ffProbe!.validate();
    });
    await expect(popover(page)).toContainText('1 bis 500 Stück');
    await expect(popover(page)).not.toContainText('zwischen 1 und 500');
    await page.keyboard.press('Escape');
    await icon(page, 'first').focus();
    await page.keyboard.press('Enter');
    await expect(popover(page)).toHaveCount(1);
    await page.evaluate(() => {
      window.__ffProbe!.fill({ first: 'Jana' });
      window.__ffProbe!.validate();
    });
    await expect(popover(page)).toHaveCount(0);
    await expect(icon(page, 'first')).toHaveCount(0);
    await expect(page.locator('#ff-first')).toBeFocused();
    await expect(page.locator('#ff-first')).toHaveValue('Jana');
    await expect(page.locator('#ff-quantity')).toHaveValue('12');

    // Long and several messages stay inside the viewport and wrap.
    await page.evaluate(() => {
      window.__ffProbe!.set({ long: true });
      window.__ffProbe!.fill({ address: '' });
      window.__ffProbe!.validate();
    });
    await icon(page, 'address').click();
    await expect(popover(page)).toContainText('Postfächer werden nicht beliefert.');
    const panel = await popover(page).boundingBox();
    expect(panel!.x).toBeGreaterThanOrEqual(0);
    expect(panel!.x + panel!.width).toBeLessThanOrEqual(1280);
    expect(panel!.height).toBeGreaterThan(60);

    // Without a label: no icon, the input is still marked and described.
    await expect(page.locator('[data-field="code"] button')).toHaveCount(0);
    await expect(page.locator('#ff-code')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#ff-code')).toHaveAccessibleDescription(/Kennung fehlt\./);

    // Disabled: an open panel closes, the icon is out of reach, re-enabling restores it.
    await page.keyboard.press('Escape');
    await icon(page, 'quantity').focus();
    await page.keyboard.press('Enter');
    await expect(popover(page)).toHaveCount(1);
    await page.evaluate(() => window.__ffProbe!.set({ disabled: true }));
    await expect(popover(page)).toHaveCount(0);
    await expect(icon(page, 'quantity')).toBeDisabled();
    await expect(icon(page, 'quantity')).not.toBeFocused();
    await page.locator('#ff-address').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(icon(page, 'address')).not.toBeFocused();
    await expect(page.locator('[data-ff-probe] .coar-form-field__status-button:focus')).toHaveCount(0);
    await expect(popover(page)).toHaveCount(0);
    await page.evaluate(() => window.__ffProbe!.set({ disabled: false }));
    await expect(icon(page, 'quantity')).toBeEnabled();
    await icon(page, 'quantity').focus();
    await page.keyboard.press('Enter');
    await expect(popover(page)).toHaveCount(1);
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => window.__ffProbe!.submits())).toBe(submits);
    record(`form-field-status-interaction-calm-${mode}`, { panel, submits });
  });
}

test('inside a dialog: the icon toggles its popover, the dialog stays', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount(page, 'light', 'calm-workspace');
  await page.locator('[data-open-dialog]').click();
  const dialog = page.getByRole('dialog', { name: 'Menge ändern' });
  await expect(dialog).toBeVisible();
  await page.locator('[data-dialog-save]').click();
  await expect(page.locator('#ff-dialog-qty')).toBeFocused();
  await expect(page.locator('#ff-dialog-qty')).toHaveAttribute('aria-invalid', 'true');
  await expect(popover(page)).toHaveCount(0);
  // The focus ring outside the red border is not cut off by the dialog's scroll area.
  const clip = await page.evaluate(() => {
    const control = document.getElementById('ff-dialog-qty')!.closest('.coar-form-field__control')!;
    const s = getComputedStyle(control);
    const reach = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
    const r = control.getBoundingClientRect();
    let box = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
    for (let n = control.parentElement; n; n = n.parentElement) {
      const o = getComputedStyle(n);
      if (o.overflowX !== 'visible' || o.overflowY !== 'visible') {
        box = n.getBoundingClientRect();
        break;
      }
    }
    return {
      outline: s.outlineStyle,
      shadow: getComputedStyle(control.querySelector('.coar-input-frame')!).boxShadow,
      inside:
        r.left - reach >= box.left &&
        r.top - reach >= box.top &&
        r.right + reach <= box.right &&
        r.bottom + reach <= box.bottom,
    };
  });
  expect(clip).toEqual({ outline: 'solid', shadow: 'none', inside: true });
  // Measured once the dialog has finished opening, which scales it.
  await dialog.evaluate((element) => Promise.all(
    document.getAnimations().filter(({ effect }) => (effect as KeyframeEffect).target?.contains(element)).map(({ finished }) => finished),
  ));
  const save = await page.locator('[data-dialog-save]').boundingBox();
  const button = dialog.getByRole('button', { name: 'Show details for Menge' });
  const unnamedDialogs = () =>
    page.evaluate(
      () =>
        Array.from(document.querySelectorAll('[role="dialog"]')).filter(
          (d) => !d.getAttribute('aria-label') && !d.getAttribute('aria-labelledby'),
        ).length,
    );
  // The task dialog's own overlay host has an unnamed dialog role (CoarDialog, not part
  // of this change); opening the status panel must not add one.
  const unnamedBefore = await unnamedDialogs();
  await button.click();
  await expect(popover(page)).toContainText('zwischen 1 und 500');
  await expect(dialog).toBeVisible();
  // Two named dialogs: the task dialog and the status panel the icon controls.
  const status = page.getByRole('dialog', { name: 'Details for Menge' });
  await expect(status).toBeVisible();
  await expect(button).toHaveAttribute('aria-controls', (await status.getAttribute('id'))!);
  expect(await unnamedDialogs()).toBe(unnamedBefore);
  record('form-field-status-dialog-roles', { unnamedBefore, unnamedOpen: await unnamedDialogs() });
  await page.keyboard.press('Escape');
  await expect(popover(page)).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(popover(page)).toHaveCount(1);
  await expect(page.locator('[data-dialog-form]')).toHaveAttribute('data-saved', '1');
  await dialog.getByText('Menge ändern').click();
  await expect(popover(page)).toHaveCount(0);
  await expect(dialog).toBeVisible();
  expect(await page.locator('[data-dialog-save]').boundingBox()).toEqual(save);
  await page.locator('#ff-dialog-qty').fill('5');
  await page.locator('[data-dialog-save]').click();
  await expect(button).toHaveCount(0);
  await expect(page.locator('#ff-dialog-qty')).toHaveValue('5');
});

test('the control takes focus back, not the prefix action before it', async ({ page }) => {
  await mount(page, 'light', 'calm-workspace');
  await page.evaluate(() => window.__ffProbe!.set({ prefix: true, amountError: 'Betrag fehlt.' }));
  const probe = page.locator('[data-prefix-probe]');
  const result: Record<string, unknown> = {};
  for (const key of ['own', 'field'] as const) {
    const field = probe.locator(`[data-amount="${key}"]`);
    const input = field.locator('input');
    await expect(input).toHaveAttribute('id', key === 'own' ? 'own-amount' : 'ff-amount');
    // The prefix action really comes before the input in the DOM.
    const before = await field.evaluate(
      (el) =>
        !!(
          el.querySelector('[data-prefix-action]')!.compareDocumentPosition(el.querySelector('input')!) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ),
    );
    expect(before).toBe(true);
    // By keyboard onto the icon, then the error is fixed: focus goes to the input.
    await input.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    const icon = field.getByRole('button', { name: /^Show details for Betrag/ });
    await expect(icon).toBeFocused();
    await page.evaluate(() => window.__ffProbe!.set({ amountError: '' }));
    await expect(icon).toHaveCount(0);
    await expect(input).toBeFocused();
    result[key] = await page.evaluate(() => document.activeElement?.id);
    await page.evaluate(() => window.__ffProbe!.set({ amountError: 'Betrag fehlt.' }));
  }
  record('form-field-status-prefix-focus', result);
});

test('default trigger is unchanged: hover peeks, no button', async ({ page }) => {
  await mount(page, 'light', null);
  await page.evaluate(() => {
    window.__ffProbe!.set({ trigger: 'both' });
    window.__ffProbe!.validate();
  });
  await expect(page.locator('[data-field] button.coar-form-field__status-button')).toHaveCount(0);
  await page.locator('[data-field="first"] .coar-popover-trigger').hover();
  await expect(popover(page)).toContainText('Vorname fehlt.');
});

test('touch: tapping the icon toggles, tapping outside closes, the form stays @touch', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'touch profiles only');
  await mount(page, 'light', 'calm-workspace');
  await page.evaluate(() => window.__ffProbe!.set({ width: '100%' }));
  const before = await boxes(page);
  await page.locator('[data-ff-probe]').getByRole('button', { name: 'Speichern' }).tap();
  await expect(page.locator('#ff-first')).toHaveAttribute('aria-invalid', 'true');
  await expect(popover(page)).toHaveCount(0);
  const geometry = stable(before, await boxes(page));
  await icon(page, 'quantity').tap();
  await expect(popover(page)).toContainText('zwischen 1 und 500');
  await icon(page, 'quantity').tap();
  await expect(popover(page)).toHaveCount(0);
  await icon(page, 'accept').tap();
  await expect(popover(page)).toContainText('Bitte bestätigen.');
  await expect(page.locator('#ff-accept')).not.toBeChecked();
  await page.locator('[data-ff-probe]').tap({ position: { x: 4, y: 4 } });
  await expect(popover(page)).toHaveCount(0);
  await page.locator('#ff-quantity').tap();
  await expect(popover(page)).toHaveCount(0);
  // The hit area reaches 4 px beyond the 16 px glyph.
  const hit = await page.evaluate(() => {
    const b = document.querySelector('[data-field="quantity"] button')!.getBoundingClientRect();
    const at = (x: number, y: number) =>
      document.elementFromPoint(x, y)?.closest('button') ===
      document.querySelector('[data-field="quantity"] button');
    return { w: b.width, h: b.height, left: at(b.left - 3, b.top + b.height / 2), top: at(b.left + b.width / 2, b.top - 3) };
  });
  expect(hit.left && hit.top).toBe(true);
  record(`form-field-status-touch-${test.info().project.name}`, { hit, geometry });
});
