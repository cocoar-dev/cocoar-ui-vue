import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import CoarPageRenderer from './CoarPageRenderer.vue';
import type { PageCodeRuntimeValues } from './pageCode';
import type { PageNode } from './schema';

/**
 * Chrome shows saved credentials on load and withholds their values until the
 * first click or key. The order of events is the one measured in Chrome 159:
 * `input` for both fields, then `pointerdown` and `click`.
 */
const LOGIN = {
  id: 'r', type: 'page', children: [
    { id: 'u', type: 'text-input', name: 'username', props: { label: 'User' } },
    { id: 'p', type: 'password-input', name: 'password', props: { label: 'Password' } },
    { id: 'b', type: 'button', name: 'send', props: { label: 'Sign in', action: 'auth:login' } },
  ],
} as unknown as PageNode;
const disabled = (value: boolean): PageCodeRuntimeValues =>
  ({ nodes: { b: { props: { label: 'Sign in', action: 'auth:login', disabled: value } } }, state: {}, actionIds: [] });

describe('credentials the browser withholds', () => {
  let page: VueWrapper;
  const login = vi.fn();
  const button = () => page.get('button.pb-button').element as HTMLButtonElement;
  const inputs = () => page.findAll('input');

  beforeEach(() => {
    vi.useFakeTimers();
    login.mockReset();
    vi.spyOn(HTMLInputElement.prototype, 'matches').mockImplementation(function (this: HTMLInputElement, selector) {
      return selector === ':autofill' ? this.dataset.filled === 'true' : Element.prototype.matches.call(this, selector);
    });
  });
  afterEach(() => { page.unmount(); vi.restoreAllMocks(); vi.useRealTimers(); });

  function open(schema = LOGIN, pageCodeValues: PageCodeRuntimeValues | undefined = disabled(true)) {
    page = mount(CoarPageRenderer, { props: { schema, pageCodeValues, actions: { 'auth:login': login } }, attachTo: document.body });
  }

  /** The browser shows both fields as filled in. */
  async function fill() {
    for (const input of inputs()) {
      input.element.dataset.filled = 'true';
      input.element.dispatchEvent(Object.assign(new Event('animationstart', { bubbles: true }), { animationName: 'coar-page-autofill' }));
    }
    await nextTick();
  }

  /** The first click: the values arrive, the page draws, then the button gets the click if it takes one. */
  async function firstClick() {
    await inputs()[0]!.setValue('alice');
    await inputs()[1]!.setValue('secret');
    button().click();
    await nextTick();
  }

  it('signs in with the first click, once the page code enabled the button, and only once', async () => {
    open();
    expect(button().disabled).toBe(true);
    await fill();
    expect(button().disabled).toBe(false);

    await firstClick();
    button().click();
    expect(login).not.toHaveBeenCalled();

    await page.setProps({ pageCodeValues: disabled(false) });
    await vi.runAllTimersAsync();
    expect(login).toHaveBeenCalledTimes(1);
    expect(login.mock.calls[0]![0]).toMatchObject({ username: 'alice', password: 'secret' });
  });

  it('drops the click when the page code keeps the button disabled', async () => {
    open();
    await fill();
    await firstClick();
    await vi.runAllTimersAsync();
    expect(button().disabled).toBe(true);

    await page.setProps({ pageCodeValues: disabled(false) });
    await vi.runAllTimersAsync();
    expect(login).not.toHaveBeenCalled();
  });

  it('drops the click when somebody edits a field before the page code answers', async () => {
    open();
    await fill();
    await firstClick();
    await inputs()[1]!.setValue('s');
    await page.setProps({ pageCodeValues: disabled(false) });
    await vi.runAllTimersAsync();
    expect(login).not.toHaveBeenCalled();
  });

  it('keeps a button disabled that nothing calculated', async () => {
    const schema = structuredClone(LOGIN) as unknown as { children: { props: Record<string, unknown> }[] };
    schema.children[2]!.props.disabled = true;
    open(schema as unknown as PageNode, { nodes: {}, state: {}, actionIds: [] });
    await fill();
    expect(button().disabled).toBe(true);
  });

  it('changes nothing without withheld values', async () => {
    open();
    await inputs()[0]!.setValue('alice');
    await inputs()[1]!.setValue('secret');
    await fill();
    expect(button().disabled).toBe(true);
    button().click();
    await page.setProps({ pageCodeValues: disabled(false) });
    await vi.runAllTimersAsync();
    expect(login).not.toHaveBeenCalled();
  });
});
