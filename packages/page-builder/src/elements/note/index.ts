import type { NoteNode } from '../../schema';
import { definePageElement } from '../registry';
import NoteRenderer from './NoteRenderer.vue';
import NotePreview from './NotePreview.vue';

export const noteElement = definePageElement<NoteNode['props']>({
  renderer: NoteRenderer,
  builder: {
    label: { key: 'coar.pageBuilder.type.note', fallback: 'Note' },
    icon: 'info',
    defaults: (t) => ({ text: t('coar.pageBuilder.default.note', undefined, 'Note text.'), variant: 'info' }),
    preview: NotePreview,
  },
});
