<script setup lang="ts">
/** The screen sizes an element shows on, one checkbox per size. */
import { useI18n } from '@cocoar/vue-localization';
import { CoarCheckbox } from '@cocoar/vue-ui';
import type { PageBreakpoint } from '../../schema';
import { PAGE_BREAKPOINT_WIDTHS } from '../../responsive';
import { breakpointLabel } from '../breakpointLabel';

defineProps<{
  label: string;
  visible: Readonly<Record<PageBreakpoint, boolean>>;
}>();
const emit = defineEmits<{ change: [breakpoint: PageBreakpoint, visible: boolean] }>();

const { t } = useI18n();
const sizes = Object.keys(PAGE_BREAKPOINT_WIDTHS) as PageBreakpoint[];
</script>

<template>
  <div class="pb-visibility" role="group" :aria-label="label">
    <span class="pb-visibility__label" aria-hidden="true">{{ label }}</span>
    <div class="pb-visibility__sizes">
      <CoarCheckbox
        v-for="size in sizes"
        :key="size"
        size="xs"
        :label="breakpointLabel(t, size)"
        :model-value="visible[size]"
        @update:model-value="(value) => emit('change', size, value)"
      />
    </div>
  </div>
</template>

<style scoped>
.pb-visibility {
  display: grid;
  grid-template-columns: minmax(84px, min-content) minmax(0, 1fr);
  gap: 8px;
}

.pb-visibility__label {
  font-size: var(--coar-page-builder-label-font-size, 12px);
  line-height: 1.3;
  color: var(--coar-text-neutral-secondary, #5a5a60);
}

.pb-visibility__sizes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 8px;
}
</style>
