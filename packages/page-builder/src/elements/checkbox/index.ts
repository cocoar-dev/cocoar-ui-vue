import type { CheckboxNode } from '../../schema';
import { definePageElement, QUICK_PROPERTY_PRESETS as quick } from '../registry';
import CheckboxRenderer from './CheckboxRenderer.vue';
import CheckboxPreview from './CheckboxPreview.vue';

export const checkboxElement = definePageElement<CheckboxNode['props']>({
  renderer: CheckboxRenderer,
  // Default emptiness fits: `false` counts as empty, so `required` means
  // the box must be checked (consent-style).
  value: { types: ['boolean'], defaultValue: () => false },
  builder: {
    label: { key: 'coar.pageBuilder.type.checkbox', fallback: 'Checkbox' },
    icon: 'check-circle-2',
    group: 'element',
    defaults: (t) => ({ label: t('coar.pageBuilder.default.checkbox', undefined, 'Checkbox') }),
    quickProperties: [quick.label, quick.disabled, quick.required, quick.width],
    preview: CheckboxPreview,
  },
});
