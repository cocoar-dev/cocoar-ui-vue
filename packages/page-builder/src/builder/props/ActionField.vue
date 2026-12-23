<script setup lang="ts">
/** Picks one of the host's actions; without a list, the action id is typed. */
import { computed, inject } from 'vue';
import { useI18n } from '@cocoar/vue-localization';
import { CoarSelect, CoarTextInput, type CoarSelectOption } from '@cocoar/vue-ui';
import { BUILDER_CONFIG } from '../builderContext';

const props = withDefaults(defineProps<{
  action?: string;
  size?: 'xs' | 's';
}>(), { action: undefined, size: 's' });
const emit = defineEmits<{ 'update:action': [id: string | undefined] }>();

const { t } = useI18n();
const config = inject(BUILDER_CONFIG);

const actionOptions = computed<CoarSelectOption<string>[] | null>(() => {
  const list = config?.value?.availableActions;
  if (!list?.length) return null;
  const seen = new Set<string>();
  const options: CoarSelectOption<string>[] = [
    { value: '', label: t('coar.pageBuilder.props.none', undefined, '— none') },
  ];
  for (const action of list) {
    if (seen.has(action.id)) continue;
    seen.add(action.id);
    options.push({ value: action.id, label: action.label });
  }
  const current = props.action;
  if (current && !seen.has(current)) {
    options.push({
      value: current,
      label: t('coar.pageBuilder.props.notConfigured', { id: current }, '{id} (not configured)'),
    });
  }
  return options;
});
</script>

<template>
  <CoarSelect
    v-if="actionOptions"
    :size="size"
    :model-value="action ?? ''"
    :options="actionOptions"
    @update:model-value="(value) => emit('update:action', (value as string) || undefined)"
  />
  <CoarTextInput
    v-else
    data-testid="action-id"
    :size="size"
    :model-value="action ?? ''"
    placeholder="e.g. auth:set-language"
    @update:model-value="(value) => emit('update:action', value || undefined)"
  />
</template>
