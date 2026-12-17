// CoarFormField with `statusTrigger`, mounted into an existing page by
// form-field-status.spec.ts (Phase 3.3 of .alta/plans/2026-12-14-calm-workspace.md).
// A two-column form with real inputs, a select, a checkbox and buttons, the same form
// in a dialog with its footer, and a small API on `window.__ffProbe` for the test.
/* eslint-disable vue/one-component-per-file -- a fixture that mounts a small app of its own */
import { createApp, defineComponent, h, reactive, ref, type PropType } from 'vue';
import {
  CoarButton,
  CoarCheckbox,
  CoarDialogFooter,
  CoarFormField,
  CoarOverlayHost,
  CoarOverlayPlugin,
  CoarSelect,
  CoarTextInput,
  useDialog,
  type CoarFormFieldStatusTrigger,
  type CoarSelectOption,
} from '@cocoar/vue-ui';

type Trigger = CoarFormFieldStatusTrigger;
const LONG =
  'Die Rechnungsanschrift muss Straße, Hausnummer, Postleitzahl und Ort enthalten, damit die Sammelrechnung zugestellt werden kann.';

const states: CoarSelectOption<string>[] = [
  { value: 'neu', label: 'Neu' },
  { value: 'pruefung', label: 'In Prüfung' },
];

// `focusRole`: the probe sets the focus colour locally to the text colour, as the docs
// demo does where the theme's focus role is weak on its page (the existing theme).
const settings = reactive({
  trigger: 'click' as Trigger,
  long: false,
  width: '640px',
  min: '240px',
  focusRole: false,
  disabled: false,
  // Two amount fields whose CoarTextInput renders a prefix action before its input:
  // one with an id of its own, one with the field's id (phase 3.3, K2).
  prefix: false,
  amountError: '',
});
const values = reactive({
  first: '',
  address: '',
  state: null as string | null,
  quantity: '',
  accept: false,
  code: '',
});
const errors = reactive<Record<string, string | string[]>>({
  first: '',
  address: '',
  state: '',
  quantity: '',
  accept: '',
  code: '',
});
const submits = ref(0);

function validate() {
  errors.first = values.first.trim() ? '' : 'Vorname fehlt.';
  errors.address = values.address.trim()
    ? ''
    : settings.long
      ? [LONG, 'Postfächer werden nicht beliefert.']
      : 'Anschrift fehlt.';
  errors.state = values.state ? '' : 'Status wählen.';
  const qty = Number(values.quantity);
  errors.quantity =
    Number.isInteger(qty) && qty >= 1 && qty <= 500
      ? ''
      : 'Die Menge muss zwischen 1 und 500 Stück liegen.';
  errors.accept = values.accept ? '' : 'Bitte bestätigen.';
  errors.code = values.code.trim() ? '' : 'Kennung fehlt.';
}

/** Like an app on save: validate, then focus the first invalid field. */
function save() {
  submits.value++;
  validate();
  const first = Object.entries(errors).find(([, v]) => (Array.isArray(v) ? v.length : v));
  if (first) document.getElementById('ff-' + first[0])?.focus();
}

const Field = (
  key: keyof typeof values,
  props: Record<string, unknown>,
  control: () => ReturnType<typeof h>,
) =>
  h(
    CoarFormField,
    {
      id: 'ff-' + key,
      error: errors[key],
      statusTrigger: settings.trigger,
      disabled: settings.disabled,
      'data-field': key,
      ...props,
    },
    { default: control },
  );

const text = (key: 'first' | 'address' | 'quantity' | 'code', extra: Record<string, unknown> = {}) =>
  h(CoarTextInput, {
    modelValue: values[key],
    'onUpdate:modelValue': (v: string) => (values[key] = v),
    ...extra,
  });

