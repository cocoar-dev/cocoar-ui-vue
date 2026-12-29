import type { SelectNode } from '../../schema';
import { definePageElement, QUICK_PROPERTY_PRESETS as quick } from '../registry';
import SelectRenderer from './SelectRenderer.vue';
import SelectPreview from './SelectPreview.vue';

export const selectElement = definePageElement<SelectNode['props']>({
  renderer: SelectRenderer,
  // Default emptiness (undefined | null | '' | false | []) fits.
  // null = "nothing picked" — present in the payload, still empty for `required`.
  value: { types: ['string'], defaultValue: () => null },
  builder: {
    label: { key: 'coar.pageBuilder.type.select', fallback: 'Select' },
    icon: 'list',
    group: 'element',
    defaults: (t) => ({
      label: t('coar.pageBuilder.default.select', undefined, 'Select'),
      options: [
        { value: 'a', label: t('coar.pageBuilder.default.optionA', undefined, 'Option A') },
        { value: 'b', label: t('coar.pageBuilder.default.optionB', undefined, 'Option B') },
      ],
    }),
    quickProperties: [quick.label, quick.placeholder, quick.options, quick.disabled, quick.required, quick.width],
    preview: SelectPreview,
  },
});
