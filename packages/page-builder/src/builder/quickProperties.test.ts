import { describe, it, expect, vi } from 'vitest';
import { defineComponent, nextTick, ref } from 'vue';
import { CoarSelect } from '@cocoar/vue-ui';
import { flushPromises, mount } from '@vue/test-utils';
import CoarPageBuilder from '../CoarPageBuilder.vue';
import CoarPageRenderer from '../CoarPageRenderer.vue';
import { CURRENT_PAGE_SCHEMA_VERSION, type ElementNode, type PageConfig, type PageNode } from '../schema';
import { DEFAULT_ELEMENT_CODE, constrainElementCode, readElementQuickProperties, setElementQuickProperty } from '../pageCode';

/**
 * Quick Properties sit next to the canvas and are read as a description of what
 * the canvas shows. Reading the BASE style instead of the resolved one made
 * them contradict it: a node hidden on Compact and revealed on Desktop read
 * "Hidden = on" while sitting plainly visible in front of the author.
 */
function mountBuilder(schema: PageNode, config?: PageConfig) {
  const Host = defineComponent({
    components: { CoarPageBuilder },
    setup() {
      const model = ref<PageNode | undefined>(schema);
      return { model, config };
    },
    template: '<div style="height: 600px"><CoarPageBuilder v-model="model" :config="config" /></div>',
  });
  return mount(Host);
}

async function selectLastNode(wrapper: ReturnType<typeof mountBuilder>) {
  await wrapper.get('button[title="Structure"]').trigger('click');
  await nextTick();
  const rows = wrapper.findAll('.pb-tree-row');
  await rows[rows.length - 1].trigger('click');
  await nextTick();
  await nextTick();
}

async function pickViewport(wrapper: ReturnType<typeof mountBuilder>, title: string) {
  await wrapper.get(`button[title="${title}"]`).trigger('click');
  await nextTick();
  await nextTick();
}

/** The quick-property row carrying a given label. */
function quickRow(wrapper: ReturnType<typeof mountBuilder>, label: string) {
  return wrapper.findAll('.pb-props__quick-property').find((row) => row.text().includes(label));
}

const RESPONSIVE_HEADING: PageNode = {
  id: 'r',
  type: 'page',
  children: [{
    id: 'h',
    type: 'heading',
    name: 'title',
    props: { text: 'Hello', level: 2 },
    style: { hidden: true, width: '100%' },
    responsive: { desktop: { hidden: false, width: '480px' } },
  }],
} as unknown as PageNode;

describe('Quick Properties — responsive resolution', () => {
  it('resolves text-valued style properties the same way', async () => {
    const wrapper = mountBuilder(RESPONSIVE_HEADING);
    await nextTick();
    await selectLastNode(wrapper);

    const value = () => (quickRow(wrapper, 'Width')!.get('input[type="text"]').element as HTMLInputElement).value;
    expect(value()).toBe('480px');

    await pickViewport(wrapper, '768 × 1024');
    // No Tablet override — the cascade falls back to the base.
    expect(value()).toBe('100%');
  });

  it('marks a value that comes from an override', async () => {
    const wrapper = mountBuilder(RESPONSIVE_HEADING);
    await nextTick();
    await selectLastNode(wrapper);

    expect(quickRow(wrapper, 'Width')!.find('.pb-props__quick-from').text()).toBe('Desktop');

    await pickViewport(wrapper, '320 × 568');
    expect(quickRow(wrapper, 'Width')!.find('.pb-props__quick-from').exists()).toBe(false);
  });

  it('shows the override that wins over an assignment, and edits it in place', async () => {
    const code = setElementQuickProperty(DEFAULT_ELEMENT_CODE, 'style.width', '100%');
    const wrapper = mountBuilder({
      id: 'r', type: 'page', children: [{
        id: 'h', type: 'heading', name: 'title', props: { text: 'Hello', level: 2 },
        responsive: { desktop: { width: '480px' } }, elementCode: code,
      }],
    } as unknown as PageNode);
    await nextTick();
    await selectLastNode(wrapper);
    const row = () => quickRow(wrapper, 'Width')!;
    const node = () => (wrapper.vm.model as unknown as { children: ElementNode[] }).children[0]!;
    expect((row().get('input').element as HTMLInputElement).value).toBe('480px');
    expect(row().find('.pb-props__quick-from').text()).toBe('Desktop');
    // Reset removes the assignment, which is not what shows here.
    expect(row().find('.pb-props__quick-reset').exists()).toBe(false);

    await row().get('input').setValue('500px');
    await nextTick();
    expect(node().responsive).toEqual({ desktop: { width: '500px' } });
    expect(node().elementCode).toBe(code);
  });
});

