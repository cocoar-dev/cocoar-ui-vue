<script setup lang="ts">
import { useI18n } from '@cocoar/vue-localization';
import { computed } from 'vue';
import type { LinkNode } from '../../schema';
import { leafSizeStyle } from '../previewUtils';

const props = defineProps<{
  node: LinkNode;
  resolveAsset?: (id: string) => string;
}>();

const sizeStyle = computed(() => leafSizeStyle(props.node.style));

const { t } = useI18n();
</script>

<template>
  <button class="canvas-node__link" type="button" :style="sizeStyle">
    {{ props.node.props?.label || t('coar.pageBuilder.default.link', undefined, 'Link') }}
  </button>
</template>

<style scoped>
.canvas-node__link {
  background: none;
  border: none;
  padding: 0;
  cursor: default;
  color: var(--coar-text-accent-primary, #1666cc);
  font-size: 14px;
  text-decoration: underline;
}
</style>
