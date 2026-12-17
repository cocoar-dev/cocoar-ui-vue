// Feasibility probe for CoarDataGrid with separated rows (Phase 3.4 of
// .alta/plans/2026-12-14-calm-workspace.md). Mounted into an existing page by
// data-grid-separated.spec.ts (opt-in: CALM_GRID_PROBE=1); nothing here is registered by
// the playground itself.
//
// Two real grids with the same invented data, one above the other (reference first):
//   reference – the grid as it is (cocoarTheme + ag-theme-cocoar.css, role adapter),
//   separated – the same grid, opted in locally: neutral row tint and a 4 px optical gap
//               drawn as the row's own bottom border, i.e. inside the row height AG Grid
//               measures and positions. No margin, no moved rows, nothing global: the
//               rules below only match grids carrying [data-grid-probe="separated"], and
//               the style element exists only while the probe is mounted.
//
// To look at it by hand: start the playground (`pnpm --dir apps/playground dev`), open
// /design-review?frame=1&kind=states&profile=legacy&mode=light&mobile=false and run in the
// console:
//   const m = await import('/@fs<repo>/apps/playground/e2e/fixtures/data-grid-separated-probe.ts');
//   const host = document.createElement('div'); document.querySelector('main').prepend(host);
//   m.mountProbe(host); window.__gridProbe.set({ scene: 'tree' });
/* eslint-disable vue/one-component-per-file -- a fixture that mounts a small app of its own */
import { createApp, defineComponent, h, reactive, ref, type PropType } from 'vue';
import { CoarOverlayHost, CoarOverlayPlugin } from '@cocoar/vue-ui';
import { createCoarLocalization } from '@cocoar/vue-localization';
import { CoarDataGrid, CoarGridBuilder } from '@cocoar/vue-data-grid';
import type { GridApi } from 'ag-grid-community';

export type ProbeScene = 'flat' | 'tree' | 'auto' | 'range';
export type ProbeVariant = 'reference' | 'separated';

interface Order {
  id: string;
  number: string;
  customer: string;
  status: 'neu' | 'pruefung' | 'druck' | 'fertig';
  qty: number;
  amount: number;
  due: string;
  note: string;
  site: string;
  children?: Order[];
}

const CUSTOMERS = [
  'Verlag Morgenrot',
  'Stadtbibliothek Auwald',
  'Kleinverlag Sonnhalde',
  'Genossenschaft der Buchbinderinnen und Buchbinder im oberen Talgrund, Abteilung Sonderanfertigungen',
  'Druckwerk Lindenhof',
  'Atelier Kornblume',
];
const STATUSES: Order['status'][] = ['neu', 'pruefung', 'druck', 'fertig'];
const SITES = ['Halle A', 'Halle B', 'Versand'];

/** 400 invented print orders, deterministic. */
function makeOrders(count = 400): Order[] {
  return Array.from({ length: count }, (_, i) => {
    const n = 2401 + i;
    return {
      id: 'o' + n,
      number: 'A-' + n,
      customer: CUSTOMERS[i % CUSTOMERS.length],
      status: STATUSES[(i * 7) % STATUSES.length],
      qty: 20 + ((i * 37) % 480),
      amount: Math.round(((i * 7919) % 250000) + 900) / 100,
      due: `2027-0${1 + (i % 9)}-${String(1 + (i % 28)).padStart(2, '0')}`,
      note: i % 5 === 0 ? 'Rückfrage zum Papier, Muster liegt bei' : 'Standardlauf',
      site: SITES[i % SITES.length],
    };
  });
}

function makeTree(): Order[] {
  const base = makeOrders(24);
  return base.slice(0, 6).map((parent, p) => ({
    ...parent,
    children: base.slice(6 + p * 3, 9 + p * 3).map((child) => ({ ...child, id: child.id + '-' + p })),
  }));
}