const Form = defineComponent({
  setup() {
    return () =>
      h(
        'form',
        {
          'data-probe-form': '',
          novalidate: true,
          style: `display: grid; grid-template-columns: repeat(auto-fit, minmax(min(${settings.min}, 100%), 1fr)); gap: 16px; width: ${settings.width}; max-width: 100%`,
          onSubmit: (e: Event) => {
            e.preventDefault();
            save();
          },
        },
        [
          Field('first', { label: 'Vorname', required: true }, () => text('first')),
          Field(
            'address',
            { label: 'Rechnungsanschrift für Sammelbestellungen der Zweigstellen', required: true },
            () => text('address'),
          ),
          Field('state', { label: 'Status', required: true }, () =>
            h(CoarSelect, {
              modelValue: values.state,
              options: states,
              placeholder: 'Wählen',
              'onUpdate:modelValue': (v: string | null) => (values.state = v),
            }),
          ),
          Field('quantity', { label: 'Menge', required: true, hint: '1 bis 500 Stück' }, () =>
            text('quantity'),
          ),
          Field('accept', { label: 'Bedingungen akzeptiert', layout: 'inline', labelPosition: 'after' }, () =>
            h(CoarCheckbox, {
              modelValue: values.accept,
              'onUpdate:modelValue': (v: boolean) => (values.accept = v),
            }),
          ),
          // No label: no icon; the error still marks the input and is announced.
          Field('code', {}, () => text('code', { 'aria-label': 'Kennung' })),
          h('div', { 'data-actions': '', style: 'grid-column: 1 / -1; display: flex; gap: 8px; justify-content: flex-end' }, [
            h(CoarButton, { type: 'button', onClick: reset }, { default: () => 'Zurücksetzen' }),
            h(CoarButton, { type: 'submit', variant: 'primary' }, { default: () => 'Speichern' }),
          ]),
        ],
      );
  },
});

function reset() {
  Object.assign(values, { first: '', address: '', state: null, quantity: '', accept: false, code: '' });
  for (const k of Object.keys(errors)) errors[k] = '';
}

/** The body of a short dialog task: one field, actions in the dialog footer. */
const DialogBody = defineComponent({
  props: { close: { type: Function as PropType<() => void>, default: undefined } },
  setup() {
    const qty = ref('0');
    const error = ref('');
    const saved = ref(0);
    const store = () => {
      saved.value++;
      const n = Number(qty.value);
      error.value = n >= 1 && n <= 500 ? '' : 'Die Menge muss zwischen 1 und 500 Stück liegen.';
      if (error.value) document.getElementById('ff-dialog-qty')?.focus();
    };
    return () =>
      h('form', { 'data-dialog-form': '', 'data-saved': saved.value, novalidate: true, onSubmit: (e: Event) => { e.preventDefault(); store(); } }, [
        h(
          CoarFormField,
          { id: 'ff-dialog-qty', label: 'Menge', required: true, error: error.value, statusTrigger: settings.trigger },
          { default: () => h(CoarTextInput, { modelValue: qty.value, 'onUpdate:modelValue': (v: string) => (qty.value = v) }) },
        ),
        h(CoarDialogFooter, null, {
          default: () => [
            h(CoarButton, { type: 'button', 'data-dialog-save': '', variant: 'primary', onClick: store }, { default: () => 'Übernehmen' }),
          ],
        }),
      ]);
  },
});

const DialogButton = defineComponent({
  setup() {
    const dialog = useDialog();
    return () =>
      h(
        CoarButton,
        { 'data-open-dialog': '', onClick: () => dialog.open(DialogBody, { title: 'Menge ändern' }) },
        { default: () => 'Im Dialog ändern' },
      );
  },
});

declare global {
  interface Window {
    __ffProbe?: {
      set(next: Partial<typeof settings>): void;
      fill(next: Partial<typeof values>): void;
      validate(): void;
      reset(): void;
      submits(): number;
    };
  }
}

export function mountProbe(target: HTMLElement) {
  window.__ffProbe = {
    set: (next) => Object.assign(settings, next),
    fill: (next) => Object.assign(values, next),
    validate,
    reset,
    submits: () => submits.value,
  };
  const app = createApp({
    render: () =>
      h('section', {
        'data-ff-probe': '',
        style:
          'padding: 16px; background: var(--coar-background-neutral-primary)' +
          (settings.focusRole ? '; --coar-focus-color: var(--coar-text-neutral-primary)' : ''),
      }, [
        h(Form),
        h('p', null, [h(DialogButton)]),
        settings.prefix
          ? h('div', { 'data-prefix-probe': '', style: 'display: grid; gap: 16px; width: 320px' }, [
              ...[
                ['own', 'own-amount'],
                ['field', undefined],
              ].map(([key, id]) =>
                h(
                  CoarFormField,
                  {
                    id: key === 'field' ? 'ff-amount' : undefined,
                    label: key === 'own' ? 'Betrag (eigene ID)' : 'Betrag (Feld-ID)',
                    error: settings.amountError,
                    statusTrigger: 'click',
                    'data-amount': key,
                  },
                  {
                    default: () =>
                      h(
                        CoarTextInput,
                        { id },
                        {
                          prefixAction: () =>
                            h('button', { type: 'button', 'data-prefix-action': key }, 'EUR'),
                        },
                      ),
                  },
                ),
              ),
            ])
          : null,
        h(CoarOverlayHost),
      ]),
  });
  app.use(CoarOverlayPlugin);
  app.mount(target);
  return () => app.unmount();
}
