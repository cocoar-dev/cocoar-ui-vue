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
    defaults: (t) => ({ label: t('coar.pageBuilder.default.button', undefined, 'Button') }),
    quickProperties: [quick.label, quick.action, quick.enter, quick.validates, quick.variant, quick.disabled, quick.width],
    preview: ButtonPreview,
  },
});
