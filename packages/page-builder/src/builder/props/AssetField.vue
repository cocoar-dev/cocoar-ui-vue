<script setup lang="ts">
/** Chooses an asset with the host's picker; without one, the asset id is typed. */
import { computed, inject } from 'vue';
import { useI18n } from '@cocoar/vue-localization';
import { CoarButton, CoarIcon, CoarTextInput } from '@cocoar/vue-ui';
import { BUILDER_CONFIG } from '../builderContext';

const props = withDefaults(defineProps<{
  assetId?: string;
  alt?: string;
  size?: 'xs' | 's';
}>(), { assetId: undefined, alt: undefined, size: 's' });
const emit = defineEmits<{ 'update:assetId': [id: string] }>();

const { t } = useI18n();
const config = inject(BUILDER_CONFIG);
const thumbUrl = computed(() => props.assetId ? config?.value?.assetResolver?.(props.assetId) ?? '' : '');

async function openPicker() {
  const picked = await config?.value?.pickAsset?.(props.assetId || undefined);
  if (picked === null || picked === undefined) return; // cancelled
  emit('update:assetId', picked);
}
</script>

<template>
  <div v-if="config?.pickAsset" class="pb-image-asset">
    <div class="pb-image-asset__thumb">
      <img v-if="thumbUrl" :src="thumbUrl" :alt="props.alt ?? ''" />
      <span v-else class="pb-image-asset__empty">
        <CoarIcon name="image" size="m" />
        <span class="pb-image-asset__empty-label">
          {{ props.assetId ? t('coar.pageBuilder.props.noPreview', undefined, 'No preview') : t('coar.pageBuilder.props.noImage', undefined, 'No image') }}
        </span>
      </span>
    </div>
    <div class="pb-image-asset__controls">
      <CoarButton :size="size" variant="secondary" @click="openPicker">
        {{ props.assetId ? t('coar.pageBuilder.props.change', undefined, 'Change…') : t('coar.pageBuilder.props.choose', undefined, 'Choose…') }}
      </CoarButton>
      <CoarButton
        v-if="props.assetId"
        :size="size"
        variant="ghost"
        @click="emit('update:assetId', '')"
      >
        {{ t('coar.pageBuilder.props.clear', undefined, 'Clear') }}
      </CoarButton>
    </div>
  </div>
  <CoarTextInput
    v-else
    :size="size"
    :model-value="assetId ?? ''"
    @update:model-value="(v) => emit('update:assetId', v)"
  />
</template>

<style scoped>
.pb-image-asset {
  display: flex;
  gap: 10px;
  align-items: stretch;
}

.pb-image-asset__thumb {
  width: 80px;
  height: 80px;
  border-radius: var(--coar-page-builder-control-radius, 6px);
  background: var(--coar-background-neutral-secondary, #f0f0f2);
  border: 1px solid var(--coar-border-neutral, #e0e0e0);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.pb-image-asset__thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pb-image-asset__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  color: var(--coar-icon-neutral-disabled, #b0b0b6);
  font-size: var(--coar-page-builder-badge-font-size, 10px);
}

.pb-image-asset__empty-label {
  font-size: var(--coar-page-builder-badge-font-size, 10px);
}

.pb-image-asset__controls {
  display: flex;
  flex-direction: column;
  gap: 6px;
  justify-content: center;
}
</style>