describe('Quick Properties — a value per screen size', () => {
  const width = (responsive: ElementNode['responsive'], type = 'heading'): PageNode => ({
    id: 'r', type: 'page', children: [{ id: 'h', type, name: 'title', props: { text: 'Hello', level: 2 }, responsive }],
  }) as unknown as PageNode;
  const nodeOf = (wrapper: ReturnType<typeof mountBuilder>) =>
    (wrapper.vm.model as unknown as { children: ElementNode[] }).children[0]!;

  it('keeps the larger sizes when the base value is edited', async () => {
    const wrapper = mountBuilder(RESPONSIVE_HEADING);
    await nextTick();
    await selectLastNode(wrapper);
    await pickViewport(wrapper, '320 × 568');

    await quickRow(wrapper, 'Width')!.get('input').setValue('90%');
    await nextTick();
    expect(readElementQuickProperties(nodeOf(wrapper).elementCode)).toEqual({ 'style.width': '90%' });
    expect(nodeOf(wrapper).responsive).toEqual({ desktop: { hidden: false, width: '480px' } });
  });

  it('edits the size the value comes from, in one history step', async () => {
    const responsive = { tablet: { width: '20px' }, desktop: { width: '30px', gap: '4px' } };
    const wrapper = mountBuilder(width(responsive));
    await nextTick();
    await selectLastNode(wrapper);

    await quickRow(wrapper, 'Width')!.get('input').setValue('240px');
    await nextTick();
    expect(nodeOf(wrapper).elementCode).toBeUndefined();
    expect(nodeOf(wrapper).responsive).toEqual({ tablet: { width: '20px' }, desktop: { width: '240px', gap: '4px' } });

    await wrapper.get('button[title^="Undo"]').trigger('click');
    await nextTick();
    expect(nodeOf(wrapper).responsive).toEqual(responsive);
  });

  it('marks grouped lengths, and an emptied padding falls back to the base', async () => {
    const wrapper = mountBuilder(width({ desktop: { padding: '8px' } }, 'stack'));
    await nextTick();
    await selectLastNode(wrapper);
    const padding = () => quickRow(wrapper, 'Padding')!;
    expect(padding().find('.pb-props__quick-from').text()).toBe('Desktop');

    await padding().get('input').setValue('');
    await nextTick();
    expect(nodeOf(wrapper).responsive).toBeUndefined();
    expect(padding().find('.pb-props__quick-from').exists()).toBe(false);
  });
});

describe('Quick Properties — visible on', () => {
  const heading = (node: Record<string, unknown> = {}): PageNode => ({
    id: 'r', type: 'page', children: [{ id: 'h', type: 'heading', name: 'title', props: { text: 'Hello', level: 2 }, ...node }],
  }) as unknown as PageNode;
  const nodeOf = (wrapper: ReturnType<typeof mountBuilder>) =>
    (wrapper.vm.model as unknown as { children: ElementNode[] }).children[0]!;
  const boxes = (wrapper: ReturnType<typeof mountBuilder>) => wrapper.get('.pb-visibility').findAll('input');
  const visible = (wrapper: ReturnType<typeof mountBuilder>) =>
    boxes(wrapper).map((box) => (box.element as HTMLInputElement).checked);
  const [COMPACT, PHONE, TABLET, DESKTOP] = [0, 1, 2, 3];

  async function open(node?: Record<string, unknown>) {
    const wrapper = mountBuilder(heading(node));
    await nextTick();
    await selectLastNode(wrapper);
    const set = async (size: number, value: boolean) => {
      await boxes(wrapper)[size]!.setValue(value);
      await nextTick();
    };
    return { wrapper, set };
  }

  it('shows on which sizes an element appears', async () => {
    expect(visible((await open()).wrapper)).toEqual([true, true, true, true]);
    expect(visible((await open({ style: { hidden: true }, responsive: { tablet: { hidden: false } } })).wrapper))
      .toEqual([false, false, true, true]);
    expect(visible((await open({ elementCode: setElementQuickProperty(undefined, 'style.hidden', true) })).wrapper))
      .toEqual([false, false, false, false]);
  });

  it.each([
    ['the phone', [PHONE], { phone: { hidden: true }, tablet: { hidden: false } }, {}],
    ['the largest size', [DESKTOP], { desktop: { hidden: true } }, {}],
    ['the smallest size', [COMPACT], { phone: { hidden: false } }, { 'style.hidden': true }],
    ['the two small sizes', [COMPACT, PHONE], { tablet: { hidden: false } }, { 'style.hidden': true }],
    ['every size', [COMPACT, PHONE, TABLET, DESKTOP], undefined, { 'style.hidden': true }],
  ])('hides an element on %s only', async (_case, sizes, responsive, code) => {
    const { wrapper, set } = await open();
    for (const size of sizes) await set(size, false);

    expect(visible(wrapper)).toEqual([COMPACT, PHONE, TABLET, DESKTOP].map((size) => !sizes.includes(size)));
    expect(nodeOf(wrapper).responsive).toEqual(responsive);
    expect({ ...readElementQuickProperties(nodeOf(wrapper).elementCode) }).toEqual(code);
  });

  it.each([COMPACT, PHONE, TABLET, DESKTOP])('gives the document back when size %i is switched and switched back', async (size) => {
    const original = { style: { hidden: true, width: '100%' }, responsive: { desktop: { hidden: false, width: '480px' } } };
    for (const node of [undefined, original]) {
      const { wrapper, set } = await open(node);
      const before = JSON.stringify(nodeOf(wrapper));
      const shown = visible(wrapper)[size]!;
      await set(size, !shown);
      expect(JSON.stringify(nodeOf(wrapper))).not.toBe(before);
      await set(size, shown);
      expect(JSON.parse(JSON.stringify(nodeOf(wrapper)))).toEqual(JSON.parse(before));
    }
  });
});

