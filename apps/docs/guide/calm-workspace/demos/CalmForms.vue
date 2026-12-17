<template>
  <div class="forms">
    <!-- A short task of its own: a dialog. -->
    <div class="short">
      <CoarButton variant="secondary" @click="holdOrder">Put A-2403 on hold…</CoarButton>
      <span role="status">{{ hold }}</span>
    </div>

    <!-- A longer edit that needs its source: a page (or detail area) with the source beside it. -->
    <section class="entry" :aria-labelledby="`${uid}-title`">
      <h3 :id="`${uid}-title`" class="title">Book supplier invoice</h3>
      <div class="entry__body">
        <CoarCard>
          <div class="source" role="group" aria-label="Supplier invoice">
            <strong>Papierwerk Auental</strong>
            <span class="muted">Invoice PA-58114 · 28 Nov 2026</span>
            <table class="lines">
              <tbody>
                <tr>
                  <td>Offset paper 90 g, 40 reams</td>
                  <td class="num">{{ euro.format(1460) }}</td>
                </tr>
                <tr>
                  <td>Cover board 300 g, 8 reams</td>
                  <td class="num">{{ euro.format(400) }}</td>
                </tr>
                <tr>
                  <td>Net</td>
                  <td class="num">{{ euro.format(source.net) }}</td>
                </tr>
                <tr>
                  <td>VAT 20 %</td>
                  <td class="num">{{ euro.format(source.net * 0.2) }}</td>
                </tr>
                <tr class="total">
                  <td>Total</td>
                  <td class="num">{{ euro.format(source.total) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CoarCard>

        <form class="fields" novalidate @submit.prevent="book">
          <CoarFormField label="Supplier">
            <CoarTextInput v-model="entry.supplier" />
          </CoarFormField>
          <CoarFormField
            :id="`${uid}-number`"
            label="Invoice number"
            :error="errors.number"
            required
            status-trigger="click"
          >
            <CoarTextInput v-model="entry.number" placeholder="As printed on the invoice" />
          </CoarFormField>
          <CoarFormField
            :id="`${uid}-net`"
            label="Net amount"
            :error="errors.net"
            required
            status-trigger="click"
          >
            <CoarNumberInput v-model="entry.net" :decimals="2" suffix="EUR" />
          </CoarFormField>
          <CoarFormField label="VAT rate">
            <CoarSelect v-model="entry.vat" :options="vatRates" />
          </CoarFormField>
          <CoarFormField
            label="Total"
            :warning="
              differs ? `Differs from the invoice total of ${euro.format(source.total)}.` : ''
            "
            status-trigger="click"
          >
            <CoarTextInput :model-value="euro.format(total)" readonly />
          </CoarFormField>
          <CoarFormField label="Cost account">
            <CoarSelect v-model="entry.account" :options="accounts" />
          </CoarFormField>
          <div class="actions">
            <span class="muted" role="status">{{ booked }}</span>
            <CoarButton variant="secondary" @click="discard">Discard</CoarButton>
            <CoarButton type="submit">Book invoice</CoarButton>
          </div>
        </form>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, nextTick, reactive, ref, useId } from 'vue';
import {
  CoarButton,
  CoarCard,
  CoarDialogFooter,
  CoarFormField,
  CoarNumberInput,
  CoarSelect,
  CoarTextInput,
  useDialog,
  type CoarSelectOption,
} from '@cocoar/vue-ui';

const uid = useId();
const euro = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' });

// --- The dialog: one decision, a short form, the actions together at the bottom right ---

const reasons: CoarSelectOption<string>[] = [
  { value: 'proof', label: 'Waiting for the customer’s proof approval' },
  { value: 'paper', label: 'Paper not in stock' },
  { value: 'payment', label: 'Payment outstanding' },
];

// In an app the body is usually an SFC of its own; here it is written with h() to keep one file.
const HoldForm = defineComponent({
  props: { close: { type: Function, required: true } },
  setup(props) {
    const reasonId = useId();
    const reason = ref<string | null>(null);
    const note = ref('');
    const attempted = ref(false);
    const error = computed(() => (attempted.value && !reason.value ? 'Choose a reason.' : ''));
    const submit = () => {
      attempted.value = true;
      if (error.value) return void document.getElementById(reasonId)?.focus();
      props.close(reasons.find((r) => r.value === reason.value)!.label);
    };
    return () =>
      h('div', { style: 'display: grid; gap: 16px;' }, [
        h(
          CoarFormField,
          {
            id: reasonId,
            label: 'Reason',
            required: true,
            error: error.value,
            statusTrigger: 'click',
          },
          () =>
            h(CoarSelect, {
              options: reasons,
              modelValue: reason.value,
              'onUpdate:modelValue': (v: unknown) => (reason.value = v as string | null),
            }),
        ),
        h(CoarFormField, { label: 'Note for the print floor' }, () =>
          h(CoarTextInput, {
            rows: 3,
            modelValue: note.value,
            'onUpdate:modelValue': (v: string) => (note.value = v),
          }),
        ),
        h(CoarDialogFooter, null, () => [
          h(CoarButton, { variant: 'secondary', onClick: () => props.close() }, () => 'Cancel'),
          h(CoarButton, { onClick: submit }, () => 'Put on hold'),
        ]),
      ]);
  },
});

const dialog = useDialog();
const hold = ref('');
function holdOrder() {
  dialog
    .open<string>(HoldForm, { title: 'Put A-2403 on hold', size: 's' })
    .result.then((reason) => (hold.value = reason ? `A-2403 is on hold: ${reason}.` : ''))
    .catch(() => {});
}

// --- The longer form: its source stays visible beside it ---

const source = { net: 1860, total: 2232 };
const vatRates: CoarSelectOption<number>[] = [
  { value: 0.1, label: '10 %' },
  { value: 0.2, label: '20 %' },
];
const accounts: CoarSelectOption<string>[] = [
  { value: '5010', label: '5010 · Paper and board' },
  { value: '5020', label: '5020 · Inks and plates' },
];
const empty = () => ({
  supplier: 'Papierwerk Auental',
  number: '',
  net: null as number | null,
  vat: 0.2 as number | null,
  account: '5010' as string | null,
});
const entry = reactive(empty());
const attempted = ref(false);
const booked = ref('');

const total = computed(() => Math.round((entry.net ?? 0) * (1 + (entry.vat ?? 0)) * 100) / 100);
const differs = computed(() => entry.net !== null && total.value !== source.total);
const errors = computed(() => ({
  number: attempted.value && !entry.number.trim() ? 'Enter the invoice number.' : '',
  net: attempted.value && !(entry.net !== null && entry.net > 0) ? 'Enter the net amount.' : '',
}));

async function book() {
  attempted.value = true;
  booked.value = '';
  await nextTick();
  const first = (['number', 'net'] as const).find((key) => errors.value[key]);
  if (first) return void document.getElementById(`${uid}-${first}`)?.focus();
  booked.value = `Invoice ${entry.number} booked.`;
}

function discard() {
  Object.assign(entry, empty());
  attempted.value = false;
  booked.value = '';
}
</script>

<style scoped>
.forms {
  display: grid;
  gap: var(--coar-spacing-xl);
  /* The focus ring of a field in error lies outside its red border, in the focus colour. */
  --coar-focus-color: var(--coar-text-neutral-primary);
}

.short {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--coar-spacing-s);
}

.title {
  margin: 0 0 var(--coar-spacing-s);
  font-size: inherit;
  font-weight: 600;
}

/* Beside each other where there is room, the source above the form where there is not. */
.entry {
  container-type: inline-size;
}

.entry__body {
  display: grid;
  gap: var(--coar-spacing-l);
}

@container (min-width: 44rem) {
  .entry__body {
    grid-template-columns: minmax(16rem, 2fr) 3fr;
    align-items: start;
  }
}

.source {
  display: grid;
  gap: var(--coar-spacing-xs);
}

.lines {
  border-collapse: collapse;
  margin-top: var(--coar-spacing-s);
}

.lines td {
  padding-block: 2px;
}

.total td {
  font-weight: 600;
}

.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: var(--coar-spacing-m);
}

.actions {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--coar-spacing-s);
}

.actions .muted {
  margin-inline-end: auto;
}

.muted {
  color: var(--coar-text-neutral-secondary);
}

.num {
  text-align: end;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  padding-inline-start: var(--coar-spacing-m);
}
</style>
