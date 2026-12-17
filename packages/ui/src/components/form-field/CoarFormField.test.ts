import { afterEach, describe, it, expect, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, inject, nextTick, watch } from 'vue';
import CoarFormField from './CoarFormField.vue';
import CoarPopover from '../popover/CoarPopover.vue';
import CoarCheckbox from '../checkbox/CoarCheckbox.vue';
import CoarTextInput from '../text-input/CoarTextInput.vue';
import CoarOverlayHost from '../overlay/CoarOverlayHost.vue';
import {
  CoarOverlayPlugin,
  OVERLAY_SERVICE_KEY,
  _resetOverlayServiceForTests,
  getOverlayService,
} from '../overlay/useOverlay';
import { FORM_FIELD_INJECTION_KEY } from './constants';

// Helper child component that exposes injected FormField context
const InjectionProbe = defineComponent({
  setup() {
    const formField = inject(FORM_FIELD_INJECTION_KEY, undefined);
    return { formField };
  },
  template: `<div>
    <span class="probe-id">{{ formField?.inputId.value }}</span>
    <span class="probe-msg-id">{{ formField?.messageId.value }}</span>
    <span class="probe-error">{{ formField?.hasError.value }}</span>
    <span class="probe-disabled">{{ formField?.disabled.value }}</span>
  </div>`,
});

function mountField(props: Record<string, unknown> = {}, slotContent = '<input />') {
  return mount(CoarFormField, {
    props,
    slots: { default: slotContent },
    attachTo: document.body,
  });
}

