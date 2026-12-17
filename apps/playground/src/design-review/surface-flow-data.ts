// Invented print-shop orders for the complete workflow of the surface review:
// find, select, edit, fail to save, correct, save and return. Pure data and
// functions, so the browser test can compute the expected IDs on its own.

export const flowStates = ['Neu', 'In Prüfung', 'Versandbereit'] as const;
export type FlowStatus = (typeof flowStates)[number];

const customers = [
  'Verlag Morgenrot',
  'Stadtbibliothek Auwald',
  'Kleinverlag Sonnhalde',
  'Atelier Fünfeck',
  'Gemeinschaftsgarten Nordufer e. V.',
];
const products = [
  'Broschüre A5, 24 Seiten',
  'Plakat A2',
  'Notizbuch mit Fadenheftung',
  'Postkartenset',
  'Faltblatt DIN lang',
  'Jahresbericht A4 mit Klebebindung und Prägung',
];
const notes = [
  'Papier wie beim letzten Auftrag.',
  'Farbproof vor dem Druck an die Gestaltung senden.',
  '',
  'Lieferung an die Hintertür, Anlieferung nur vormittags zwischen acht und elf Uhr möglich.',
];

export interface FlowOrder {
  id: number;
  number: string;
  customer: string;
  product: string;
  quantity: number;
  status: FlowStatus;
  /** ISO date; formatted for display only. */
  due: string;
  /** Euro cents, so sorting does not depend on locale strings. */
  amount: number;
  note: string;
}

export const flowOrders: readonly FlowOrder[] = Array.from({ length: 120 }, (_, index) => ({
  id: 2401 + index,
  number: 'A-' + (2401 + index),
  customer: customers[index % customers.length],
  product: products[index % products.length],
  quantity: 20 + ((index * 37) % 480),
  status: flowStates[index % flowStates.length],
  due: '2026-12-' + String(1 + ((index * 7) % 28)).padStart(2, '0'),
  amount: 4900 + ((index * 21725) % 180000),
  note: notes[index % notes.length],
}));

export const flowSorts = [
  { value: 'number', label: 'Nummer' },
  { value: 'due', label: 'Termin, früheste zuerst' },
  { value: 'amount', label: 'Betrag, höchster zuerst' },
  { value: 'customer', label: 'Auftraggeber A–Z' },
] as const;
export type FlowSort = (typeof flowSorts)[number]['value'];

export const quantityLimits = { min: 1, max: 500 };

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const day = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const formatAmount = (cents: number) => euro.format(cents / 100);
export const formatDue = (iso: string) => day.format(new Date(iso + 'T12:00:00'));

export function initialFlow() {
  return {
    orders: flowOrders.map((order) => ({ ...order })),
    search: '',
    status: 'Alle' as string | null,
    sort: 'number' as FlowSort,
    selected: null as number | null,
    /** The order whose detail page is open. */
    editing: null as number | null,
    /** View in which the detail was opened; the view may change while it is open. */
    openedIn: null as null | 'table' | 'list',
    /** Where focus goes back to: the row action, the list or the open button. */
    trigger: null as null | 'row' | 'list' | 'open',
    /** Unsaved values of the open detail; they survive theme and view changes. */
    draft: null as null | { quantity: number | null; status: FlowStatus; note: string },
    attempted: false,
    message: '',
  };
}
export type FlowState = ReturnType<typeof initialFlow>;

/** Filter, search and sort once, for both presentations. */
export function visibleOrders(
  orders: readonly FlowOrder[],
  { search, status, sort }: Pick<FlowState, 'search' | 'status' | 'sort'>,
) {
  const needle = search.trim().toLocaleLowerCase('de');
  const compare: Record<FlowSort, (a: FlowOrder, b: FlowOrder) => number> = {
    number: (a, b) => a.id - b.id,
    due: (a, b) => a.due.localeCompare(b.due) || a.id - b.id,
    amount: (a, b) => b.amount - a.amount || a.id - b.id,
    customer: (a, b) => a.customer.localeCompare(b.customer, 'de') || a.id - b.id,
  };
  return orders
    .filter(
      (order) =>
        (!status || status === 'Alle' || order.status === status) &&
        (order.number + ' ' + order.customer + ' ' + order.product)
          .toLocaleLowerCase('de')
          .includes(needle),
    )
    .sort(compare[sort]);
}

export function quantityError(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value))
    return 'Bitte eine Menge angeben.';
  if (!Number.isInteger(value) || value < quantityLimits.min || value > quantityLimits.max)
    return `Die Menge muss zwischen ${quantityLimits.min} und ${quantityLimits.max} Stück liegen.`;
  return '';
}

// Control sample of the design guide: ten single-line bookings in a 348 px window,
// 22 px text line, 10 px above and below, 4 px joint. Seven fit completely:
// 7 × 42 + 6 × 4 = 318 px ≤ 348 px < 8 × 42 + 7 × 4 = 364 px.
export const ruler = { window: 348, line: 22, pad: 10, joint: 4, expected: 7 };
export const bookings = [
  ['01.12.', 'Papierlieferung Mühle Grauweiler', -84210],
  ['02.12.', 'Rechnung A-2401 Verlag Morgenrot', 129000],
  ['03.12.', 'Druckplatten', -18640],
  ['04.12.', 'Rechnung A-2403 Kleinverlag Sonnhalde', 56300],
  ['05.12.', 'Wartung Falzmaschine', -32000],
  ['08.12.', 'Rechnung A-2404 Atelier Fünfeck', 21450],
  ['09.12.', 'Farbe Schwarz und Cyan', -9870],
  ['10.12.', 'Rechnung A-2406 Verlag Morgenrot', 74000],
  ['11.12.', 'Kurier Innenstadt', -2450],
  ['12.12.', 'Rechnung A-2407 Stadtbibliothek Auwald', 38800],
].map(([date, text, cents], index) => ({
  id: index + 1,
  date: date as string,
  text: text as string,
  amount: cents as number,
}));
