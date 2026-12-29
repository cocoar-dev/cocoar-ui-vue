<script setup lang="ts">
import { useI18n } from '@cocoar/vue-localization';
import { CoarSwitch } from '@cocoar/vue-ui';
import type { SwitchNode } from '../../schema';

defineProps<{
  node: SwitchNode;
  resolveAsset?: (id: string) => string;
}>();

const { t } = useI18n();
</script>

<template>
  <CoarSwitch :model-value="!!node.defaultValue" :label="node.props.label || t('coar.pageBuilder.default.switch', undefined, 'Switch')" disabled />
</template>