/** The opt-in of the probe: custom properties on the grid wrapper and two row rules. */
export const SEPARATED_CSS = `
[data-grid-probe='separated'] {
  --probe-gap: 4px;
  --probe-row-surface: var(--coar-background-neutral-secondary);
  --probe-page: var(--coar-background-neutral-primary);
  --ag-row-border: var(--probe-gap) solid var(--probe-page);
  --ag-column-border: solid 1px transparent;
  --ag-row-height: calc(var(--coar-d-ag-row-height, 40px) + var(--probe-gap));
}
[data-grid-probe='separated'] .ag-row { background-color: var(--probe-row-surface); }
[data-grid-probe='separated'] .ag-row.ag-row-last { border-bottom-color: var(--probe-page); }
/* Experiment only (gapPassThrough): the gap stops being part of the row above. */
[data-grid-probe='separated'][data-gap-pass] .ag-row { pointer-events: none; }
[data-grid-probe='separated'][data-gap-pass] .ag-row > .ag-cell { pointer-events: auto; }
/* Experiment only (autoPad): AG Grid sets an autoHeight row to the measured cell height
   without the row border, so the measured cell gets the gap as extra bottom padding. */
[data-grid-probe='separated'][data-auto-pad] { --probe-auto-comp: calc(var(--probe-gap) - 1px); }
[data-grid-probe='separated'][data-auto-pad] .ag-cell-auto-height { padding-bottom: var(--probe-auto-comp); }
`;

const settings = reactive({
  scene: 'flat' as ProbeScene,
  width: '1200px',
  height: '420px',
  variants: ['reference', 'separated'] as ProbeVariant[],
  /** Only for the cost measurement: the separated grid keeps the reference height. */
  keepHeight: false,
  /** autoHeight on the customer column ('auto' scene) or a getRowHeight function. */
  heightMode: 'auto' as 'auto' | 'auto-lh' | 'fn',
  /** Experiment: compensate the gap in autoHeight cells. */
  autoPad: false,
  /** Experiment: pointer events pass through the gap (rows none, cells auto). */
  gapPassThrough: false,
});
const apis: Partial<Record<ProbeVariant, GridApi<Order>>> = {};
const events = reactive<{ variant: ProbeVariant; type: string; row?: string; col?: string }[]>([]);
const search = reactive<Record<ProbeVariant, string>>({ reference: '', separated: '' });

function builderFor(variant: ProbeVariant, scene: ProbeScene) {
  const log = (type: string, row?: string, col?: string) => events.push({ variant, type, row, col });
  const b = CoarGridBuilder.create<Order>();
  const wide = scene === 'auto' && settings.heightMode !== 'fn';
  // Wrapped text as an app would set it: 20 px lines, 10 px above and below (Calm rows).
  const tight = scene === 'auto' && settings.heightMode === 'auto-lh';
  if (scene === 'tree') {
    const openRows = ref<string[]>(['o2401']);
    b.columns([
      (col) => col.tree('number').header('Auftrag').width(200),
      (col) => col.field('customer').header('Auftraggeber').width(320),
      (col) => col.number('qty', { decimals: 0 }).header('Menge').width(110).editable(true),
      (col) => col.field('site').header('Ort').width(120),
    ])
      .treeData({ children: (row) => row.children ?? [], rowId: (row) => row.id })
      .openRows(openRows)
      .rowData(makeTree());
  } else {
    b.columns([
      (col) => col.field('number').header('Auftrag').width(120).pinned('left').sortable().filter(true),
      (col) => {
        const c = col.field('customer').header('Auftraggeber').width(wide ? 260 : 300).sortable().filter(true);
        if (wide) c.customize((d) => {
          d.wrapText = true;
          d.autoHeight = true;
          // An inline padding wins over the experiment's rule, so it adds the compensation itself.
          if (tight) d.cellStyle = { lineHeight: '20px', paddingTop: '10px', paddingBottom: 'calc(10px + var(--probe-auto-comp, 0px))' };
        });
        return c;
      },
      (col) =>
        col
          .tag('status', { variantMap: { neu: 'info', pruefung: 'warning', druck: 'accent', fertig: 'success' } })
          .header('Status')
          .width(130),
      (col) => col.number('qty', { decimals: 0 }).header('Menge').width(110).sortable().editable(true),
      (col) => col.currency('amount', { currencyCode: 'EUR' }).header('Betrag').width(140).sortable(),
      (col) => col.field('due').header('Termin').width(130).sortable(),
      (col) => col.text('note').header('Notiz').width(300).editable(true),
      (col) => col.field('site').header('Ort').width(110).pinned('right'),
    ])
      .rowId((p) => p.data.id)
      .rowData(makeOrders())
      .rowSelection('multiple', { checkboxes: true });
    if (scene === 'flat') {
      b.options({
        defaultColDef: { floatingFilter: true },
        pinnedTopRowData: [
          { id: 'top', number: 'Vorlage', customer: 'Fixierte Zeile oben', status: 'neu', qty: 0, amount: 0, due: '', note: '', site: '—' },
        ],
        pinnedBottomRowData: [
          { id: 'sum', number: 'Summe', customer: '400 Aufträge', status: 'fertig', qty: 0, amount: 0, due: '', note: '', site: '—' },
        ],
      });
    }
    if (scene === 'auto' && settings.heightMode === 'fn') {
      b.options({ getRowHeight: (p) => (p.data && Number(p.data.id.slice(1)) % 3 === 0 ? 72 : undefined) });
    }
    if (scene === 'range') {
      // Cell (range) selection is an AG Grid Enterprise feature (CellSelectionModule).
      // The package registers AllCommunityModule only; the probe asks for it anyway.
      b.options({ cellSelection: true });
    }
  }
  b.onCellClicked((e) => log('cellClicked', e.data?.id, e.column.getColId()))
    .onRowClicked((e) => log('rowClicked', e.data?.id))
    .onCellValueChanged((e) => log('valueChanged', e.data?.id, String(e.newValue)))
    .onGridReady((e) => {
      apis[variant] = e.api;
    });
  return b;
}

