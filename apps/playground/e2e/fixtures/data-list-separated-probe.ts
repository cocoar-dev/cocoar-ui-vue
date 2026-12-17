// CoarDataList with `separated`, mounted into an existing page by
// data-list-separated.spec.ts (Phase 3.2 of .alta/plans/2026-12-14-calm-workspace.md).
// The template shows a second, non-colour sign of the selection (✓ and a word);
// hover, selection and focus are the list's own.
/* eslint-disable vue/one-component-per-file -- a fixture that mounts a small app of its own */
import { createApp, defineComponent, h, ref, type PropType } from 'vue';
import {
  CoarCard,
  CoarDataList,
  type CoarDataListDropEvent,
  type CoarDataListKey,
} from '@cocoar/vue-ui';

interface Order {
  id: number;
  number: string;
  customer: string;
  note: string;
  group: string;
  children?: Order[];
}

const customers = ['Verlag Morgenrot', 'Stadtbibliothek Auwald', 'Kleinverlag Sonnhalde'];
const make = (id: number): Order => ({
  id,
  number: 'A-' + (2400 + id),
  customer: customers[id % 3],
  // Every fifth entry has a second line, so heights vary.
  note: id % 5 === 0 ? 'Zweite Zeile: Lieferung an die Zweigstelle, Rechnung an die Zentrale.' : '',
  group: id % 2 ? 'Ungerade' : 'Gerade',
});
const few = [1, 2, 3, 4].map(make);
const many = Array.from({ length: 500 }, (_, i) => make(i + 1));
const nested: Order[] = [
  { ...make(1), children: [make(11), { ...make(12), children: [make(121)] }] },
  make(2),
];

const Entry = defineComponent({
  props: {
    item: { type: Object as PropType<Order>, required: true },
    selected: Boolean,
  },
  setup(props) {
    return () =>
      h('div', { 'data-entry': props.item.id }, [
        h('div', { style: 'display: flex; justify-content: space-between; gap: 8px' }, [
          h('b', { 'data-label': '' }, props.item.number + ' · ' + props.item.customer),
          props.selected ? h('span', { 'data-mark': '' }, '✓ Ausgewählt') : null,
        ]),
        props.item.note ? h('p', { style: 'margin: 0' }, props.item.note) : null,
      ]);
  },
});

type ListProps = Record<string, unknown>;

