<script setup lang="ts">
import { CoarFormField, CoarSelect } from '@cocoar/vue-ui';
import { useI18n } from '@cocoar/vue-localization';
import { toSelectOptions } from '../optionUtils';
import type { SelectNode } from '../../schema';

defineProps<{
  node: SelectNode;
  resolveAsset?: (id: string) => string;
}>();

const { t } = useI18n();
</script>

<template>
  <CoarFormField :label="node.props.label" :required="node.validation?.required">
    <CoarSelect
      :model-value="null"
      :options="toSelectOptions(node.props.options)"
      :placeholder="node.props.placeholder ?? t('coar.pageBuilder.placeholder.select', undefined, 'Select an option...')"
      disabled
    />
  </CoarFormField>
</template>
