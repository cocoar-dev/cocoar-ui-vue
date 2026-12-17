import type { RouteRecordRaw } from 'vue-router';
import type { RoutedOverlayFragment } from '@cocoar/vue-fragment-parser';

export const routes: RouteRecordRaw[] = [
  {
    path: '/design-review/surfaces',
    component: () => import('./views/SurfaceCompositionReviewView.vue'),
  },
  {
    path: '/design-review/field-sizes',
    component: () => import('./views/CompactFieldSizeReviewView.vue'),
  },
  {
    path: '/design-review/context',
    component: () => import('./views/CompactContextReviewView.vue'),
  },
  {
    path: '/design-review',
    component: () => import('./views/CompactDesignReviewView.vue'),
  },
  {
    path: '/',
    component: () => import('./views/HomeView.vue'),
  },
  {
    path: '/mockup-kit',
    component: () => import('./views/MockupKitView.vue'),
  },
  {
    path: '/flex-debug',
    component: () => import('./views/FlexDebugView.vue'),
  },
  {
    path: '/empty-to-first-row',
    component: () => import('./views/EmptyToFirstRowView.vue'),
  },
  {
    path: '/empty-tree-to-first-row',
    component: () => import('./views/EmptyTreeToFirstRowView.vue'),
  },
  {
    path: '/script-editor',
    component: () => import('./views/ScriptEditorView.vue'),
  },
  {
    path: '/constrained-editor',
    component: () => import('./views/ConstrainedEditorView.vue'),
  },
  {
    path: '/editor-in-modal',
    component: () => import('./views/ScriptEditorInModalView.vue'),
  },
  {
    path: '/overlay-stacking',
    component: () => import('./views/OverlayStackingView.vue'),
  },
  {
    path: '/page-builder',
    component: () => import('./views/PageBuilderView.vue'),
  },
  {
    path: '/auth-customization-lab',
    component: () => import('./views/AuthCustomizationLabView.vue'),
  },
  {
    path: '/page-builder-scripting-spike',
    component: () => import('./views/PageBuilderScriptingSpikeView.vue'),
  },
  {
    path: '/pdf-viewer',
    component: () => import('./views/PdfViewerView.vue'),
  },
  {
    path: '/markdown-editor',
    component: () => import('./views/MarkdownEditorView.vue'),
  },
  {
    path: '/markdown-tables',
    component: () => import('./views/MarkdownTablesView.vue'),
  },
  {
    path: '/markdown-embeds',
    component: () => import('./views/MarkdownEmbedView.vue'),
  },
  {
    path: '/markdown-mermaid',
    component: () => import('./views/MarkdownMermaidView.vue'),
  },
  {
    path: '/map',
    component: () => import('./views/MapView.vue'),
  },
  {
    path: '/map-editor',
    component: () => import('./views/MapEditorView.vue'),
  },
  {
    path: '/map-split',
    component: () => import('./views/MapSplitView.vue'),
  },
  {
    path: '/file-explorer-poc',
    component: () => import('./views/FileExplorerPocView.vue'),
  },
  {
    path: '/feature-requests-verify',
    component: () => import('./views/FeatureRequestsVerifyView.vue'),
  },
  {
    path: '/panel-layout',
    component: () => import('./views/PanelLayoutPocView.vue'),
  },
  {
    path: '/token-graph',
    component: () => import('./views/TokenGraphView.vue'),
  },
  {
    path: '/input-frame',
    component: () => import('./views/InputFrameDemoView.vue'),
  },
  {
    path: '/input-showcase',
    component: () => import('./views/InputShowcaseView.vue'),
  },
  {
    path: '/mobile-controls',
    component: () => import('./views/MobileControlsView.vue'),
  },
  {
    path: '/touch-lab',
    component: () => import('./views/TouchLabView.vue'),
  },
  {
    path: '/mobile-form',
    component: () => import('./views/MobileFormView.vue'),
  },
  {
    path: '/date-or-time',
    component: () => import('./views/DateOrTimePickerView.vue'),
  },
  {
    path: '/date-input',
    component: () => import('./views/DateInputDemo.vue'),
  },
  // ─── @cocoar/vue-calendar demos ────────────────────────────
  {
    path: '/calendar-time-rows',
    component: () => import('./views/CalendarTimeRowsDemo.vue'),
  },
  {
    path: '/calendar-time-selection',
    component: () => import('./views/CalendarTimeSelectionDemo.vue'),
  },
  {
    path: '/calendar-day-scroll',
    component: () => import('./views/CalendarDayScrollDemo.vue'),
  },
  {
    path: '/calendar-month-perf',
    component: () => import('./views/CalendarMonthPerfView.vue'),
  },
  {
    path: '/calendar-basic',
    component: () => import('./views/CalendarBasicDemo.vue'),
  },
  {
    path: '/calendar-cross-zone',
    component: () => import('./views/CalendarCrossZoneDemo.vue'),
  },
  {
    path: '/calendar-events-loader',
    component: () => import('./views/CalendarEventsLoaderDemo.vue'),
  },
  {
    path: '/calendar-dst-policy',
    component: () => import('./views/CalendarDstPolicyDemo.vue'),
  },
  {
    path: '/calendar-wire-helpers',
    component: () => import('./views/CalendarWireHelpersDemo.vue'),
  },
  {
    path: '/calendar-standalone',
    component: () => import('./views/CalendarStandaloneDemo.vue'),
  },
  {
    path: '/calendar-shell',
    component: () => import('./views/CalendarShellDemo.vue'),
  },
  {
    path: '/calendar-perf-bench',
    component: () => import('./views/CalendarPerfBenchDemo.vue'),
  },
  {
    path: '/calendar-timeline-perf',
    component: () => import('./views/CalendarTimelinePerfDemo.vue'),
  },
  {
    path: '/calendar-popover',
    component: () => import('./views/CalendarPopoverDemo.vue'),
  },
  {
    path: '/calendar-recurrence',
    component: () => import('./views/CalendarRecurrenceDemo.vue'),
  },
  {
    path: '/todos',
    component: () => import('./views/TodoListView.vue'),
    meta: {
      routedFragments: [
        {
          type: 'dialog',
          path: 'dialog/:todoId',
          component: () => import('./views/TodoDetailView.vue'),
          dialogOptions: { title: 'Todo Details', size: 'l' },
        },
        {
          type: 'modal',
          path: 'modal/:todoId',
          component: () => import('./views/TodoDetailModal.vue'),
        },
      ] satisfies RoutedOverlayFragment[],
    },
  },
];
