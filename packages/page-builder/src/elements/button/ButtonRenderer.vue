<script setup lang="ts">
import { computed, inject, onBeforeUnmount, watch } from 'vue';
import { CoarButton } from '@cocoar/vue-ui';
import type { ButtonNode } from '../../schema';
import { PAGE_RENDERER_KEY } from '../../context';
import { usePageElement } from '../usePageElement';

const props = defineProps<{ node: ButtonNode }>();

const ctx = usePageElement();

/** This button's trigger is in flight (onValidate or the action itself). */
const isPending = computed(
  () => !!props.node.props.action && ctx.pendingAction.value === props.node.props.action,
);
/** Another trigger is in flight — every action button disables while it runs. */
const busy = computed(() => ctx.isValidating.value || ctx.isSubmitting.value);
const isLocked = computed(() => !!props.node.props.disabled);
const renderer = inject(PAGE_RENDERER_KEY)!;
const disabled = computed(() =>
  (isLocked.value && !renderer.isDisabledTooEarly(props.node)) || (busy.value && !isPending.value));

function callAction() {
  if (!props.node.props.action) return;
  if (isLocked.value) holdClick();
  else ctx.triggerElementAction(props.node.props, props.node.props.validates);
}

// ─── A click with filled-in fields ───────────────────────────────────────────

/** How long a click waits for the page code to answer with the fresh values. */
const HOLD_MS = 2000;
let dropClick: (() => void) | undefined;

/**
 * The click that made the browser hand over the values: the page still disables
 * this button because it saw empty fields. The click counts if the page enables
 * the button now. It is dropped if the page does not, or if somebody edits a
 * field first, which would make it a click on other values.
 */
function holdClick() {
  if (dropClick) return;
  const stopWatching = watch(isLocked, () => {
    dropClick?.();
    callAction();
  }, { flush: 'post' });
  const drop = () => {
    dropClick = undefined;
    stopWatching();
    clearTimeout(timer);
    document.removeEventListener('input', drop, true);
  };
  const timer = setTimeout(drop, HOLD_MS);
  document.addEventListener('input', drop, true);
  dropClick = drop;
}
onBeforeUnmount(() => dropClick?.());
</script>

<template>
  <!-- Validating buttons stay clickable merely because the form is invalid —
       the click reveals its errors. An explicit (including runtime-resolved)
       disabled prop still wins. Busy state blocks duplicate submits. -->
  <CoarButton
    class="pb-button"
    :variant="node.props.variant ?? 'primary'"
    :size="node.props.size"
    :icon-left="node.props.icon"
    :loading="isPending && busy"
    :disabled="disabled"
    @click="callAction"
  >
    {{ node.props.label }}
  </CoarButton>
</template>

<style scoped>
/*
 * Inline-natured leaf — would otherwise be stretched to the full cross-axis by
 * `align-items: stretch` (the flexbox default) on the parent stack — matching
 * the editor canvas where these elements sit content-sized inside a wrapper.
 * Explicit `style.width` on the schema still wins because it's applied as an
 * inline style.
 */
.pb-button {
  width: fit-content;
  max-width: 100%;
}
</style>
