export const scenes = {
  metrics: {
    title: 'Kennzahlen',
    question: 'Wie viel fehlt noch zum Tagesziel?',
    basis:
      'Card, Begriffspaare und Fortschritt trennen Werte, Einheiten und den fehlenden Messwert.',
    recipe:
      'K mit Classic vergleichen: Bleiben die Zahlen beim Wechsel von vier auf zwei und eine Spalte lesbar?',
    limit:
      'Umbruch und gemeinsame Ausrichtung liegen im Raster. Kein Bedarf für eine eigene Kennzahlen-API belegt.',
  },
  table: {
    title: 'Tabellenzeilen',
    question: 'Welche Aufträge warten auf Freigabe?',
    basis: 'Die Tabelle trägt Spaltenbezug, Auswahl und Aktionen. Beträge bleiben rechtsbündig.',
    recipe:
      'J mit Classic vergleichen: Hilft die Fuge beim Bearbeiten oder stört sie den Preisvergleich?',
    limit:
      'Getrennte Zeilen brauchen lokale Zellstile. Auf dem Telefon scrollt nur die Tabelle quer.',
  },
  cards: {
    title: 'Karten und Liste',
    question: 'Findest du denselben Auftrag in Liste und Raster wieder?',
    basis:
      'Card zeigt die Vorschau. DataList übernimmt Suche, Auswahl nach Schlüssel und Virtualisierung.',
    recipe:
      'Auftrag wählen, Ansicht wechseln, nach der Nummer suchen. Combined gegen J und K auf doppelte Konturen prüfen.',
    limit:
      'gap regelt den Abstand, nicht die Tönung. Bei unstyledItems muss der Slot Fokus, Hover und Auswahl zeichnen.',
  },
  settings: {
    title: 'Einstellungen',
    question: 'Welche Angaben kannst du vor der Übergabe noch ändern?',
    basis: 'FormField und Controls liefern Beschriftung, Fehler, Nur-Lesen und Deaktivierung.',
    recipe:
      'Erklärung und Feld als Einheit umbrechen. Bei Combined prüfen, ob der Rahmen von der Fehlermeldung ablenkt.',
    limit: 'Die Gruppierung ist Layout. Keine zweite Eingabefamilie nötig.',
  },
  flow: {
    title: 'Arbeitsablauf',
    question:
      'Findest du den Auftrag, korrigierst die Menge und landest wieder an derselben Stelle?',
    basis:
      'Tabelle und mehrzeilige Liste zeigen dieselben Aufträge mit denselben IDs. Suche, Status, Sortierung, Auswahl und Bildlauf hält die App.',
    recipe:
      'Suchen, filtern, sortieren, zu einem späteren Auftrag scrollen, bearbeiten, mit ungültiger Menge speichern, korrigieren, speichern. Danach die Farbwelt wechseln.',
    limit:
      'Getrennte Zeilen brauchen lokale Zell- und Slotregeln. Der Feldfehler steht im Status-Popover, nicht sichtbar unter dem Feld.',
  },
};

export type Scene = keyof typeof scenes;
export type Probe = 'single' | 'card' | 'free' | 'ruler';

interface Reading {
  id: string;
  label: string;
  value: number | null;
  unit: string;
  previous: number | null;
  previousUnit?: string;
}

const number = new Intl.NumberFormat('de-DE');

function display(reading: Reading) {
  const { value, unit, previous, previousUnit = unit } = reading;
  const format = (amount: number, space = ' ') =>
    number.format(amount) + (unit ? space + unit : '');
  let comparison = '';
  if (value !== null && previous !== null && previousUnit === unit) {
    const difference = value - previous;
    comparison =
      difference === 0
        ? 'Gleich wie gestern'
        : format(Math.abs(difference), '\u00a0') +
          (difference > 0 ? ' mehr' : ' weniger') +
          ' als gestern';
  }
  return { ...reading, text: value === null ? null : format(value), comparison };
}

// Keep the original eight readings and their order for the surface comparison.
export const metrics = [
  { id: 'target', label: 'Tagesziel', value: 160, unit: 'kg', previous: 160 },
  { id: 'roasted', label: 'Geröstet', value: 48, unit: 'kg', previous: 42 },
  { id: 'remaining', label: 'Offen', value: 112, unit: 'kg', previous: 118 },
  { id: 'approvals', label: 'Freigaben', value: 1, unit: '', previous: null },
  { id: 'waste', label: 'Ausschuss', value: 0, unit: 'kg', previous: 0 },
  { id: 'moisture', label: 'Restfeuchte', value: null, unit: '%', previous: 11.5 },
  {
    id: 'deviations',
    label: 'Röstungen mit abweichender Temperaturkurve',
    value: 2,
    unit: '',
    previous: 0,
  },
  { id: 'shifts', label: 'Schichten', value: 3, unit: '', previous: 3 },
].map(display);

export const production = metrics.slice(0, 3);
export const probeMetrics = [
  ...metrics,
  display({ id: 'batch', label: 'Chargengewicht', value: 12.5, unit: 'kg', previous: 12 }),
  display({
    id: 'packed',
    label: 'Verpackt',
    value: 36,
    unit: 'kg',
    previous: 72,
    previousUnit: 'Beutel',
  }),
  display({ id: 'samples', label: 'Rückstellproben', value: 4, unit: '', previous: 3 }),
  display({ id: 'duration', label: 'Mittlere Röstdauer', value: 13, unit: 'min', previous: 14.5 }),
];

const customers = [
  'Café Ufer',
  'Kaffeekollektiv am alten Güterbahnhof',
  'Nord',
  'Hotel Linde',
  'Markthalle West',
];
export const states = ['In Arbeit', 'Freigabe', 'Abholbereit'];
export const contexts = [
  { value: 'isolated', label: 'Isoliert' },
  { value: 'workspace', label: 'Freie Arbeitsfläche' },
  { value: 'dashboard', label: 'Dashboard' },
  { value: 'review', label: 'Prüfarbeitsplatz' },
] as const;
export type OrderContext = (typeof contexts)[number]['value'];
export const orders = Array.from({ length: 500 }, (_, index) => ({
  id: index + 1,
  number: 'R-' + String(index + 1).padStart(3, '0'),
  customer: customers[index % customers.length],
  date: 12 + (index % 5) + '.12.2026',
  status: states[index % states.length],
  price: (49.5 + ((index * 217.25) % 1800)).toLocaleString('de-DE', {
    style: 'currency',
    currency: 'EUR',
  }),
}));

export const book = orders.slice(0, 8);

export function initialData() {
  return {
    orderSearch: '',
    orderStatus: 'Alle' as string | null,
    checked: {} as Record<number, boolean>,
    opened: null as number | null,
    search: '',
    selected: [] as (number | string)[],
    notify: true,
    shift: 'early' as string | null,
    note: 'Bitte Probe für die nächste Schicht zurückstellen.',
    correction: '',
  };
}

export type ReviewData = ReturnType<typeof initialData>;
