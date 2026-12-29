import type { MultiSelectNode } from '../../schema';
import { definePageElement, QUICK_PROPERTY_PRESETS as quick } from '../registry';
import MultiSelectRenderer from './MultiSelectRenderer.vue';
import MultiSelectPreview from './MultiSelectPreview.vue';

export const multiSelectElement = definePageElement<MultiSelectNode['props']>({
  renderer: MultiSelectRenderer,
  // Default emptiness fits: `[]` counts as empty, so `required` means at
  // least one option must be selected.
  value: { types: ['string[]'], defaultValue: () => [] },
  builder: {
    label: { key: 'coar.pageBuilder.type.multiSelect', fallback: 'Multi Select' },
    icon: 'list-ordered',
    group: 'element',
    defaults: (t) => ({
      label: t('coar.pageBuilder.default.multiSelect', undefined, 'Multi select'),
      options: [
        { value: 'a', label: t('coar.pageBuilder.default.optionA', undefined, 'Option A') },
        { value: 'b', label: t('coar.pageBuilder.default.optionB', undefined, 'Option B') },
      ],
    }),
    quickProperties: [quick.label, quick.placeholder, quick.options, quick.disabled, quick.required, quick.width],
    preview: MultiSelectPreview,
  },
});
