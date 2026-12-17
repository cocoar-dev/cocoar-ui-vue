// Native tables in CoarTable with `separated`, mounted into an existing page by
// table-separated.spec.ts (Phase 3.1 of .alta/plans/2026-12-14-calm-workspace.md).
// The app owns the selection: a real button with aria-pressed, a visible mark and
// `data-selected` on the row. The table adds no interaction of its own.
import { createApp, defineComponent, h, ref, type VNode } from 'vue';
import { CoarButton, CoarCard, CoarTable, CoarTag } from '@cocoar/vue-ui';

const orders = [
  { id: 1, number: 'A-2401', customer: 'Verlag Morgenrot', amount: '1.240,00 €' },
  { id: 2, number: 'A-2402', customer: 'Stadtbibliothek Auwald', amount: '380,50 €' },
  { id: 3, number: 'A-2403', customer: 'Kleinverlag Sonnhalde', amount: '96,00 €' },
  {
    id: 4,
    number: 'A-2404',
    customer:
      'Genossenschaft der Buchbinderinnen und Buchbinder im oberen Talgrund, Abteilung Sonderanfertigungen',
    amount: '2.010,00 €',
  },
];

const head = (cols: string[]) =>
  h('thead', h('tr', cols.map((c) => h('th', { scope: 'col' }, c))));

const Probe = defineComponent({
  setup() {
    const selected = ref<number | null>(2);
    const pick = (id: number) => (selected.value = selected.value === id ? null : id);

    const row = (order: (typeof orders)[number]): VNode => {
      const on = selected.value === order.id;
      return h('tr', { 'data-order': order.id, 'data-selected': on }, [
        h('th', { scope: 'row' }, [
          h(
            'button',
            {
              type: 'button',
              class: 'probe-pick',
              'aria-pressed': on,
              onClick: () => pick(order.id),
            },
            [h('span', { 'aria-hidden': 'true' }, on ? '✓ ' : '○ '), order.number],
          ),
        ]),
        h('td', { 'data-label': '' }, order.customer),
        h('td', { class: 'text-right nowrap' }, order.amount),
        h('td', [
          order.id === 3
            ? h('a', { href: '#order-3' }, 'Beleg')
            : h(CoarTag, { size: 's' }, () => (on ? 'Ausgewählt' : 'Offen')),
        ]),
        h('td', [
          h(CoarButton, { variant: 'secondary', size: 's', 'data-action': order.id }, () => 'Öffnen'),
        ]),
      ]);
    };

    const table = (
      name: string,
      props: { separated: boolean; compact?: boolean; hover?: boolean },
      body: () => VNode[],
      extra: { dir?: string } = {},
    ) =>
      h('div', { 'data-probe': name, dir: extra.dir, style: 'margin-block: 12px' }, [
        h(CoarTable, props, () => [
          h('caption', 'Aufträge · ' + name),
          head(['Auftrag', 'Auftraggeber', 'Betrag', 'Status', 'Aktion']),
          h('tbody', body()),
          h('tfoot', h('tr', [h('td', { colspan: 4 }, 'Summe'), h('td', '3.726,50 €')])),
        ]),
      ]);

    return () =>
      h('section', { 'data-table-probe': '', style: 'padding: 16px' }, [
        table('separated', { separated: true }, () => orders.map(row)),
        table('compact', { separated: true, compact: true }, () => orders.slice(0, 2).map(row)),
        table('no-hover', { separated: true, hover: false }, () => orders.slice(0, 2).map(row)),
        table('empty', { separated: true }, () => [
          h('tr', h('td', { colspan: 5, 'data-empty': '' }, 'Keine Aufträge im Filter.')),
        ]),
        table('rowspan', { separated: true }, () => [
          h('tr', [
            h('th', { scope: 'row', rowspan: 2, 'data-span': '' }, 'Gruppe'),
            h('td', 'a'),
            h('td', 'b'),
            h('td', 'c'),
            h('td', 'd'),
          ]),
          h('tr', { 'data-second': '' }, [h('td', 'e'), h('td', 'f'), h('td', 'g'), h('td', 'h')]),
        ]),
        table('rtl', { separated: true }, () => orders.slice(0, 1).map(row), { dir: 'rtl' }),
        // A neutral card has the rows' default tint: once as it is, once with the row
        // surface set on the table itself (the documented way, no CSS from outside).
        h(CoarCard, { variant: 'neutral', 'data-probe': 'card-unset' }, () =>
          h(CoarTable, { separated: true }, () => [
            head(['Auftrag', 'Betrag']),
            h('tbody', [h('tr', [h('td', 'A-2401'), h('td', '1.240,00 €')])]),
          ]),
        ),
        h('div', { 'data-probe': 'card', style: 'margin-block: 12px' }, [
          h(CoarCard, { variant: 'neutral' }, () =>
            h(
              CoarTable,
              {
                separated: true,
                style: '--coar-table-row-surface: var(--coar-background-neutral-primary)',
              },
              () => [
                head(['Auftrag', 'Auftraggeber', 'Betrag', 'Status', 'Aktion']),
                h('tbody', orders.slice(0, 3).map(row)),
              ],
            ),
          ),
        ]),
        // A bordered table nested in a cell: the outer table's rules must not reach it.
        // The same nested table under a table without `separated`, and on its own.
        ...(
          [
            ['nested-in-separated', { separated: true }],
            ['nested-in-default', {}],
            ['nested-alone', null],
          ] as const
        ).map(([name, outer]) => {
          const inner = () =>
            h(CoarTable, { variant: 'bordered', hover: false, 'data-inner': '' }, () => [
              head(['Teil', 'Menge']),
              h('tbody', [
                h('tr', [h('td', 'Umschlag'), h('td', '120')]),
                h('tr', [h('td', 'Innenteil'), h('td', '96')]),
              ]),
            ]);
          return h('div', { 'data-probe': name, style: 'margin-block: 12px' }, [
            outer
              ? h(CoarTable, { ...outer, hover: false }, () => [
                  head(['Auftrag', 'Positionen']),
                  h('tbody', [h('tr', [h('th', { scope: 'row' }, 'A-2401'), h('td', [inner()])])]),
                ])
              : inner(),
          ]);
        }),
        ...(['default', 'plain', 'bordered'] as const).map((variant) =>
          h('div', { 'data-probe': variant }, [
            h(CoarTable, { variant }, () => [
              head(['Auftrag', 'Betrag']),
              h('tbody', [
                h('tr', [h('td', 'A-2401'), h('td', '1.240,00 €')]),
                h('tr', [h('td', 'A-2402'), h('td', '380,50 €')]),
              ]),
            ]),
          ]),
        ),
      ]);
  },
});

export function mountProbe(host: HTMLElement) {
  const app = createApp(Probe);
  app.mount(host);
  return () => app.unmount();
}
