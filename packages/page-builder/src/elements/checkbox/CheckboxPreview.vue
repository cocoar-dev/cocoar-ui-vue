<script setup lang="ts">
import { useI18n } from '@cocoar/vue-localization';
import { CoarCheckbox } from '@cocoar/vue-ui';
import type { CheckboxNode } from '../../schema';

defineProps<{
  node: CheckboxNode;
  resolveAsset?: (id: string) => string;
}>();

const { t } = useI18n();
</script>

<template>
  <CoarCheckbox
    :model-value="!!node.defaultValue"
    :label="node.props.label || t('coar.pageBuilder.default.checkbox', undefined, 'Checkbox')"
    :required="node.validation?.required"
    disabled
  />
</template>