describe('Quick Properties — Enter', () => {
  const login = (props: Record<string, unknown> = {}, page: Record<string, unknown> = {}, before: unknown[] = []): PageNode => ({
    id: 'r', type: 'page', schemaVersion: CURRENT_PAGE_SCHEMA_VERSION, ...page, children: [
      ...before,
      { id: 'p', type: 'password-input', name: 'password', props: { label: 'Password' } },
      { id: 'b', type: 'button', name: 'send', props: { label: 'Sign in', action: 'auth:login', ...props } },
    ],
  }) as unknown as PageNode;
  const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

  async function open(page: PageNode) {
    const wrapper = mountBuilder(page);
    await nextTick();
    await selectLastNode(wrapper);
    const box = () => quickRow(wrapper, 'Triggered by Enter')!.get('input[type="checkbox"]');
    return {
      wrapper,
      isMarked: () => (box().element as HTMLInputElement).checked,
      mark: async (value: boolean) => { await box().setValue(value); await nextTick(); },
      page: () => plain(wrapper.vm.model) as PageNode,
    };
  }

  /** What Enter in the password field of the finished page calls. */
  async function enter(schema: PageNode) {
    const action = vi.fn();
    const page = mount(CoarPageRenderer, { props: { schema, actions: { 'auth:login': action, other: action } }, attachTo: document.body });
    await page.get('input').trigger('keydown', { key: 'Enter' });
    await flushPromises();
    page.unmount();
    return action.mock.calls.length;
  }

  it('makes Enter work on a page built from scratch with one click, and undoes it in one step', async () => {
    const { wrapper, isMarked, mark, page } = await open(login());
    expect(await enter(page())).toBe(0);

    await mark(true);
    expect(isMarked()).toBe(true);
    expect(await enter(page())).toBe(1);

    await wrapper.get('button[title^="Undo"]').trigger('click');
    await nextTick();
    expect(page()).toEqual(plain(login()));
  });

  it.each([
    ['a new button', login()],
    ['a marked button', login({ default: true, validates: true }, { enterSubmits: true })],
    ['a button on a page with another one for Enter', login({}, { enterSubmits: true }, [
      { id: 'x', type: 'button', name: 'other', props: { label: 'Other', action: 'other', validates: true } },
    ])],
  ])('gives the document back when it is switched and switched back: %s', async (_case, original) => {
    const { isMarked, mark, page } = await open(original);
    const marked = isMarked();
    await mark(!marked);
    expect(isMarked()).toBe(!marked);
    await mark(marked);
    expect(page()).toEqual(plain(original));
  });

  it('leaves the marked button of another step alone', async () => {
    const step = {
      id: 'x', type: 'button', name: 'other', visibleWhen: { field: 'password', equals: 'step' },
      props: { label: 'Other', action: 'other', default: true },
    };
    const { mark, page } = await open(login({}, { enterSubmits: true }, [step]));
    await mark(true);
    expect((page() as unknown as { children: unknown[] }).children[0]).toEqual(step);
    expect(await enter(page())).toBe(1);
  });

  it('shows a mark the page does not listen to as off, and one click makes it work', async () => {
    const { isMarked, mark, page } = await open(login({ default: true }));
    expect(isMarked()).toBe(false);
    await mark(true);
    expect(await enter(page())).toBe(1);
  });
});

