import type { useI18n } from '@cocoar/vue-localization'
import type { PageBreakpoint } from '../schema'

const LABELS: Readonly<Record<PageBreakpoint, string>> = {
  compact: 'Compact',
  phone: 'Phone',
  tablet: 'Tablet',
  desktop: 'Desktop',
}

export function breakpointLabel(t: ReturnType<typeof useI18n>['t'], breakpoint: PageBreakpoint): string {
  return t(`coar.pageBuilder.breakpoint.${breakpoint}`, undefined, LABELS[breakpoint])
}
