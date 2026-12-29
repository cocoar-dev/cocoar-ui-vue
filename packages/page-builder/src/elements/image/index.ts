import type { ImageNode } from '../../schema';
import { definePageElement, QUICK_PROPERTY_PRESETS as quick, QUICK_COMPOUND_PRESETS as box } from '../registry';
import ImageRenderer from './ImageRenderer.vue';
import ImagePreview from './ImagePreview.vue';

export const imageElement = definePageElement<ImageNode['props']>({
  renderer: ImageRenderer,
  builder: {
    label: { key: 'coar.pageBuilder.type.image', fallback: 'Image' },
    icon: 'image',
    defaults: () => ({ assetId: '' }),
    preview: ImagePreview,
    quickProperties: [
      quick.asset, quick.alt, quick.size, box.widthBox, box.heightBox, quick.overflow, quick.hidden,
    ],
  },
});