describe('Quick Properties — hints', () => {
  const hints = (wrapper: ReturnType<typeof mountBuilder>) => wrapper.get('.pb-props').text();

  it('explains the locked lines only beside code of the author', async () => {
    const page = (elementCode?: string) => ({
      id: 'r', type: 'page', children: [{ id: 'h', type: 'heading', name: 'title', props: { text: 'A', level: 2 }, elementCode }],
    }) as unknown as PageNode;
    for (const [code, shown] of [
      [undefined, false],
      [setElementQuickProperty(undefined, 'style.width', '5px'), false],
      [constrainElementCode('defineElement({ compute(element) { element.props.text = "B" } })'), true],
    ] as const) {
      const wrapper = mountBuilder(page(code));
      await nextTick();
      await selectLastNode(wrapper);
      expect(hints(wrapper).includes('These controls write locked assignments')).toBe(shown);
      expect(hints(wrapper)).toContain('Layout values apply to all screen sizes');
    }
  });
});

describe('Quick Properties — undo with the keyboard', () => {
  it.each([
    ['a checkbox', undefined, '.pb-visibility input', true],
    ['a text field, which undoes its own text', 'Width', 'input[type="text"]', false],
  ])('from %s', async (_case, label, selector, undone) => {
    const wrapper = mountBuilder(RESPONSIVE_HEADING);
    document.body.append(wrapper.element);
    await nextTick();
    await selectLastNode(wrapper);
    await wrapper.findAll('.pb-visibility input')[3]!.setValue(false);
    await nextTick();

    const field = (label ? quickRow(wrapper, label)! : wrapper).get(selector);
    (field.element as HTMLInputElement).focus();
    await field.trigger('keydown', { key: 'z', ctrlKey: true });
    await nextTick();
    const node = (wrapper.vm.model as unknown as { children: ElementNode[] }).children[0]!;
    expect(node.responsive?.desktop?.hidden).toBe(undone ? false : undefined);
    // Delete belongs to the control, never to the node.
    await field.trigger('keydown', { key: 'Delete' });
    await nextTick();
    expect((wrapper.vm.model as unknown as { children: ElementNode[] }).children).toHaveLength(1);
    wrapper.unmount();
  });
});

describe('Quick Properties — bindings of the document', () => {
  const bound = (binding: Record<string, unknown>) => mountBuilder({
    id: 'r', type: 'page', translations: { en: { 'page.old': 'Translated' } }, children: [{
      id: 'h', type: 'heading', name: 'title', props: { text: 'Static', level: 2 },
      bindings: { text: binding, title: { source: 'state', path: 'other' } },
    }],
  } as unknown as PageNode);
  const text = (wrapper: ReturnType<typeof mountBuilder>) => quickRow(wrapper, 'Text')!;
  const field = (wrapper: ReturnType<typeof mountBuilder>) => text(wrapper).get('input').element as HTMLInputElement;
  const node = (wrapper: ReturnType<typeof mountBuilder>) =>
    (wrapper.vm.model as unknown as { children: ElementNode[] }).children[0]!;

  it('edits a bound translation under its own key', async () => {
    const wrapper = bound({ source: 'translation', key: 'page.old' });
    await nextTick();
    await selectLastNode(wrapper);
    expect(field(wrapper).value).toBe('Translated');

    await text(wrapper).get('input').setValue('New');
    await nextTick();
    expect((wrapper.vm.model as unknown as { translations: unknown }).translations).toEqual({ en: { 'page.old': 'New' } });
    expect(field(wrapper).value).toBe('New');
  });

  it('says that a property follows data, and replaces only that binding on edit', async () => {
    const wrapper = bound({ source: 'state', path: 'headline' });
    await nextTick();
    await selectLastNode(wrapper);
    expect(text(wrapper).text()).toContain('Bound');

    await text(wrapper).get('input').setValue('Fixed');
    await nextTick();
    expect(text(wrapper).text()).not.toContain('Bound');
    expect(node(wrapper).bindings).toEqual({ title: { source: 'state', path: 'other' } });
    expect(wrapper.findAll('.pb-tree-row').at(-1)!.text()).toContain('Fixed');
  });
});

