import type { RadioGroupNode } from '../../schema';
import { definePageElement, QUICK_PROPERTY_PRESETS as quick } from '../registry';
import RadioGroupRenderer from './RadioGroupRenderer.vue';
import RadioGroupPreview from './RadioGroupPreview.vue';

export const radioGroupElement = definePageElement<RadioGroupNode['props']>({
  renderer: RadioGroupRenderer,
  // Default emptiness (undefined | null | '' | false | []) fits.
  value: { types: ['string'], defaultValue: () => null },
  builder: {
    label: { key: 'coar.pageBuilder.type.radioGroup', fallback: 'Radio Group' },
    icon: 'rows',
    group: 'element',
    defaults: (t) => ({
      label: t('coar.pageBuilder.default.radioGroup', undefined, 'Choose one'),
      options: [
        { value: 'a', label: t('coar.pageBuilder.default.optionA', undefined, 'Option A') },
        { value: 'b', label: t('coar.pageBuilder.default.optionB', undefined, 'Option B') },
      ],
    }),
    quickProperties: [quick.label, quick.options, quick.disabled, quick.required, quick.width],
    preview: RadioGroupPreview,
  },
});
