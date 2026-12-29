<script setup lang="ts">
import { CoarNote } from '@cocoar/vue-ui'
import { useI18n } from '@cocoar/vue-localization'
import type { FeedbackNode } from '../../schema'
defineProps<{ node: FeedbackNode }>()
const { t } = useI18n()
</script>
<template>
  <CoarNote :variant="node.props.kind === 'success' ? 'success' : node.props.kind === 'info' || node.props.kind === 'loading' ? 'info' : 'error'">
    {{ node.props.text || (node.props.kind === 'form-error' ? t('coar.pageBuilder.canvas.formErrorHere', undefined, 'Action errors appear here') : t('coar.pageBuilder.canvas.feedbackMessage', undefined, 'Feedback message')) }}
  </CoarNote>
</template>
