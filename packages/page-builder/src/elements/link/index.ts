import type { LinkNode } from '../../schema';
import { definePageElement, QUICK_PROPERTY_PRESETS as quick } from '../registry';
import LinkRenderer from './LinkRenderer.vue';
import LinkPreview from './LinkPreview.vue';
import LinkInspector from './LinkInspector.vue';

export const linkElement = definePageElement<LinkNode['props']>({
  renderer: LinkRenderer,
  action: true,
  builder: {
    label: { key: 'coar.pageBuilder.type.link', fallback: 'Link' },
    icon: 'link',
    defaults: () => ({ label: 'Link' }),
    quickProperties: [quick.label, quick.action, quick.width, quick.hidden],
    preview: LinkPreview,
    inspector: LinkInspector,
    inspectorTitle: { key: 'coar.pageBuilder.props.section.link', fallback: 'Link' },
  },
});
