import type { FeedbackNode } from '../../schema'
import { definePageElement } from '../registry'
import FeedbackRenderer from './FeedbackRenderer.vue'
import FeedbackPreview from './FeedbackPreview.vue'

export const feedbackElement = definePageElement<FeedbackNode['props']>({
  renderer: FeedbackRenderer,
  builder: {
    label: { key: 'coar.pageBuilder.type.feedback', fallback: 'Feedback zone' },
    icon: 'message-square-warning',
    defaults: () => ({ kind: 'form-error', text: '' }),
    preview: FeedbackPreview,
  },
})
