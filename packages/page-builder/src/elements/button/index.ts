import type { ButtonNode } from '../../schema';
import { definePageElement, QUICK_PROPERTY_PRESETS as quick } from '../registry';
import ButtonRenderer from './ButtonRenderer.vue';
import ButtonPreview from './ButtonPreview.vue';

export const buttonElement = definePageElement<ButtonNode['props']>({
  renderer: ButtonRenderer,
  action: true,
  builder: {
    label: { key: 'coar.pageBuilder.type.button', fallback: 'Button' },
    icon: 'zap',
    defaults: () => ({ label: 'Button' }),
    quickProperties: [quick.label, quick.action, quick.variant, quick.disabled, quick.width],
    preview: ButtonPreview,
  },
});
