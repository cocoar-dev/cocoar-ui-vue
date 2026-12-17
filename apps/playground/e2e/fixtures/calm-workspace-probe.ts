// A small app made of real components, mounted into an existing page by the
// Calm Workspace preset tests (Phase 2 of .alta/plans/2026-12-14-calm-workspace.md).
// Render functions only, so the same file runs from the playground's sources and
// in a consumer built against the package.
/* eslint-disable vue/one-component-per-file -- a fixture that mounts a small app of its own */
import { createApp, defineComponent, h, ref } from 'vue';
import {
  CoarButton,
  CoarCard,
  CoarDataList,
  CoarFormField,
  CoarNotice,
  CoarOverlayHost,
  CoarOverlayPlugin,
  CoarSelect,
  CoarTag,
  CoarTextInput,
  useDialog,
} from '@cocoar/vue-ui';

const orders = [
  { id: 1, label: 'A-2401 · Verlag Morgenrot' },
  { id: 2, label: 'A-2402 · Stadtbibliothek Auwald' },
  { id: 3, label: 'A-2403 · Kleinverlag Sonnhalde' },
];

function list(where: 'card' | 'free') {
  const selected = ref<(string | number)[]>([2]);
  return () =>
    h(
      CoarDataList,
      {
        items: orders,
        itemKey: (order: (typeof orders)[number]) => order.id,
        selection: 'single',
        selected: selected.value,
        'onUpdate:selected': (keys: (string | number)[]) => (selected.value = keys),
        // px, not rem: the pages compared have different root font sizes.
        height: '144px',
        'aria-label': where === 'card' ? 'Auswahl auf Karte' : 'Auswahl auf freier Fläche',
        'data-probe-list': where,
      },
      {
        // The second, not only colour, feature of a selected row is the app's: the
        // item slot tells it `selected`, and the app shows a mark and a word.
        item: ({ item, selected }: { item: (typeof orders)[number]; selected: boolean }) =>
          h('span', { 'data-probe-order': item.id }, [
            item.label,
            selected ? h('span', { 'data-probe-mark': '' }, ' ✓ Ausgewählt') : null,
          ]),
      },
    );
}

const states = ['Neu', 'In Prüfung', 'Versandbereit'].map((value) => ({ value, label: value }));

// Opens a confirm dialog in the overlay, with this button as its context.
const DialogButton = defineComponent({
  setup() {
    const dialog = useDialog();
    return () =>
      h(
        CoarButton,
        {
          variant: 'secondary',
          'data-probe-dialog': '',
          onClick: () => dialog.confirm({ title: 'Speichern?', message: 'Probe im Dialog.' }),
        },
        { default: () => 'Dialog öffnen' },
      );
  },
});

/** Mounts the probe; `host` adds an overlay host for an app without one (the built consumer). */
export function mountProbe(target: HTMLElement, options: { host?: boolean } = {}) {
  const text = ref('Probe');
  const state = ref<string | null>('Neu');
  const cardList = list('card');
  const freeList = list('free');
  const app = createApp({
    render: () =>
      h('section', { class: 'calm-probe', 'data-calm-probe': '' }, [
        h(
          'p',
          { 'data-probe-text': 'primary', style: 'color: var(--coar-text-neutral-primary)' },
          'Haupttext',
        ),
        h(
          'p',
          { 'data-probe-text': 'secondary', style: 'color: var(--coar-text-neutral-secondary)' },
          'Sekundärtext',
        ),
        h('div', { 'data-probe-free': '' }, [freeList()]),
        h(CoarCard, { 'data-probe-card': '' }, { default: () => [cardList()] }),
        h(
          CoarFormField,
          { label: 'Feld' },
          {
            default: () =>
              h(CoarTextInput, {
                modelValue: text.value,
                'onUpdate:modelValue': (v: string) => (text.value = v),
                'data-probe-field': '',
              }),
          },
        ),
        h(
          CoarFormField,
          { label: 'Feld mit Fehler', error: 'Bitte prüfen.' },
          { default: () => h(CoarTextInput, { modelValue: '0', 'data-probe-field-error': '' }) },
        ),
        h('p', { 'data-probe-status': '' }, [
          h(CoarTag, { variant: 'success' }, { default: () => 'Erledigt' }),
          h(CoarTag, { variant: 'warning' }, { default: () => 'Offen' }),
          h(CoarTag, { variant: 'error' }, { default: () => 'Fehler' }),
        ]),
        h('p', { 'data-probe-status-text': '' }, [
          h(
            'span',
            { 'data-status': 'success', style: 'color: var(--coar-text-semantic-success-bold)' },
            '+ 12 Stück',
          ),
          ' ',
          h(
            'span',
            { 'data-status': 'error', style: 'color: var(--coar-text-semantic-error-bold)' },
            '− 3 Stück',
          ),
        ]),
        h(
          CoarFormField,
          { label: 'Status' },
          {
            default: () =>
              h(CoarSelect, {
                modelValue: state.value,
                options: states,
                'onUpdate:modelValue': (v: string | null) => (state.value = v),
                'data-probe-select': '',
              }),
          },
        ),
        h(CoarButton, { 'data-probe-button': '' }, { default: () => 'Speichern' }),
        h(
          CoarButton,
          { variant: 'tertiary', 'data-probe-tertiary': '' },
          { default: () => 'Tertiär' },
        ),
        h(
          CoarNotice,
          { variant: 'accent', 'data-probe-notice': '' },
          { default: () => 'Hinweis auf Akzentfläche' },
        ),
        h(DialogButton),
        options.host ? h(CoarOverlayHost) : null,
      ]),
  });
  app.use(CoarOverlayPlugin);
  app.mount(target);
  return () => app.unmount();
}
