import type { SwitchNode } from '../../schema';
import { definePageElement, QUICK_PROPERTY_PRESETS as quick } from '../registry';
import SwitchRenderer from './SwitchRenderer.vue';
import SwitchPreview from './SwitchPreview.vue';

export const switchElement = definePageElement<SwitchNode['props']>({
  renderer: SwitchRenderer,
  // Default emptiness fits: `false` counts as empty, so `required` means
  // the switch must be ON (consent-style, like checkbox).
  value: { types: ['boolean'], defaultValue: () => false },
  builder: {
    label: { key: 'coar.pageBuilder.type.switch', fallback: 'Switch' },
    icon: 'check',
    group: 'element',
    defaults: (t) => ({ label: t('coar.pageBuilder.default.switch', undefined, 'Switch') }),
    quickProperties: [quick.label, quick.disabled, quick.required, quick.width],
    preview: SwitchPreview,
  },
});
