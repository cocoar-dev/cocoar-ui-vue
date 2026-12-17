<script setup lang="ts">
import { computed } from 'vue';

export type CoarTableVariant = 'default' | 'plain' | 'bordered';

export interface CoarTableProps {
  /** Visual variant: default (zebra), plain (no stripes), bordered (cell borders). */
  variant?: CoarTableVariant;
  /** Whether to use compact padding. */
  compact?: boolean;
  /** Whether rows should highlight on hover. */
  hover?: boolean;
  /**
   * Tinted body rows with a joint between them (Preview). Takes precedence over
   * `variant`; `compact` and `hover` still apply.
   */
  separated?: boolean;
}

const props = withDefaults(defineProps<CoarTableProps>(), {
  variant: 'default',
  compact: false,
  hover: true,
  separated: false,
});

const tableClasses = computed(() => [
  'coar-table',
  {
    'coar-table--plain': !props.separated && props.variant === 'plain',
    'coar-table--bordered': !props.separated && props.variant === 'bordered',
    'coar-table--separated': props.separated,
    'coar-table--compact': props.compact,
    'coar-table--hover': props.hover,
  },
]);
</script>

<template>
  <table :class="tableClasses">
    <slot />
  </table>
</template>

<style scoped>
.coar-table {
  display: table;
  width: 100%;
  border-collapse: collapse;
  font-family: var(--coar-body-base-family);
  font-size: var(--coar-body-small-base-size);
  line-height: var(--coar-line-height-relaxed);
}

/* Header */
.coar-table :deep(thead) {
  background: var(--coar-background-neutral-secondary);
}

.coar-table :deep(th) {
  padding: var(--coar-table-cell-padding, 0.75rem var(--coar-spacing-m));
  text-align: left;
  font-weight: var(--coar-label-font-weight, var(--coar-font-weight-semi-bold));
  font-size: var(--coar-caption-font-size, var(--coar-component-s-font-size));
  color: var(--coar-text-neutral-primary);
  border-bottom: 1px solid var(--coar-border-neutral-tertiary);
  white-space: nowrap;
  text-transform: uppercase;
  letter-spacing: 0.025em;
}

/* Body — zebra stripes (default) */
.coar-table :deep(tbody tr:nth-child(odd)) {
  background: var(--coar-background-neutral-primary);
}

.coar-table :deep(tbody tr:nth-child(even)) {
  background: var(--coar-background-neutral-secondary);
}

.coar-table :deep(td) {
  padding: var(--coar-table-cell-padding, 0.75rem var(--coar-spacing-m));
  text-align: left;
  color: var(--coar-text-neutral-secondary);
  vertical-align: top;
}

/* Code within table */
.coar-table :deep(code) {
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: var(--coar-component-s-font-size);
  color: var(--coar-text-accent-secondary);
  white-space: nowrap;
}

/* Plain variant */
.coar-table--plain :deep(tbody tr:nth-child(odd)),
.coar-table--plain :deep(tbody tr:nth-child(even)) {
  background: var(--coar-background-neutral-primary);
}

.coar-table--plain :deep(td) {
  border-bottom: 1px solid var(--coar-border-neutral-tertiary);
}

.coar-table--plain :deep(tbody tr:last-child td) {
  border-bottom: none;
}

/* Bordered variant */
.coar-table--bordered :deep(th),
.coar-table--bordered :deep(td) {
  border: 1px solid var(--coar-border-neutral-tertiary);
}

.coar-table--bordered :deep(tbody tr:nth-child(odd)),
.coar-table--bordered :deep(tbody tr:nth-child(even)) {
  background: var(--coar-background-neutral-primary);
}

/* Compact */
.coar-table--compact :deep(th),
.coar-table--compact :deep(td) {
  padding: var(--coar-spacing-s) 0.75rem;
  font-size: var(--coar-component-s-font-size);
}

/* Hover */
.coar-table--hover :deep(tbody tr:hover) {
  background: var(--coar-background-neutral-secondary);
}