const Grid = defineComponent({
  props: { variant: { type: String as PropType<ProbeVariant>, required: true } },
  setup(props) {
    const builder = builderFor(props.variant, settings.scene);
    const separated = props.variant === 'separated';
    return () =>
      h('figure', { style: 'margin: 0; display: grid; gap: 4px' }, [
        h('figcaption', { style: 'font: 12px/1.4 var(--coar-font-family-body)' },
          separated ? 'Getönte Zeilen mit 4-px-Fuge (Probe)' : 'Bisherige Darstellung'),
        h('div', { style: `height: ${settings.height}; display: flex` }, [
          h(CoarDataGrid, {
            builder,
            showSearch: settings.scene === 'flat',
            search: search[props.variant],
            'onUpdate:search': (v: string) => (search[props.variant] = v),
            'data-grid-probe': props.variant,
            'data-gap-pass': separated && settings.gapPassThrough ? '' : undefined,
            'data-auto-pad': separated && settings.autoPad ? '' : undefined,
            style:
              'display: flex; flex-direction: column; flex: 1 1 auto; height: 100%;' +
              (separated && settings.keepHeight ? ' --ag-row-height: var(--coar-d-ag-row-height, 40px);' : ''),
          }),
        ]),
      ]);
  },
});

declare global {
  interface Window {
    __gridProbe?: {
      set(next: Partial<typeof settings>): Promise<void>;
      api(variant: ProbeVariant): GridApi<Order> | undefined;
      events: typeof events;
      clearEvents(): void;
    };
  }
}

export function mountProbe(target: HTMLElement) {
  const style = document.createElement('style');
  style.dataset.gridProbe = '';
  style.textContent = SEPARATED_CSS;
  document.head.append(style);
  const epoch = ref(0);
  window.__gridProbe = {
    async set(next) {
      for (const v of Object.keys(apis) as ProbeVariant[]) delete apis[v];
      Object.assign(settings, next);
      epoch.value++;
      // Both grids are new; wait until each has reported ready and rendered rows.
      for (let i = 0; i < 200; i++) {
        await new Promise((r) => setTimeout(r, 25));
        if (settings.variants.every((v) => apis[v])) break;
      }
    },
    api: (variant) => apis[variant],
    events,
    clearEvents: () => events.splice(0),
  };
  const app = createApp({
    render: () =>
      h('section', { 'data-grid-probe-root': '', style: 'padding: 16px; display: grid; gap: 16px' }, [
        h(
          'div',
          { key: epoch.value + settings.scene, style: `width: ${settings.width}; max-width: 100%; display: grid; gap: 16px` },
          settings.variants.map((v) => h(Grid, { key: v, variant: v })),
        ),
        h(CoarOverlayHost),
      ]),
  });
  app.use(CoarOverlayPlugin);
  app.use(createCoarLocalization({ defaultLanguage: 'en' }));
  app.mount(target);
  return () => {
    app.unmount();
    style.remove();
    delete window.__gridProbe;
  };
}