const Probe = defineComponent({
  setup() {
    const selected = ref<CoarDataListKey[]>([2]);
    const multi = ref<CoarDataListKey[]>([1, 3]);
    const manySelected = ref<CoarDataListKey[]>([]);
    const search = ref('');
    const density = ref<'s' | 'm' | 'l'>('m');
    const layout = ref<'list' | 'grid'>('list');
    const expanded = ref<CoarDataListKey[]>([1, 12]);
    const lastReorder = ref('');
    const manySeparated = ref(true);

    const list = (name: string, props: ListProps, extra: { style?: string } = {}) =>
      h('div', { 'data-probe': name, style: 'margin-block: 12px; ' + (extra.style ?? '') }, [
        h(
          CoarDataList,
          {
            items: few,
            itemKey: (o: Order) => o.id,
            selection: 'single',
            selected: selected.value,
            'onUpdate:selected': (keys: CoarDataListKey[]) => (selected.value = keys),
            height: '260px',
            ariaLabel: 'Aufträge ' + name,
            ...props,
          },
          {
            item: ({ item, selected: on }: { item: Order; selected: boolean }) =>
              h(Entry, { item, selected: on }),
          },
        ),
      ]);

    return () =>
      h('section', { 'data-list-probe': '', style: 'padding: 16px; max-width: 720px' }, [
        list('separated', { separated: true }),
        list('plain', {}),
        h(CoarCard, { variant: 'neutral', 'data-probe-card': 'unset' }, () =>
          list('card-unset', { separated: true }),
        ),
        h(CoarCard, { variant: 'neutral', 'data-probe-card': 'set' }, () =>
          // Set on the list itself, as the docs show.
          list('card', {
            separated: true,
            style: '--coar-data-list-row-surface: var(--coar-background-neutral-primary)',
          }),
        ),
        list('dividers', { separated: true, dividers: true }),
        list('unstyled', { separated: true, unstyledItems: true }),
        list('grid', { separated: true, layout: 'grid', tileMinWidth: '10rem' }),
        list('grid-plain', { layout: 'grid', tileMinWidth: '10rem' }),
        list('gap0', { separated: true, gap: 0 }),
        list('gap8', { separated: true, gap: '8px' }),
        list('multi', {
          separated: true,
          selection: 'multiple',
          selected: multi.value,
          'onUpdate:selected': (keys: CoarDataListKey[]) => (multi.value = keys),
        }),
        list('disabled', { separated: true, disabled: true }),
        list('nested', {
          separated: true,
          items: nested,
          children: (o: Order) => o.children,
          expanded: expanded.value,
          'onUpdate:expanded': (keys: CoarDataListKey[]) => (expanded.value = keys),
        }),
        list('grouped', { separated: true, items: many.slice(0, 6), groupBy: (o: Order) => o.group }),
        h('div', { 'data-last-reorder': lastReorder.value }, [
          list('reorder', {
            separated: true,
            reorderable: true,
            dragEngine: 'pointer',
            onReorder: (event: CoarDataListDropEvent<Order>) =>
              (lastReorder.value = JSON.stringify({ keys: event.keys, toIndex: event.toIndex })),
          }),
        ]),
        // Mixed cases, each with and without the opt-in on the outer list: an older list
        // inside an item, and a grid child level (child tiles in a band).
        ...(
          [
            // name, outer opt-in, outer dividers, inner opt-in
            ['host-sep', true, false, false],
            ['host-plain', false, false, false],
            ['hostdiv-sep', true, true, false],
            ['hostdiv-plain', false, true, false],
            ['hostdiv-inner-sep', false, true, true],
          ] as const
        ).map(([name, outer, dividers, inner]) =>
          h('div', { 'data-probe': name, style: 'margin-block: 12px' }, [
            h(
              CoarDataList,
              {
                items: few.slice(0, 1),
                itemKey: (o: Order) => o.id,
                separated: outer,
                dividers,
                height: '200px',
                ariaLabel: 'Außen ' + name,
              },
              {
                item: () =>
                  h(
                    CoarDataList,
                    {
                      items: few,
                      itemKey: (o: Order) => o.id,
                      selection: 'single',
                      separated: inner,
                      height: '160px',
                      ariaLabel: 'Innen ' + name,
                      'data-inner': '',
                    },
                    { item: ({ item }: { item: Order }) => h('span', item.number) },
                  ),
              },
            ),
          ]),
        ),
        ...[true, false].map((on) =>
          list('childgrid-' + (on ? 'sep' : 'plain'), {
            separated: on,
            items: nested,
            children: (o: Order) => o.children,
            childLevel: { layout: 'grid', tileMinWidth: '8rem' },
            expanded: [1],
            gap: undefined,
          }),
        ),
        h('div', { 'data-controls': '' }, [
          h(
            'button',
            { type: 'button', 'data-density': '', onClick: () => (density.value = density.value === 'm' ? 's' : density.value === 's' ? 'l' : 'm') },
            'Dichte',
          ),
          h(
            'button',
            { type: 'button', 'data-layout': '', onClick: () => (layout.value = layout.value === 'list' ? 'grid' : 'list') },
            'Darstellung',
          ),
          h(
            'button',
            { type: 'button', 'data-separated-toggle': '', onClick: () => (manySeparated.value = !manySeparated.value) },
            'Getrennt',
          ),
        ]),
        list('many', {
          separated: manySeparated.value,
          items: many,
          selected: manySelected.value,
          'onUpdate:selected': (keys: CoarDataListKey[]) => (manySelected.value = keys),
          search: search.value,
          'onUpdate:search': (value: string) => (search.value = value),
          showSearch: true,
          searchBy: ['number', 'customer'],
          emptyText: 'Keine Treffer',
          density: density.value,
          layout: layout.value,
          height: '320px',
        }),
      ]);
  },
});

export function mountProbe(host: HTMLElement) {
  const app = createApp(Probe);
  app.mount(host);
  return () => app.unmount();
}
