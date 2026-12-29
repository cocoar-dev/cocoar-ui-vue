import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { COAR_LOCALIZATION_KEY, CoarLocalizationService } from '@cocoar/vue-localization';
import CoarPageBuilder from '../CoarPageBuilder.vue';
import { QUICK_PROPERTY_PRESETS } from '../elements/registry';
import type { PageCompositionRepository } from '../compositions';
import type { PageNode } from '../schema';

/** Every text the Builder translates shows as its key in brackets, so all other words are fixed in the code. */
function mountTranslated(schema: PageNode, props: Record<string, unknown> = {}) {
  const service = new CoarLocalizationService();
  vi.spyOn(service, 't').mockImplementation((key) => `[${key}]`);
  return mount(CoarPageBuilder, {
    props: { modelValue: schema, ...props },
    global: { provide: { [COAR_LOCALIZATION_KEY as symbol]: service } },
    attachTo: document.body,
  });
}

/** Words on screen that no key supplies; `known` holds content of the document, ids and code. */
function fixedTexts(root: Element, known: readonly string[]): string[] {
  const found = new Set<string>();
  const add = (text: string | null) => {
    let rest = (text ?? '').replace(/\[[\w.-]+\]/g, '');
    for (const word of [...known].sort((a, b) => b.length - a.length)) rest = rest.replaceAll(word, '');
    if (/[A-Za-z]{2,}/.test(rest)) found.add((text ?? '').trim());
  };
  const visit = (element: Element) => {
    if (element.matches('code, script, style, textarea, .coar-script-editor')) return;
    for (const name of ['title', 'aria-label', 'placeholder']) if (element.hasAttribute(name)) add(element.getAttribute(name));
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) add(child.textContent);
      else if (child instanceof Element) visit(child);
    }
  };
  visit(root);
  return [...found];
}

const DOCUMENT = {
  id: 'root', type: 'page', name: 'root', children: [
    { id: 'zfield', type: 'text-input', name: 'zfield', props: { label: 'zlabel' }, responsive: { desktop: { width: '5px', padding: '2px' } } },
    { id: 'zbutton', type: 'button', name: 'zbutton', props: { label: 'zlabel', action: 'zaction' } },
    { id: 'zchoice', type: 'select', name: 'zchoice', props: { label: 'zlabel', options: [{ value: 'zvalue', label: 'zlabel' }] } },
    { id: 'zimage', type: 'image', name: 'zimage', props: {} },
    { id: 'zfeedback', type: 'feedback', name: 'zfeedback', props: { kind: 'form-error' } },
    { id: 'zrepeat', type: 'repeat', name: 'zrepeat', props: { contextPath: 'zpath' }, children: [] },
  ],
} as unknown as PageNode;
const KNOWN = [
  'zfield', 'zbutton', 'zchoice', 'zimage', 'zfeedback', 'zrepeat', 'zlabel', 'zvalue', 'zaction', 'zpath', 'page · root', 'root',
  'text-input', 'button', 'select', 'image', 'feedback', 'repeat', '100%', '5px', '2px', '480px',
  // Examples of CSS values and ids.
  'e.g. 0, 240px', 'e.g. auto, 100%', 'e.g. 100dvh', 'e.g. 380px, 50%', 'e.g. 448px', 'e.g. 16px', 'e.g. auth:set-language',
  'page.element.property', 'min ', 'max ', '390px', '1280px',
];

describe('texts of the Builder', () => {
  let wrapper: VueWrapper | undefined;
  afterEach(() => { wrapper?.unmount(); vi.restoreAllMocks(); });

  it('has a translation key for everything the editor and the panel show', async () => {
    wrapper = mountTranslated(DOCUMENT);
    await nextTick();
    const found = new Set(fixedTexts(wrapper.element, KNOWN));
    await wrapper.get('button[title="[coar.pageBuilder.chrome.insertElements]"]').trigger('click');
    await nextTick();
    await wrapper.get('#pb-library-search').setValue('zzz');
    for (const text of fixedTexts(wrapper.element, KNOWN)) found.add(text);

    await wrapper.get('button[title="[coar.pageBuilder.chrome.outline]"]').trigger('click');
    await nextTick();
    const rows = wrapper.findAll('.pb-tree-row');
    expect(rows).toHaveLength(7);
    for (const row of rows) {
      await row.trigger('click');
      await nextTick();
      for (const toggle of wrapper.findAll('.pb-compound__toggle')) await toggle.trigger('click');
      for (const text of fixedTexts(wrapper.element, KNOWN)) found.add(text);
    }
    expect([...found]).toEqual([]);
  });

  it('has a translation key for everything the other tabs show', async () => {
    const compositionRepository = { list: async () => [], get: async () => undefined } as unknown as PageCompositionRepository;
    wrapper = mountTranslated(DOCUMENT, { compositionRepository, config: { contextFields: [{ path: 'zpath', type: 'array' }] } });
    await nextTick();
    const found = new Set<string>();
    const tabs = wrapper.findAll('[role="tab"]');
    expect(tabs).toHaveLength(6);
    for (const tab of tabs) {
      await tab.trigger('click');
      await nextTick();
      await nextTick();
      for (const text of fixedTexts(wrapper.element, KNOWN)) found.add(text);
    }
    expect([...found]).toEqual([]);
  });

  it('gives a choice another key than the property with the same English name', () => {
    const hidden = QUICK_PROPERTY_PRESETS.overflow.options.find((option) => option.value === 'hidden');
    expect(hidden?.label.key).toBe('coar.pageBuilder.option.overflow.hidden');
    expect(QUICK_PROPERTY_PRESETS.hidden.label.key).toBe('coar.pageBuilder.quick.hidden');
  });
});