/*
 * Separated rows (`separated`): every body row is a tinted band, the joint between
 * rows is border spacing. The cells carry the tint, so the rows stay transparent;
 * only the outer cells of a row are rounded (logical corners, right-to-left too).
 * No stripes and no rule lines, header and footer stay untinted. The row tint can
 * be set per table (`--coar-table-row-surface`). Selection is the app's: it marks
 * the row with `data-selected`, which wins over hover. Every rule reaches only the
 * table's own rows (`> thead > tr`, `> tbody > tr`), never a table nested in a cell.
 */
.coar-table--separated {
  border-collapse: separate;
  border-spacing: 0 var(--coar-table-row-gap, var(--coar-spacing-xs));
}

.coar-table.coar-table--separated > :deep(thead) {
  background: transparent;
}

.coar-table.coar-table--separated > :deep(thead > tr > th) {
  border: 0;
}

.coar-table--separated > :deep(tbody > tr:nth-child(n)) {
  background: transparent;
}

.coar-table--separated > :deep(tbody > tr > td),
.coar-table--separated > :deep(tbody > tr > th) {
  border: 0;
  padding-block: var(--coar-table-row-pad-y, 10px);
  vertical-align: middle;
  /* Set on the table where the surface below already has this tint, e.g. a neutral card. */
  background: var(--coar-table-row-surface, var(--coar-background-neutral-secondary));
}

/* A row header (`th scope="row"`) reads as the row's first cell, not as a column header. */
.coar-table--separated > :deep(tbody > tr > th) {
  font-size: inherit;
  color: var(--coar-text-neutral-primary);
  text-transform: none;
  letter-spacing: normal;
  white-space: normal;
}

.coar-table--separated.coar-table--compact > :deep(tbody > tr > td),
.coar-table--separated.coar-table--compact > :deep(tbody > tr > th) {
  padding-block: var(--coar-table-row-pad-y, 6px);
  font-size: var(--coar-component-s-font-size);
}

.coar-table--separated > :deep(tbody > tr > :first-child) {
  border-start-start-radius: var(--coar-table-row-radius, var(--coar-radius-xl));
  border-end-start-radius: var(--coar-table-row-radius, var(--coar-radius-xl));
}

.coar-table--separated > :deep(tbody > tr > :last-child) {
  border-start-end-radius: var(--coar-table-row-radius, var(--coar-radius-xl));
  border-end-end-radius: var(--coar-table-row-radius, var(--coar-radius-xl));
}

@media (hover: hover) {
  .coar-table--separated.coar-table--hover > :deep(tbody > tr:hover > td),
  .coar-table--separated.coar-table--hover > :deep(tbody > tr:hover > th) {
    background: var(--coar-background-neutral-tertiary);
  }
}

.coar-table--separated > :deep(tbody > tr[data-selected]:not([data-selected='false']) > td),
.coar-table--separated > :deep(tbody > tr[data-selected]:not([data-selected='false']) > th) {
  background: var(--coar-background-accent-tertiary);
  color: var(--coar-text-accent-primary);
}

/* Utility classes */
.coar-table :deep(.text-right) { text-align: right; }
.coar-table :deep(.text-center) { text-align: center; }
.coar-table :deep(.nowrap) { white-space: nowrap; }

.coar-table :deep(.prop-name code) {
  color: var(--coar-text-accent-primary);
  font-weight: var(--coar-font-weight-medium);
}

.coar-table :deep(.type) { color: var(--coar-text-neutral-tertiary); }
.coar-table :deep(.default) { color: var(--coar-text-neutral-tertiary); }

.coar-table :deep(.required-badge) {
  display: inline-block;
  margin-left: 0.5rem;
  padding: 0.125rem 0.375rem;
  font-size: var(--coar-body-footnote-size);
  font-weight: var(--coar-font-weight-semi-bold);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--coar-text-semantic-warning-bold);
  background: var(--coar-background-semantic-warning-subtle);
  border-radius: var(--coar-radius-xxs);
  vertical-align: middle;
}
</style>