describe('Quick Properties — outline', () => {
  it('names an element by the text set in the panel', async () => {
    const wrapper = mountBuilder({
      id: 'r', type: 'page', children: [{ id: 'h', type: 'heading', name: 'title', props: { text: 'Heading', level: 2 } }],
    } as unknown as PageNode);
    await nextTick();
    await selectLastNode(wrapper);
    await quickRow(wrapper, 'Text')!.get('input').setValue('Welcome');
    await nextTick();
    expect(wrapper.findAll('.pb-tree-row').at(-1)!.text()).toContain('Welcome');
  });
});

describe('Quick Properties — element content', () => {
  const config: PageConfig = {
    availableActions: [{ id: 'auth:login', label: 'Log in' }],
    contextFields: [{ path: 'orders', type: 'array' }, { path: 'user.name', type: 'string' }],
    pickAsset: async () => 'logo-1',
  };

  async function edit(node: Record<string, unknown>, hostConfig: PageConfig | undefined, label: string) {
    const wrapper = mountBuilder(
      { id: 'r', type: 'page', children: [{ id: 'n', name: 'n', ...node }] } as unknown as PageNode,
      hostConfig,
    );
    await nextTick();
    await selectLastNode(wrapper);
    return {
      row: quickRow(wrapper, label)!,
      assigned: async () => {
        await nextTick();
        await nextTick();
        const page = wrapper.vm.model as unknown as { children: ElementNode[] };
        return readElementQuickProperties(page.children[0]!.elementCode);
      },
    };
  }

  it.each([
    ['heading level as a number', { type: 'heading', props: { text: 'A', level: 2 } }, 'Level', 3, { 'props.level': 3 }],
    ['action from the list of the host', { type: 'button', props: { label: 'A' } }, 'Action', 'auth:login', { 'props.action': 'auth:login' }],
    ['array for a repeater', { type: 'repeat', props: {}, children: [] }, 'Data source', 'orders', { 'props.contextPath': 'orders' }],
  ])('writes the %s', async (_name, node, label, value, expected) => {
    const { row, assigned } = await edit(node, config, label);
    const select = row.getComponent(CoarSelect);
    expect(select.props('options')!.map((option: { value: unknown }) => option.value)).toContain(value);
    expect(select.props('options')!.map((option: { value: unknown }) => option.value)).not.toContain('user.name');
    select.vm.$emit('update:modelValue', value);
    expect(await assigned()).toEqual(expected);
  });

  it('names a data source as the host calls it, or by its path', async () => {
    const contextFields: PageConfig['contextFields'] = [
      { path: 'auth.externalProviders', label: 'Sign-in providers', type: 'array' },
      { path: 'orders', type: 'array' },
    ];
    const { row } = await edit({ type: 'repeat', props: {}, children: [] }, { contextFields }, 'Data source');
    expect(row.getComponent(CoarSelect).props('options')).toEqual([
      { value: 'auth.externalProviders', label: 'Sign-in providers' },
      { value: 'orders', label: 'orders' },
    ]);
  });

  it('writes the options of a choice element', async () => {
    const options = [{ value: 'a', label: 'A' }];
    const { row, assigned } = await edit({ type: 'select', props: { options } }, undefined, 'Options');
    await row.get('.pb-select-options__add').trigger('click');
    expect(await assigned()).toEqual({ 'props.options': [...options, { value: 'option-2', label: 'Option 2' }] });
  });

  it('uses the asset picker of the host', async () => {
    const { row, assigned } = await edit({ type: 'image', props: { assetId: '' } }, config, 'Image');
    await row.get('button').trigger('click');
    expect(await assigned()).toEqual({ 'props.assetId': 'logo-1' });
  });

  it('takes ids as text when the host offers no choices', async () => {
    const { row, assigned } = await edit({ type: 'link', props: { label: 'A' } }, undefined, 'Action');
    await row.get('input').setValue('open:help');
    expect(await assigned()).toEqual({ 'props.action': 'open:help' });
  });

  it('says that click code takes the place of the action', async () => {
    const elementCode = constrainElementCode('defineElement({ actions: { async click(element, page, action) { page.state.n = 1 } } })');
    const { row } = await edit({ type: 'button', props: { label: 'A' }, elementCode }, config, 'Action');
    expect(row.text()).toContain('click code');
  });
});