describe('CoarFormField', () => {
  describe('rendering', () => {
    it('renders default slot content', () => {
      const wrapper = mountField({}, '<input class="my-input" />');
      expect(wrapper.find('.my-input').exists()).toBe(true);
    });

    it('renders label when provided', () => {
      const wrapper = mountField({ label: 'Email' });
      const label = wrapper.find('.coar-form-field__label');
      expect(label.exists()).toBe(true);
      expect(label.text()).toContain('Email');
    });

    it('does not render label when not provided', () => {
      const wrapper = mountField();
      expect(wrapper.find('.coar-form-field__label').exists()).toBe(false);
    });

    it('shows required asterisk when required is true', () => {
      const wrapper = mountField({ label: 'Name', required: true });
      expect(wrapper.find('.coar-form-field__required').exists()).toBe(true);
      expect(wrapper.find('.coar-form-field__required').text()).toBe('*');
    });

    it('does not show required asterisk when not required', () => {
      const wrapper = mountField({ label: 'Name' });
      expect(wrapper.find('.coar-form-field__required').exists()).toBe(false);
    });

    it.each([
      ['stacked', 'before'],
      ['stacked', 'after'],
      ['inline', 'before'],
      ['inline', 'after'],
    ] as const)('renders layout=%s with labelPosition=%s', (layout, labelPosition) => {
      const wrapper = mountField({ label: 'Name', layout, labelPosition });
      const host = wrapper.find('.coar-form-field');
      expect(host.classes()).toContain(`coar-form-field--${layout}`);
      expect(host.classes()).toContain(`coar-form-field--label-${labelPosition}`);
    });

    it('defaults to stacked with the label before the control', () => {
      const host = mountField({ label: 'Name' }).find('.coar-form-field');
      expect(host.classes()).toContain('coar-form-field--stacked');
      expect(host.classes()).toContain('coar-form-field--label-before');
    });

    it('places the status trigger before or after the native label to match labelPosition', () => {
      const before = mountField({ label: 'Name', hint: 'Help', labelPosition: 'before' });
      const after = mountField({ label: 'Name', hint: 'Help', labelPosition: 'after' });
      const beforeChildren = Array.from(
        before.find('.coar-form-field__label-cluster').element.children,
      );
      const afterChildren = Array.from(
        after.find('.coar-form-field__label-cluster').element.children,
      );
      expect(beforeChildren[0]?.classList.contains('coar-form-field__status-popover')).toBe(true);
      expect(afterChildren.at(-1)?.classList.contains('coar-form-field__status-popover')).toBe(
        true,
      );
      expect(before.find('label .coar-form-field__status-popover').exists()).toBe(false);
      expect(after.find('label .coar-form-field__status-popover').exists()).toBe(false);
    });
  });

  describe('status icon — severity selection', () => {
    it('does NOT render the icon when no status is set', () => {
      const wrapper = mountField({ label: 'Email' });
      expect(wrapper.find('.coar-form-field__status-icon').exists()).toBe(false);
    });

    it('renders a grey info icon when only hint is set', () => {
      const wrapper = mountField({ label: 'Email', hint: 'We never share your email.' });
      const icon = wrapper.find('.coar-form-field__status-icon');
      expect(icon.exists()).toBe(true);
      expect(icon.classes()).toContain('coar-form-field__status-icon--hint');
    });

    it('renders an orange triangle-alert icon when only warning is set', () => {
      const wrapper = mountField({ label: 'Email', warning: 'Looks unusual.' });
      const icon = wrapper.find('.coar-form-field__status-icon');
      expect(icon.exists()).toBe(true);
      expect(icon.classes()).toContain('coar-form-field__status-icon--warning');
    });

    it('renders a red circle-alert icon when error is set', () => {
      const wrapper = mountField({ label: 'Email', error: 'Required' });
      const icon = wrapper.find('.coar-form-field__status-icon');
      expect(icon.exists()).toBe(true);
      expect(icon.classes()).toContain('coar-form-field__status-icon--error');
    });

    it('error severity wins over warning + hint combined', () => {
      const wrapper = mountField({
        label: 'Email',
        hint: 'h',
        warning: 'w',
        error: 'e',
      });
      expect(wrapper.find('.coar-form-field__status-icon').classes()).toContain(
        'coar-form-field__status-icon--error',
      );
    });

    it('warning severity wins over hint when no error', () => {
      const wrapper = mountField({
        label: 'Email',
        hint: 'h',
        warning: 'w',
      });
      expect(wrapper.find('.coar-form-field__status-icon').classes()).toContain(
        'coar-form-field__status-icon--warning',
      );
    });

    it('rules with only unfulfilled pending items → grey hint icon', () => {
      // No success items in the popover yet (nothing's fulfilled), only
      // pending ○ entries → grey info. Same whether or not the user has
      // started typing (the icon's color is "what the popover looks like",
      // not "have you interacted yet").
      const wrapper = mountField({
        label: 'Password',
        rules: [{ label: 'At least 8 chars', fulfilled: false }],
      });
      const icon = wrapper.find('.coar-form-field__status-icon');
      expect(icon.exists()).toBe(true);
      expect(icon.classes()).toContain('coar-form-field__status-icon--hint');
    });

    it('any fulfilled checklist rule → green success icon (popover has a ✓)', () => {
      // The severity model is "highest severity visible in the popover".
      // Once a ✓ shows up, the icon flips green even if other rules are
      // still pending. Positive reinforcement — the hover popover still
      // reveals the unfulfilled rules as ○ for "could do more".
      const wrapper = mountField({
        label: 'Password',
        rules: [
          { label: 'At least 8 chars', fulfilled: true },
          { label: 'Has uppercase', fulfilled: false },
        ],
      });
      expect(wrapper.find('.coar-form-field__status-icon').classes()).toContain(
        'coar-form-field__status-icon--success',
      );
    });

    it('all rules fulfilled → green success icon', () => {
      const wrapper = mountField({
        label: 'Password',
        rules: [
          { label: 'At least 8 chars', fulfilled: true },
          { label: 'Has uppercase', fulfilled: true },
        ],
      });
      expect(wrapper.find('.coar-form-field__status-icon').classes()).toContain(
        'coar-form-field__status-icon--success',
      );
    });

    it('error severity wins over success — even if some rules are fulfilled', () => {
      const wrapper = mountField({
        label: 'Password',
        rules: [{ label: 'At least 8 chars', fulfilled: true }],
        error: 'Server rejected this password',
      });
      expect(wrapper.find('.coar-form-field__status-icon').classes()).toContain(
        'coar-form-field__status-icon--error',
      );
    });

    it('rule with whenFail=error + unfulfilled → red error severity', () => {
      // Live-validation pattern: max-length check that flips to error the
      // moment the user types past the limit.
      const wrapper = mountField({
        label: 'Title',
        rules: [{ label: 'Max 20 characters', fulfilled: false, whenFail: 'error' }],
      });
      expect(wrapper.find('.coar-form-field__status-icon').classes()).toContain(
        'coar-form-field__status-icon--error',
      );
    });

    it('rule with whenFail=warning + unfulfilled → orange warning severity', () => {
      const wrapper = mountField({
        label: 'URL',
        rules: [{ label: 'Tracking params detected', fulfilled: false, whenFail: 'warning' }],
      });
      expect(wrapper.find('.coar-form-field__status-icon').classes()).toContain(
        'coar-form-field__status-icon--warning',
      );
    });

    it('rule with whenPass=hide that is fulfilled does NOT trigger success', () => {
      // Pure live-validation: when satisfied, no popover item, no icon
      // ("no problem" is the natural state — nothing to celebrate).
      const wrapper = mountField({
        label: 'Title',
        rules: [{ label: 'Max 20 chars', fulfilled: true, whenPass: 'hide', whenFail: 'error' }],
      });
      expect(wrapper.find('.coar-form-field__status-icon').exists()).toBe(false);
    });

    it('mixing checklist + live-error rules: error wins over success', () => {
      const wrapper = mountField({
        label: 'Password',
        rules: [
          { label: 'At least 8 chars', fulfilled: true }, // checklist, fulfilled → ✓
          { label: 'No spaces', fulfilled: false, whenFail: 'error' }, // live error
        ],
      });
      expect(wrapper.find('.coar-form-field__status-icon').classes()).toContain(
        'coar-form-field__status-icon--error',
      );
    });

    it('rule with whenFail=error contributes to hasError injection (drives aria-invalid)', () => {
      const wrapper = mount(CoarFormField, {
        props: {
          label: 'Title',
          rules: [{ label: 'Max 20 chars', fulfilled: false, whenFail: 'error' }],
        },
        slots: { default: InjectionProbe },
        attachTo: document.body,
      });
      expect(wrapper.find('.probe-error').text()).toBe('true');
    });

    it('X-of-Y pattern: aggregate fulfilled + some pending unfulfilled → green (any ✓ wins)', () => {
      // The aggregate validity-gate passes (hidden via whenPass='hide').
      // 3 individual rules fulfilled, 1 unfulfilled. Popover has 3 ✓ + 1 ○.
      // Severity: highest visible = success → green icon. The ○ still
      // shows in the popover for "could do more" detail.
      const wrapper = mountField({
        label: 'Password',
        rules: [
          { label: 'Uppercase', fulfilled: true },
          { label: 'Lowercase', fulfilled: true },
          { label: 'Digit', fulfilled: true },
          { label: 'Symbol', fulfilled: false },
          {
            label: 'At least 3 of these',
            fulfilled: true,
            whenPass: 'hide',
            whenFail: 'error',
          },
        ],
      });
      expect(wrapper.find('.coar-form-field__status-icon').classes()).toContain(
        'coar-form-field__status-icon--success',
      );
    });
  });

  // The popover panel is its own component (CoarFormFieldStatusPanel) so the
  // section layout is testable without the overlay service. CoarFormField
  // just feeds it the same props it normalizes for the SR-only spans.
  describe('CoarFormFieldStatusPanel — popover content', () => {
    it('renders only a hint section when only hint is set', async () => {
      const Panel = (await import('./CoarFormFieldStatusPanel.vue')).default;
      const wrapper = mount(Panel, {
        props: { hint: 'Help', rules: [], errors: [], warnings: [] },
      });
      const sections = wrapper.findAll('.coar-form-field__status-section');
      expect(sections.length).toBe(1);
      expect(sections[0].classes()).toContain('coar-form-field__status-section--hint');
      expect(sections[0].find('.coar-form-field__status-section-icon').exists()).toBe(true);
      expect(sections[0].text()).toContain('Help');
    });

    it('renders an error section that lists every error', async () => {
      const Panel = (await import('./CoarFormFieldStatusPanel.vue')).default;
      const wrapper = mount(Panel, {
        props: {
          hint: '',
          rules: [],
          errors: ['Too short', 'Needs an uppercase letter'],
          warnings: [],
        },
      });
      const errorSection = wrapper.find('.coar-form-field__status-section--error');
      expect(errorSection.exists()).toBe(true);
      expect(errorSection.find('.coar-form-field__status-section-icon').exists()).toBe(true);
      const items = errorSection.findAll('.coar-form-field__status-section-body > p');
      expect(items.length).toBe(2);
      expect(items[0].text()).toBe('Too short');
      expect(items[1].text()).toBe('Needs an uppercase letter');
    });

    it('renders a warning section that lists every warning', async () => {
      const Panel = (await import('./CoarFormFieldStatusPanel.vue')).default;
      const wrapper = mount(Panel, {
        props: {
          hint: '',
          rules: [],
          errors: [],
          warnings: ['Heads up', 'Also note this'],
        },
      });
      const warningSection = wrapper.find('.coar-form-field__status-section--warning');
      expect(warningSection.exists()).toBe(true);
      expect(warningSection.find('.coar-form-field__status-section-icon').exists()).toBe(true);
      const items = warningSection.findAll('.coar-form-field__status-section-body > p');
      expect(items.length).toBe(2);
    });

    it('renders hint → error → warning sections in priority DOM order when all three are set', async () => {
      const Panel = (await import('./CoarFormFieldStatusPanel.vue')).default;
      const wrapper = mount(Panel, {
        props: {
          hint: 'Help',
          rules: [],
          errors: ['Bad'],
          warnings: ['Uneasy'],
        },
      });
      const sections = wrapper.findAll('.coar-form-field__status-section');
      expect(sections.length).toBe(3);
      expect(sections[0].classes()).toContain('coar-form-field__status-section--hint');
      expect(sections[1].classes()).toContain('coar-form-field__status-section--error');
      expect(sections[2].classes()).toContain('coar-form-field__status-section--warning');
    });

    it('section icons have aria-hidden so the popover text is read once, not twice', async () => {
      const Panel = (await import('./CoarFormFieldStatusPanel.vue')).default;
      const wrapper = mount(Panel, {
        props: { hint: '', rules: [], errors: ['Bad'], warnings: [] },
      });
      const icon = wrapper.find('.coar-form-field__status-section-icon');
      expect(icon.attributes('aria-hidden')).toBe('true');
    });

    it('renders nothing when all three are empty', async () => {
      const Panel = (await import('./CoarFormFieldStatusPanel.vue')).default;
      const wrapper = mount(Panel, {
        props: { hint: '', rules: [], errors: [], warnings: [] },
      });
      expect(wrapper.findAll('.coar-form-field__status-section').length).toBe(0);
      expect(wrapper.findAll('.coar-form-field__status-rules').length).toBe(0);
    });

    it('renders a rules checklist with check/circle per item', async () => {
      const Panel = (await import('./CoarFormFieldStatusPanel.vue')).default;
      const wrapper = mount(Panel, {
        props: {
          hint: '',
          rules: [
            { label: 'At least 8 chars', fulfilled: true },
            { label: 'Has uppercase', fulfilled: false },
          ],
          errors: [],
          warnings: [],
        },
      });
      const items = wrapper.findAll('.coar-form-field__status-rule');
      expect(items.length).toBe(2);
      expect(items[0].classes()).toContain('coar-form-field__status-rule--fulfilled');
      expect(items[1].classes()).not.toContain('coar-form-field__status-rule--fulfilled');
      expect(items[0].text()).toContain('At least 8 chars');
      expect(items[1].text()).toContain('Has uppercase');
    });

    it('rules section sits between hint and errors in DOM order', async () => {
      const Panel = (await import('./CoarFormFieldStatusPanel.vue')).default;
      const wrapper = mount(Panel, {
        props: {
          hint: 'Help',
          rules: [{ label: 'r', fulfilled: false }],
          errors: ['e'],
          warnings: ['w'],
        },
      });
      // Order in panel children: hint section, rules ul, error section, warning section.
      const panel = wrapper.find('.coar-form-field__status-panel').element;
      const directChildren = Array.from(panel.children);
      expect(directChildren[0]?.classList.contains('coar-form-field__status-section--hint')).toBe(
        true,
      );
      expect(directChildren[1]?.classList.contains('coar-form-field__status-rules')).toBe(true);
      expect(directChildren[2]?.classList.contains('coar-form-field__status-section--error')).toBe(
        true,
      );
      expect(
        directChildren[3]?.classList.contains('coar-form-field__status-section--warning'),
      ).toBe(true);
    });
  });

  describe('error/warning — string and array forms', () => {
    it('accepts a single string error', () => {
      const wrapper = mountField({ label: 'Email', error: 'Required' });
      const srSpans = wrapper.findAll('.coar-form-field__sr-only[role="alert"]');
      expect(srSpans.length).toBe(1);
      expect(srSpans[0].text()).toBe('Required');
    });

    it('accepts an array of errors', () => {
      const wrapper = mountField({
        label: 'Password',
        error: ['Too short', 'Needs an uppercase letter'],
      });
      const srSpans = wrapper.findAll('.coar-form-field__sr-only[role="alert"]');
      expect(srSpans.length).toBe(2);
      expect(srSpans[0].text()).toBe('Too short');
      expect(srSpans[1].text()).toBe('Needs an uppercase letter');
    });

    it('treats an empty string error as no error', () => {
      const wrapper = mountField({ label: 'Email', error: '' });
      expect(wrapper.find('.coar-form-field__status-icon').exists()).toBe(false);
    });

    it('treats an empty array error as no error', () => {
      const wrapper = mountField({ label: 'Email', error: [] });
      expect(wrapper.find('.coar-form-field__status-icon').exists()).toBe(false);
    });

    it('filters empty strings out of an array error', () => {
      const wrapper = mountField({ label: 'Email', error: ['Required', ''] });
      const srSpans = wrapper.findAll('.coar-form-field__sr-only[role="alert"]');
      expect(srSpans.length).toBe(1);
    });

    it('accepts warning in both string and array forms', () => {
      const a = mountField({ label: 'A', warning: 'Heads up' });
      const b = mountField({ label: 'B', warning: ['Heads up', 'Also note'] });
      // Warnings are not role=alert — they render as plain sr-only spans.
      expect(
        a.findAll('.coar-form-field__sr-only').filter((s) => s.attributes('role') !== 'alert')
          .length,
      ).toBe(1);
      expect(
        b.findAll('.coar-form-field__sr-only').filter((s) => s.attributes('role') !== 'alert')
          .length,
      ).toBe(2);
    });
  });

  describe('hint', () => {
    it('does not render the hint sr-only span when no hint is set', () => {
      const wrapper = mountField({ label: 'Email' });
      // No sr-only spans at all when nothing is set.
      expect(wrapper.findAll('.coar-form-field__sr-only').length).toBe(0);
    });

    it('renders a sr-only span for the hint (no role=alert)', () => {
      const wrapper = mountField({ label: 'Email', hint: 'Help text' });
      const spans = wrapper.findAll('.coar-form-field__sr-only');
      expect(spans.length).toBe(1);
      expect(spans[0].text()).toBe('Help text');
      expect(spans[0].attributes('role')).toBeUndefined();
    });

    it('does NOT render an inline hint row below the input (moved to popover)', () => {
      const wrapper = mountField({ label: 'Email', hint: 'Help text' });
      expect(wrapper.find('.coar-form-field__hint').exists()).toBe(false);
    });
  });

  describe('accessibility', () => {
    it('label has for attribute pointing to inputId', () => {
      const wrapper = mountField({ label: 'Email' });
      const label = wrapper.find('.coar-form-field__label');
      const forAttr = label.attributes('for');
      expect(forAttr).toBeTruthy();
      expect(forAttr).toContain('coar-field-');
    });

    it('label has id for aria-labelledby', () => {
      const wrapper = mountField({ label: 'Email' });
      const label = wrapper.find('.coar-form-field__label');
      expect(label.attributes('id')).toContain('-label');
    });

    it('messageId aggregates hint + every error + every warning id (space-separated)', () => {
      const wrapper = mount(CoarFormField, {
        props: {
          label: 'Email',
          hint: 'Help',
          error: ['e1', 'e2'],
          warning: ['w1'],
          id: 'my-field',
        },
        slots: { default: InjectionProbe },
        attachTo: document.body,
      });
      const msgId = wrapper.find('.probe-msg-id').text();
      expect(msgId).toBe('my-field-hint my-field-error-0 my-field-error-1 my-field-warning-0');
    });

    it('messageId is empty when no status is set', () => {
      const wrapper = mount(CoarFormField, {
        props: { id: 'my-field' },
        slots: { default: InjectionProbe },
        attachTo: document.body,
      });
      expect(wrapper.find('.probe-msg-id').text()).toBe('');
    });

    it('hasError injection reflects errors only (not warnings)', () => {
      const errorOnly = mount(CoarFormField, {
        props: { error: 'oops' },
        slots: { default: InjectionProbe },
        attachTo: document.body,
      });
      expect(errorOnly.find('.probe-error').text()).toBe('true');

      const warningOnly = mount(CoarFormField, {
        props: { warning: 'heads up' },
        slots: { default: InjectionProbe },
        attachTo: document.body,
      });
      expect(warningOnly.find('.probe-error').text()).toBe('false');
    });

    it('required asterisk is aria-hidden', () => {
      const wrapper = mountField({ label: 'Name', required: true });
      expect(wrapper.find('.coar-form-field__required').attributes('aria-hidden')).toBe('true');
    });
  });

  describe('provide/inject', () => {
    it('provides inputId to child components', () => {
      const wrapper = mount(CoarFormField, {
        props: { label: 'Test', id: 'my-field' },
        slots: { default: InjectionProbe },
        attachTo: document.body,
      });
      expect(wrapper.find('.probe-id').text()).toBe('my-field');
    });

    it('provides disabled state', () => {
      const wrapper = mount(CoarFormField, {
        props: { disabled: true },
        slots: { default: InjectionProbe },
        attachTo: document.body,
      });
      expect(wrapper.find('.probe-disabled').text()).toBe('true');
    });

    it('uses custom id when provided', () => {
      const wrapper = mount(CoarFormField, {
        props: { id: 'my-field', label: 'Test' },
        slots: { default: InjectionProbe },
        attachTo: document.body,
      });
      expect(wrapper.find('.probe-id').text()).toBe('my-field');
      expect(wrapper.find('.coar-form-field__label').attributes('for')).toBe('my-field');
    });
  });

  describe('disabled state', () => {
    it('applies disabled class', () => {
      const wrapper = mountField({ disabled: true });
      expect(wrapper.find('.coar-form-field--disabled').exists()).toBe(true);
    });

    it('does not apply disabled class by default', () => {
      const wrapper = mountField();
      expect(wrapper.find('.coar-form-field--disabled').exists()).toBe(false);
    });
  });

  describe('statusTrigger', () => {
    const panel = () => document.querySelector('.coar-popover-panel');
    let wrapper: VueWrapper | undefined;
    let host: VueWrapper | undefined;
    afterEach(() => {
      wrapper?.unmount();
      host?.unmount();
      wrapper = host = undefined;
      _resetOverlayServiceForTests();
      document.body.innerHTML = '';
    });

    function mountClick(props: Record<string, unknown> = {}, slot = '<input />') {
      wrapper = mountWithOverlay(
        { label: 'Quantity', id: 'qty', error: 'Enter at least 1.', statusTrigger: 'click', ...props },
        slot,
      );
      return wrapper;
    }

    // The field's app installs the overlay service; a host in a second app
    // renders its panels into the document, as CoarOverlayOutlet does.
    function attachHost() {
      host = mount(CoarOverlayHost, {
        attachTo: document.body,
        global: { provide: { [OVERLAY_SERVICE_KEY as symbol]: getOverlayService() } },
      });
    }

    function mountWithOverlay(props: Record<string, unknown>, slot: unknown = '<input />') {
      const field = mount(CoarFormField, {
        props,
        slots: { default: slot as string },
        attachTo: document.body,
        global: { plugins: [CoarOverlayPlugin] },
      });
      attachHost();
      return field;
    }

    it('defaults to both: the plain icon with hover and click, no button', async () => {
      wrapper = mountWithOverlay({ label: 'Quantity', error: 'Enter at least 1.' });
      expect(wrapper.findComponent(CoarPopover).props('mode')).toBe('both');
      expect(wrapper.find('.coar-form-field__status-button').exists()).toBe(false);
      expect(wrapper.find('.coar-form-field__status-popover button').exists()).toBe(false);
      await wrapper.find('.coar-popover').trigger('mouseenter');
      await flushPromises();
      expect(panel()?.textContent).toContain('Enter at least 1.');
    });

    it('click renders a real button outside the native label with a name and popup state', () => {
      mountClick();
      expect(wrapper!.findComponent(CoarPopover).props('mode')).toBe('click');
      const button = wrapper!.find('button.coar-form-field__status-button');
      expect(button.exists()).toBe(true);
      expect(button.attributes('type')).toBe('button');
      expect(button.attributes('aria-label')).toBe('Show details for Quantity');
      expect(button.attributes('aria-haspopup')).toBe('dialog');
      expect(button.attributes('aria-expanded')).toBe('false');
      expect(button.find('.coar-form-field__status-icon--error').attributes('aria-hidden')).toBe(
        'true',
      );
      expect(wrapper!.find('label').find('button').exists()).toBe(false);
      // Before the label by default, after it with labelPosition="after".
      const cluster = wrapper!.find('.coar-form-field__label-cluster').element;
      expect(cluster.firstElementChild?.contains(button.element)).toBe(true);
    });

    it('click keeps the button after the label with labelPosition="after"', () => {
      mountClick({ labelPosition: 'after' });
      const cluster = wrapper!.find('.coar-form-field__label-cluster').element;
      const button = wrapper!.find('.coar-form-field__status-button').element;
      expect(cluster.lastElementChild?.contains(button)).toBe(true);
    });

    it('click: hover and focus of the icon or the field open nothing', async () => {
      mountClick();
      await wrapper!.find('.coar-popover').trigger('mouseenter');
      await wrapper!.find('.coar-popover').trigger('focusin');
      (wrapper!.find('.coar-form-field__status-button').element as HTMLElement).focus();
      (wrapper!.find('input').element as HTMLElement).focus();
      await flushPromises();
      expect(panel()).toBeNull();
      expect(wrapper!.find('.coar-form-field__status-button').attributes('aria-expanded')).toBe(
        'false',
      );
    });

    it('click: activation opens, a second activation closes', async () => {
      mountClick();
      const button = wrapper!.find('.coar-form-field__status-button');
      await button.trigger('click');
      await flushPromises();
      expect(panel()?.textContent).toContain('Enter at least 1.');
      expect(button.attributes('aria-expanded')).toBe('true');
      await button.trigger('click');
      await flushPromises();
      expect(panel()).toBeNull();
      expect(button.attributes('aria-expanded')).toBe('false');
    });

    it('click: Escape closes and focus stays on the button', async () => {
      mountClick();
      const button = wrapper!.find('.coar-form-field__status-button');
      (button.element as HTMLElement).focus();
      await button.trigger('click');
      await flushPromises();
      expect(panel()).not.toBeNull();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await flushPromises();
      expect(panel()).toBeNull();
      expect(document.activeElement).toBe(button.element);
    });

    it('click: the button neither submits a form nor toggles a checkbox', async () => {
      const onSubmit = vi.fn((event: Event) => event.preventDefault());
      const Form = defineComponent({
        components: { CoarFormField },
        setup: () => ({ onSubmit }),
        template: `<form @submit="onSubmit">
          <CoarFormField label="Accept" id="accept" error="Required." status-trigger="click">
            <input id="accept" type="checkbox" />
          </CoarFormField>
        </form>`,
      });
      wrapper = mount(Form, { attachTo: document.body, global: { plugins: [CoarOverlayPlugin] } });
      attachHost();
      await wrapper.find('.coar-form-field__status-button').trigger('click');
      await flushPromises();
      expect(onSubmit).not.toHaveBeenCalled();
      expect((wrapper.find('input').element as HTMLInputElement).checked).toBe(false);
      expect(panel()).not.toBeNull();
    });

    it('click: errors from error and rules keep their ids, describedby and one alert each', async () => {
      mountClick(
        {
          error: ['Enter at least 1.', 'Use whole numbers.'],
          rules: [{ label: 'At most 999.', fulfilled: false, whenFail: 'error' }],
          warning: 'Large orders take longer.',
          hint: 'Copies to print.',
        },
        InjectionProbe as unknown as string,
      );
      const alerts = wrapper!.findAll('[role="alert"]');
      expect(alerts.map((a) => a.attributes('id'))).toEqual(['qty-error-0', 'qty-error-1', 'qty-error-2']);
      expect(wrapper!.find('.probe-msg-id').text()).toBe(
        'qty-hint qty-error-0 qty-error-1 qty-error-2 qty-warning-0',
      );
      expect(wrapper!.find('.probe-error').text()).toBe('true');
      await wrapper!.find('.coar-form-field__status-button').trigger('click');
      await flushPromises();
      const text = panel()?.textContent ?? '';
      for (const m of ['Copies to print.', 'Enter at least 1.', 'At most 999.', 'Large orders take longer.']) {
        expect(text).toContain(m);
      }
      // The panel repeats nothing as an alert: one announcement per error.
      expect(panel()?.querySelector('[role="alert"]')).toBeNull();
      expect(document.querySelectorAll('[role="alert"]').length).toBe(3);
    });

    it('click: fixing the error while the popover is open leaves no orphaned panel', async () => {
      mountClick({}, '<input id="qty" />');
      await wrapper!.find('.coar-form-field__status-button').trigger('click');
      await flushPromises();
      expect(panel()).not.toBeNull();
      (wrapper!.find('input').element as HTMLInputElement).value = '120';
      await wrapper!.setProps({ error: '' });
      await flushPromises();
      expect(panel()).toBeNull();
      expect(wrapper!.find('.coar-form-field__status-button').exists()).toBe(false);
      expect((wrapper!.find('input').element as HTMLInputElement).value).toBe('120');
    });

    it('click: a status change while open updates the panel in place', async () => {
      mountClick({ hint: 'Copies to print.' });
      await wrapper!.find('.coar-form-field__status-button').trigger('click');
      await flushPromises();
      await wrapper!.setProps({ error: '' });
      await flushPromises();
      expect(panel()?.textContent).toContain('Copies to print.');
      expect(panel()?.textContent).not.toContain('Enter at least 1.');
      expect(wrapper!.find('.coar-form-field__status-icon--hint').exists()).toBe(true);
    });

    it('click: when the focused button goes away, focus moves to the control', async () => {
      mountClick({}, '<input id="qty" />');
      (wrapper!.find('.coar-form-field__status-button').element as HTMLElement).focus();
      await wrapper!.setProps({ error: '' });
      await nextTick();
      expect(document.activeElement).toBe(wrapper!.find('input').element);
    });

    it('click keeps the icon width free at the end while there is no status', async () => {
      mountClick({ error: '' });
      const cluster = wrapper!.find('.coar-form-field__label-cluster').element;
      const reserve = wrapper!.find('.coar-form-field__status-reserve');
      expect(reserve.exists()).toBe(true);
      expect(reserve.attributes('aria-hidden')).toBe('true');
      expect(reserve.find('button').exists()).toBe(false);
      // Not in front of the label: directly after it.
      expect(cluster.querySelector('label')?.nextElementSibling).toBe(reserve.element);
      await wrapper!.setProps({ error: 'Enter at least 1.' });
      expect(wrapper!.find('.coar-form-field__status-reserve').exists()).toBe(false);
      expect(cluster.firstElementChild?.querySelector('button')).not.toBeNull();
    });

    it('click puts the reserve before a label action, and in the icon place with labelPosition="after"', () => {
      wrapper = mount(CoarFormField, {
        props: { label: 'Quantity', statusTrigger: 'click' },
        slots: { default: '<input />', 'label-action': '<button class="act">fx</button>' },
        attachTo: document.body,
        global: { plugins: [CoarOverlayPlugin] },
      });
      const reserve = wrapper.find('.coar-form-field__status-reserve').element;
      expect(reserve.nextElementSibling?.classList.contains('coar-form-field__label-action')).toBe(true);
      wrapper.unmount();
      wrapper = mount(CoarFormField, {
        props: { label: 'Quantity', statusTrigger: 'click', labelPosition: 'after' },
        slots: { default: '<input />' },
        attachTo: document.body,
        global: { plugins: [CoarOverlayPlugin] },
      });
      const cluster = wrapper.find('.coar-form-field__label-cluster').element;
      expect(cluster.lastElementChild?.classList.contains('coar-form-field__status-reserve')).toBe(true);
    });

    it('marks the root only in click mode: status-click, and invalid while there is an error', async () => {
      mountClick();
      const root = wrapper!.find('.coar-form-field');
      expect(root.classes()).toEqual(
        expect.arrayContaining(['coar-form-field--status-click', 'coar-form-field--invalid']),
      );
      await wrapper!.setProps({ error: '' });
      expect(root.classes()).not.toContain('coar-form-field--invalid');
      await wrapper!.setProps({ statusTrigger: 'both', error: 'Enter at least 1.' });
      expect(root.classes()).toEqual([
        'coar-form-field',
        'coar-form-field--stacked',
        'coar-form-field--label-before',
      ]);
      expect(wrapper!.find('.coar-form-field__status-reserve').exists()).toBe(false);
    });

    it('the default trigger renders no reserve without a status', () => {
      wrapper = mountWithOverlay({ label: 'Quantity' });
      expect(wrapper.find('.coar-form-field__status-reserve').exists()).toBe(false);
      expect(wrapper.find('.coar-form-field__label-cluster').element.children.length).toBe(1);
    });

    it('click: the open panel is the one named dialog, and the button controls it', async () => {
      mountClick();
      const button = wrapper!.find('.coar-form-field__status-button');
      expect(button.attributes('aria-controls')).toBeUndefined();
      await button.trigger('click');
      await flushPromises();
      const dialogs = document.querySelectorAll('[role="dialog"]');
      expect(dialogs.length).toBe(1);
      const dialog = dialogs[0] as HTMLElement;
      expect(dialog.classList.contains('coar-popover-panel')).toBe(true);
      expect(dialog.getAttribute('aria-label')).toBe('Details for Quantity');
      expect(button.attributes('aria-controls')).toBe(dialog.id);
      expect(document.querySelector('.coar-overlay-host')?.hasAttribute('role')).toBe(false);
      await button.trigger('click');
      await flushPromises();
      expect(button.attributes('aria-controls')).toBeUndefined();
      expect(document.querySelectorAll('[role="dialog"]').length).toBe(0);
    });

    it('both (default): the panel stays as it was, without id or name', async () => {
      wrapper = mountWithOverlay({ label: 'Quantity', error: 'Enter at least 1.' });
      await wrapper.find('.coar-popover-trigger').trigger('click');
      await flushPromises();
      const panel = document.querySelector('.coar-popover-panel')!;
      expect(panel.hasAttribute('id')).toBe(false);
      expect(panel.hasAttribute('aria-label')).toBe(false);
      expect(document.querySelector('.coar-overlay-host')?.getAttribute('role')).toBe('dialog');
    });

    it.each(['before', 'after'])(
      'click + disabled (%s): the button is disabled, nothing opens, an open panel closes',
      async (labelPosition) => {
        mountClick({ labelPosition });
        const button = () => wrapper!.find('.coar-form-field__status-button');
        await button().trigger('click');
        await flushPromises();
        expect(panel()).not.toBeNull();
        await wrapper!.setProps({ disabled: true });
        await flushPromises();
        expect(panel()).toBeNull();
        expect((button().element as HTMLButtonElement).disabled).toBe(true);
        await button().trigger('click');
        await flushPromises();
        expect(panel()).toBeNull();
        await wrapper!.setProps({ disabled: false });
        expect((button().element as HTMLButtonElement).disabled).toBe(false);
        await button().trigger('click');
        await flushPromises();
        expect(panel()).not.toBeNull();
      },
    );

    it('both + disabled keeps the default trigger untouched', () => {
      wrapper = mountWithOverlay({ label: 'Quantity', error: 'Enter at least 1.', disabled: true });
      expect(wrapper.findComponent(CoarPopover).props('disabled')).toBe(false);
    });

    it('click: focus goes to the control in the slot even when its id differs', async () => {
      mountClick({}, '<input id="own-id" />');
      (wrapper!.find('.coar-form-field__status-button').element as HTMLElement).focus();
      await wrapper!.setProps({ error: '' });
      await nextTick();
      expect(document.activeElement?.id).toBe('own-id');
    });

    it.each([
      ['its own id', 'own-amount'],
      ['the field id', undefined],
    ])(
      'click: a text input with a prefix action before it takes the focus back (%s)',
      async (_, ownId) => {
        wrapper = mount(
          defineComponent({
            components: { CoarFormField, CoarTextInput },
            props: { error: { type: String, default: 'Required.' } },
            setup: () => ({ ownId }),
            template: `<CoarFormField label="Amount" :error="error" status-trigger="click">
              <CoarTextInput :id="ownId">
                <template #prefixAction><button type="button" class="prefix-action">EUR</button></template>
              </CoarTextInput>
            </CoarFormField>`,
          }),
          { attachTo: document.body, global: { plugins: [CoarOverlayPlugin] } },
        );
        attachHost();
        const input = wrapper.find('input').element as HTMLInputElement;
        // The action really comes first in the control, as CoarTextInput renders it.
        const control = wrapper.find('.coar-form-field__control').element;
        expect(
          control.querySelector('.prefix-action')!.compareDocumentPosition(input) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        if (ownId) expect(input.id).toBe(ownId);
        (wrapper.find('.coar-form-field__status-button').element as HTMLElement).focus();
        await wrapper.setProps({ error: '' });
        await nextTick();
        expect(document.activeElement).toBe(input);
      },
    );

    it('click: a disabled or hidden input is skipped for the next real one', async () => {
      mountClick(
        {},
        '<button type="button">x</button><input id="qty" disabled /><input type="hidden" /><input class="next" />',
      );
      (wrapper!.find('.coar-form-field__status-button').element as HTMLElement).focus();
      await wrapper!.setProps({ error: '' });
      await nextTick();
      expect(document.activeElement).toBe(wrapper!.find('.next').element);
    });

    it('click: a checkbox with its own label takes the focus back', async () => {
      wrapper = mount(
        defineComponent({
          components: { CoarFormField, CoarCheckbox },
          props: { error: { type: String, default: 'Required.' } },
          template: `<CoarFormField label="Terms" :error="error" status-trigger="click">
            <CoarCheckbox label="I accept" />
          </CoarFormField>`,
        }),
        { attachTo: document.body, global: { plugins: [CoarOverlayPlugin] } },
      );
      attachHost();
      (wrapper.find('.coar-form-field__status-button').element as HTMLElement).focus();
      await wrapper.setProps({ error: '' });
      await nextTick();
      expect(document.activeElement).toBe(wrapper.find('input[type="checkbox"]').element);
    });

    it('click: focus the app sets after the button went away is not taken', async () => {
      // The app moves focus in the same update, after the DOM changed (a post
      // watcher), i.e. after the button is gone and before the field's fallback.
      wrapper = mount(
        defineComponent({
          components: { CoarFormField },
          props: { error: { type: String, default: 'Required.' } },
          setup(props) {
            watch(
              () => props.error,
              () => (document.getElementById('elsewhere') as HTMLElement).focus(),
              { flush: 'post' },
            );
          },
          template: `<div>
            <CoarFormField id="qty" label="Quantity" :error="error" status-trigger="click"><input id="qty" /></CoarFormField>
            <button id="elsewhere">Next</button>
          </div>`,
        }),
        { attachTo: document.body, global: { plugins: [CoarOverlayPlugin] } },
      );
      attachHost();
      (wrapper.find('.coar-form-field__status-button').element as HTMLElement).focus();
      await wrapper.setProps({ error: '' });
      await flushPromises();
      expect(document.activeElement?.id).toBe('elsewhere');
    });

    it('click without a label renders no icon, the error stays announced', () => {
      mountClick({ label: undefined });
      expect(wrapper!.find('.coar-form-field__status-button').exists()).toBe(false);
      expect(wrapper!.findAll('[role="alert"]').length).toBe(1);
    });
  });
});
