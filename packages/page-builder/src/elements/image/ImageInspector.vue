<script setup lang="ts">
import { inject } from 'vue';
import { useI18n } from '@cocoar/vue-localization';
import {
  CoarFormField,
  CoarTextInput,
} from '@cocoar/vue-ui';
import type { ImageNode } from '../../schema';
import { BUILDER_CONFIG } from '../../builder/builderContext';
import AssetField from '../../builder/props/AssetField.vue';

const props = defineProps<{
  node: ImageNode;
  patch: (update: Partial<Omit<ImageNode, 'props'>> & { props?: Partial<ImageNode['props']> }) => void;
}>();

const { t } = useI18n();

const config = inject(BUILDER_CONFIG);

</script>

<template>
  <CoarFormField
    :label="config?.pickAsset
      ? t('coar.pageBuilder.props.asset', undefined, 'Asset')
      : t('coar.pageBuilder.props.assetId', undefined, 'Asset ID')"
    :hint="config?.pickAsset
      ? undefined
      : t('coar.pageBuilder.props.assetIdHint', undefined, 'Resolved via assetResolver at render time')"
  >
    <AssetField
      :asset-id="props.node.props.assetId"
      :alt="props.node.props.alt"
      @update:asset-id="(assetId) => props.patch({ props: { assetId } })"
    />
  </CoarFormField>

  <CoarFormField :label="t('coar.pageBuilder.props.altText', undefined, 'Alt text')">
    <CoarTextInput
size="s"
      :model-value="props.node.props.alt ?? ''"
      @update:model-value="(v) => props.patch({ props: { alt: v } })"
    />
  </CoarFormField>
</template>
