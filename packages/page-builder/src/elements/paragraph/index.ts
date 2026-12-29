import type { ParagraphNode } from '../../schema';
import { definePageElement, QUICK_PROPERTY_PRESETS as quick } from '../registry';
import ParagraphRenderer from './ParagraphRenderer.vue';
import ParagraphPreview from './ParagraphPreview.vue';

export const paragraphElement = definePageElement<ParagraphNode['props']>({
  renderer: ParagraphRenderer,
  builder: {
    label: { key: 'coar.pageBuilder.type.paragraph', fallback: 'Paragraph' },
    icon: 'pilcrow',
    defaults: (t) => ({ text: t('coar.pageBuilder.default.paragraph', undefined, 'Paragraph text.') }),
    quickProperties: [quick.text, quick.width, quick.hidden],
    preview: ParagraphPreview,
  },
});
