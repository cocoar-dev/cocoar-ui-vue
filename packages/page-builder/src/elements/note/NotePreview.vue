<script setup lang="ts">
import { useI18n } from '@cocoar/vue-localization';
import { CoarNote } from '@cocoar/vue-ui';
import type { NoteNode } from '../../schema';

const props = defineProps<{
  node: NoteNode;
  resolveAsset?: (id: string) => string;
}>();

const { t } = useI18n();
</script>

<template>
  <CoarNote :variant="props.node.props?.variant">
    {{ props.node.props?.text || t('coar.pageBuilder.default.note', undefined, 'Note text.') }}
  </CoarNote>
</template>
