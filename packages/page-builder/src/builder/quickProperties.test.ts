import { describe, it, expect } from 'vitest';
import { defineComponent, nextTick, ref } from 'vue';
import { CoarSelect } from '@cocoar/vue-ui';
import { mount } from '@vue/test-utils';
import CoarPageBuilder from '../CoarPageBuilder.vue';
import type { ElementNode, PageConfig, PageNode } from '../schema';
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
  it('shows the value that applies at the authored breakpoint, not the base', async () => {
    const wrapper = mountBuilder(RESPONSIVE_HEADING);
    await nextTick();
    await selectLastNode(wrapper);

    // Desktop is the builder's initial breakpoint, and the Desktop override wins.
    const desktopRow = quickRow(wrapper, 'Hidden')!;
    expect((desktopRow.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(false);

    await pickViewport(wrapper, '320 × 568');
    const compactRow = quickRow(wrapper, 'Hidden')!;
    expect((compactRow.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(true);
  });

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

  it('marks a value that came from an override, so flattening it is a choice', async () => {
    const wrapper = mountBuilder(RESPONSIVE_HEADING);
    await nextTick();
    await selectLastNode(wrapper);

    expect(quickRow(wrapper, 'Hidden')!.find('.pb-props__quick-from').text()).toBe('Desktop');

    await pickViewport(wrapper, '320 × 568');
    expect(quickRow(wrapper, 'Hidden')!.find('.pb-props__quick-from').exists()).toBe(false);
  });

  it('leaves a node without overrides unmarked and unchanged', async () => {
    const wrapper = mountBuilder({
      id: 'r',
      type: 'page',
      children: [{
        id: 'h',
        type: 'heading',
        name: 'title',
        props: { text: 'Hello', level: 2 },
        style: { hidden: true },
      }],
    } as unknown as PageNode);
    await nextTick();
    await selectLastNode(wrapper);

    const row = quickRow(wrapper, 'Hidden')!;
    expect((row.get('input[type="checkbox"]').element as HTMLInputElement).checked).toBe(true);
    expect(row.find('.pb-props__quick-from').exists()).toBe(false);
  });

  it('shows the override that wins over an assignment in an older document, and replaces it on edit', async () => {
    const wrapper = mountBuilder({
      id: 'r',
      type: 'page',
      children: [{
        id: 'h',
        type: 'heading',
        name: 'title',
        props: { text: 'Hello', level: 2 },
        style: { hidden: true },
        responsive: { desktop: { hidden: false } },
        elementCode: setElementQuickProperty(DEFAULT_ELEMENT_CODE, 'style.hidden', true),
      }],
    } as unknown as PageNode);
    await nextTick();
    await selectLastNode(wrapper);

    const row = () => quickRow(wrapper, 'Hidden')!;
    const box = () => row().get('input[type="checkbox"]');
    expect((box().element as HTMLInputElement).checked).toBe(false);
    expect(row().find('.pb-props__quick-from').text()).toBe('Desktop');

    await box().setValue(true);
    await nextTick();
    expect((box().element as HTMLInputElement).checked).toBe(true);
    expect(row().find('.pb-props__quick-from').exists()).toBe(false);
    expect((wrapper.vm.model as unknown as { children: ElementNode[] }).children[0]!.responsive).toBeUndefined();
  });
});

describe('Quick Properties — one value for every breakpoint', () => {
  it('replaces only the overrides of the edited property, in one history step', async () => {
    const wrapper = mountBuilder({
      id: 'r', type: 'page', children: [{
        id: 'h', type: 'heading', name: 'title', props: { text: 'Hello', level: 2 },
        responsive: { tablet: { width: '20px' }, desktop: { width: '30px', gap: '4px' } },
      }],
    } as unknown as PageNode);
    await nextTick();
    await selectLastNode(wrapper);
    const node = () => (wrapper.vm.model as unknown as { children: ElementNode[] }).children[0]!;

    await quickRow(wrapper, 'Width')!.get('input').setValue('240px');
    await nextTick();
    expect(readElementQuickProperties(node().elementCode)).toMatchObject({ 'style.width': '240px' });
    expect(node().responsive).toEqual({ desktop: { gap: '4px' } });

    await wrapper.get('button[title^="Undo"]').trigger('click');
    await nextTick();
    expect(node().elementCode).toBeUndefined();
    expect(node().responsive).toEqual({ tablet: { width: '20px' }, desktop: { width: '30px', gap: '4px' } });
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
