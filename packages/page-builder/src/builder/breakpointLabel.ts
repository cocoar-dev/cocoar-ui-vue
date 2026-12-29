import type { Translate } from '../elements/registry'
import type { PageBreakpoint } from '../schema'

const LABELS: Readonly<Record<PageBreakpoint, string>> = {
  compact: 'Compact',
  phone: 'Phone',
  tablet: 'Tablet',
  desktop: 'Desktop',
}

export function breakpointLabel(t: Translate, breakpoint: PageBreakpoint): string {
  return t(`coar.pageBuilder.breakpoint.${breakpoint}`, undefined, LABELS[breakpoint])
}
