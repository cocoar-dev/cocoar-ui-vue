import { defineConfig } from 'vitepress';
import llmstxt from 'vitepress-plugin-llms';
import { containerPreview, componentPreview } from '@vitepress-demo-preview/plugin';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { mobileDocsDev } from './mobile-dev';
import { SHELL_THEME_INIT_SCRIPT } from '../shell-theme.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

// The site's base. The mobile documentation (../mobile) lives at <base>mobile/: built there by the
// package's build script; in dev, mobileDocsDev serves it at <base>__mobile/ and redirects to it.
const base = '/';

export default defineConfig({
  title: 'Cocoar UI Vue',
  description: 'Vue 3 component library for the Cocoar Design System',
  base,

  head: [
    ['script', {}, SHELL_THEME_INIT_SCRIPT],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/logo_light.svg' }],
    [
      'link',
      {
        rel: 'alternate',
        type: 'text/plain',
        href: '/llms.txt',
        title: 'LLM documentation (summary)',
      },
    ],
    [
      'link',
      {
        rel: 'alternate',
        type: 'text/plain',
        href: '/llms-full.txt',
        title: 'LLM documentation (full)',
      },
    ],
  ],

  vite: {
    // No port here: it would win over `vitepress dev --port` (the dev script names 5177).
    resolve: {
      conditions: ['source'],
      alias: [
        {
          find: /^@cocoar\/vue-ui$/,
          replacement: resolve(__dirname, '../../../packages/ui/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-ui\/theme-editor$/,
          replacement: resolve(
            __dirname,
            '../../../packages/ui/src/theme-editor.ts',
          ),
        },
        {
          find: /^@cocoar\/vue-ui\/styles$/,
          replacement: resolve(__dirname, '../../../packages/ui/styles/all.css'),
        },
        {
          find: /^@cocoar\/vue-localization$/,
          replacement: resolve(__dirname, '../../../packages/localization/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-fragment-parser$/,
          replacement: resolve(__dirname, '../../../packages/fragment-parser/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-data-grid$/,
          replacement: resolve(__dirname, '../../../packages/data-grid/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-script-editor$/,
          replacement: resolve(__dirname, '../../../packages/script-editor/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-page-builder$/,
          replacement: resolve(__dirname, '../../../packages/page-builder/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-page-builder\/styles$/,
          replacement: resolve(__dirname, '../../../packages/page-builder/dist/index.css'),
        },
        {
          find: /^@cocoar\/vue-markdown-editor$/,
          replacement: resolve(__dirname, '../../../packages/markdown-editor/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-calendar$/,
          replacement: resolve(__dirname, '../../../packages/calendar/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-calendar\/core$/,
          replacement: resolve(__dirname, '../../../packages/calendar/src/core/index.ts'),
        },
        {
          find: /^@cocoar\/vue-calendar\/recurrence$/,
          replacement: resolve(__dirname, '../../../packages/calendar/src/recurrence/index.ts'),
        },
        {
          find: /^@cocoar\/vue-calendar\/recurrence-rrule-temporal$/,
          replacement: resolve(
            __dirname,
            '../../../packages/calendar/src/recurrence-rrule-temporal/index.ts',
          ),
        },
        {
          find: /^@cocoar\/vue-file-explorer-core$/,
          replacement: resolve(__dirname, '../../../packages/file-explorer-core/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-document-viewer$/,
          replacement: resolve(__dirname, '../../../packages/document-viewer/src/index.ts'),
        },
        {
          find: /^@cocoar\/vue-document-viewer\/pdf$/,
          replacement: resolve(__dirname, '../../../packages/document-viewer/src/sources/pdf.ts'),
        },
        {
          // Docs demos use the built CSS path. The library's CSS is the
          // collected styles of every SFC — only available after `pnpm build`.
          // Map the styles import to a dev-time barrel so demos work without a
          // prior build step.
          find: /^@cocoar\/vue-document-viewer\/styles$/,
          replacement: resolve(
            __dirname,
            '../../../packages/document-viewer/dist/vue-document-viewer.css',
          ),
        },
        {
          // pdfjs-dist references DOMMatrix at module eval — explodes during
          // VitePress SSR. None of the docs demos render real PDFs (those live
          // in the playground), so stub the module with no-op classes.
          // See ./pdfjs-stub.ts for the rationale.
          find: /^pdfjs-dist$/,
          replacement: resolve(__dirname, './pdfjs-stub.ts'),
        },
      ],
    },
    plugins: [
      llmstxt({
        excludeUnnecessaryFiles: false,
        ignoreFiles: ['changelog.md'],
      }),
      mobileDocsDev(base),
    ],
    ssr: {
      noExternal: [
        '@cocoar/vue-ui',
        '@cocoar/vue-localization',
        '@cocoar/vue-fragment-parser',
        '@cocoar/vue-data-grid',
        '@cocoar/vue-markdown-editor',
        '@cocoar/vue-calendar',
        '@cocoar/vue-document-viewer',
        '@cocoar/vue-file-explorer-core',
        '@cocoar/vue-page-builder',
        'ag-grid-community',
        'ag-grid-vue3',
        '@maskito/core',
        '@maskito/kit',
        '@maskito/vue',
        'prismjs',
      ],
      // Monaco is browser-only (canvas, workers, DOM). The demo dynamically imports
      // the editor inside onMounted so this list does not need `@cocoar/vue-script-editor`,
      // but we exclude `monaco-editor` from SSR just to make sure SSR never touches it.
      external: ['monaco-editor'],
    },
  },

  markdown: {
    config(md) {
      md.use(containerPreview);
      md.use(componentPreview);
      // A component page's `devices` frontmatter (rules: scripts/devices.mjs) is shown as badges
      // under its title. The tag is inserted here, after the first H1, so no page carries it by
      // hand; VitePress has parsed the frontmatter into env before the core rules run.
      md.core.ruler.push('coar-device-badges', (state) => {
        if (!state.env?.frontmatter?.devices) return;
        const index = state.tokens.findIndex((t) => t.type === 'heading_close' && t.tag === 'h1');
        if (index < 0) return;
        const token = new state.Token('html_block', '', 0);
        token.content = '<DeviceBadges />\n';
        state.tokens.splice(index + 1, 0, token);
      });
    },
  },

  // Spike pages link to live playground demos at localhost:5188; the
  // VitePress dead-link checker can't reach them at build time.
  // The mobile documentation at /mobile/ is an app of its own (../mobile), not a page.
  ignoreDeadLinks: [/^https?:\/\/localhost(:\d+)?\//, /^\/mobile\//],

  // The skill header is the hand-written top of skills/cocoar-vue-ui/SKILL.md (sync-skill.mjs),
  // not a page: its links point into the skill's references/.
  srcExclude: ['skill/**'],

  themeConfig: {
    logo: {
      light: '/logo_light.svg',
      dark: '/logo_dark.svg',
    },
    siteTitle: 'Cocoar UI Vue',

    nav: [
      { text: 'Guide', link: '/guide/getting-started', activeMatch: '/guide/|/foundations/' },
      { text: 'Components', link: '/components/button', activeMatch: '/components/' },
      { text: 'Kitchen Sink', link: '/foundations/kitchen-sink' },
      // The compact annotated index (frontmatter descriptions per page) — the
      // full dump stays reachable via the <link rel=alternate> head entry.
      { text: 'LLM Docs', link: '/llms.txt', target: '_blank' },
    ],

    sidebar: {
      '/guide/': [
        {
          text: 'Guide',
          items: [
            { text: 'Getting Started', link: '/guide/getting-started' },
            { text: 'Error Handling', link: '/guide/error-handling' },
            { text: 'Theming', link: '/guide/theming' },
            { text: 'Shaping the look of an app', link: '/guide/app-look' },
            { text: 'Calm Workspace', link: '/guide/calm-workspace' },
            { text: 'Mobile Presentation', link: '/guide/mobile' },
            { text: 'Migrating to 5.0', link: '/guide/migration-5' },
            { text: 'Migrating to 4.0', link: '/guide/migration-4' },
            { text: 'Migrating to 2.11', link: '/guide/migration' },
            { text: 'Migrating Page Builder to 5.0', link: '/guide/migration-page-builder-5' },
            { text: 'Migrating Page Builder to 3.0', link: '/guide/migration-page-builder-3' },
            { text: 'Text on saturated fills', link: '/guide/migration-color-roles' },
            { text: 'Object Editor values', link: '/guide/migration-object-editor-values' },
            { text: 'Theme Editor presets', link: '/guide/migration-theme-presets' },
            { text: 'Changelog', link: '/guide/changelog' },
          ],
        },
        {
          text: 'Foundations',
          items: [
            { text: 'Design Principles', link: '/foundations/design-principles' },
            { text: 'Colors', link: '/foundations/colors' },
            { text: 'Typography', link: '/foundations/typography' },
            { text: 'Compact presentation (Preview)', link: '/foundations/compact-presentation' },
            { text: 'Spacing & Effects', link: '/foundations/spacing' },
            { text: 'Icons', link: '/foundations/icons' },
            { text: 'Motion', link: '/foundations/motion' },
            { text: 'Theme Editor', link: '/foundations/theming' },
            {
              text: 'Localization',
              collapsed: false,
              items: [
                { text: 'Setup', link: '/foundations/localization/setup' },
                { text: 'Formatting', link: '/foundations/localization/formatting' },
                { text: 'Translations', link: '/foundations/localization/translations' },
                { text: 'Timezones', link: '/foundations/localization/timezones' },
              ],
            },
          ],
        },
      ],
      '/foundations/': [
        {
          text: 'Guide',
          items: [
            { text: 'Getting Started', link: '/guide/getting-started' },
            { text: 'Error Handling', link: '/guide/error-handling' },
            { text: 'Theming', link: '/guide/theming' },
            { text: 'Shaping the look of an app', link: '/guide/app-look' },
            { text: 'Calm Workspace', link: '/guide/calm-workspace' },
            { text: 'Mobile Presentation', link: '/guide/mobile' },
            { text: 'Migrating to 5.0', link: '/guide/migration-5' },
            { text: 'Migrating to 4.0', link: '/guide/migration-4' },
            { text: 'Migrating to 2.11', link: '/guide/migration' },
            { text: 'Migrating Page Builder to 5.0', link: '/guide/migration-page-builder-5' },
            { text: 'Migrating Page Builder to 3.0', link: '/guide/migration-page-builder-3' },
            { text: 'Text on saturated fills', link: '/guide/migration-color-roles' },
            { text: 'Object Editor values', link: '/guide/migration-object-editor-values' },
            { text: 'Theme Editor presets', link: '/guide/migration-theme-presets' },
            { text: 'Changelog', link: '/guide/changelog' },
          ],
        },
        {
          text: 'Foundations',
          items: [
            { text: 'Design Principles', link: '/foundations/design-principles' },
            { text: 'Colors', link: '/foundations/colors' },
            { text: 'Typography', link: '/foundations/typography' },
            { text: 'Compact presentation (Preview)', link: '/foundations/compact-presentation' },
            { text: 'Spacing & Effects', link: '/foundations/spacing' },
            { text: 'Icons', link: '/foundations/icons' },
            { text: 'Motion', link: '/foundations/motion' },
            { text: 'Theme Editor', link: '/foundations/theming' },
            {
              text: 'Localization',
              collapsed: false,
              items: [
                { text: 'Setup', link: '/foundations/localization/setup' },
                { text: 'Formatting', link: '/foundations/localization/formatting' },
                { text: 'Translations', link: '/foundations/localization/translations' },
                { text: 'Timezones', link: '/foundations/localization/timezones' },
              ],
            },
          ],
        },
      ],
      '/components/': [
        {
          text: 'Form Controls',
          items: [
            { text: 'Button', link: '/components/button' },
            { text: 'Form Field', link: '/components/form-field' },
            { text: 'Text Input', link: '/components/text-input' },
            { text: 'Number Input', link: '/components/number-input' },
            { text: 'Password Input', link: '/components/password-input' },
            { text: 'OTP Input', link: '/components/otp-input' },
            { text: 'Select', link: '/components/select' },
            { text: 'Listbox', link: '/components/listbox' },
            { text: 'Dual Listbox', link: '/components/dual-listbox' },
            { text: 'Checkbox', link: '/components/checkbox' },
            { text: 'Checkbox Group', link: '/components/checkbox-group' },
            { text: 'Radio Group', link: '/components/radio-group' },
            { text: 'Switch', link: '/components/switch' },
            { text: 'Segmented Control', link: '/components/segmented-control' },
            { text: 'Date Picker', link: '/components/date-picker' },
            { text: 'DateTime Picker', link: '/components/date-time-picker' },
            { text: 'Zoned DateTime', link: '/components/zoned-date-time-picker' },
            { text: 'Date · optional time', link: '/components/date-or-time-picker' },
            { text: 'Date Views', link: '/components/date-views' },
          ],
        },
        {
          text: 'Display',
          items: [
            { text: 'Avatar', link: '/components/avatar' },
            { text: 'Badge', link: '/components/badge' },
            { text: 'Card', link: '/components/card' },
            { text: 'Code Block', link: '/components/code-block' },
            { text: 'Data List', link: '/components/data-list' },
            { text: 'Divider', link: '/components/divider' },
            { text: 'Link', link: '/components/link' },
            { text: 'Note', link: '/components/note' },
            { text: 'Notice', link: '/components/notice' },
            { text: 'Progress Bar', link: '/components/progress-bar' },
            { text: 'Spinner', link: '/components/spinner' },
            { text: 'Table', link: '/components/table' },
            { text: 'Tag', link: '/components/tag' },
          ],
        },
        {
          text: 'Navigation',
          items: [
            { text: 'Menu', link: '/components/menu' },
            { text: 'Context Menu', link: '/components/context-menu' },
            { text: 'Sidebar', link: '/components/sidebar' },
            { text: 'Navbar', link: '/components/navbar' },
            { text: 'Tabs', link: '/components/tabs' },
            { text: 'Tree', link: '/components/tree' },
            { text: 'Breadcrumb', link: '/components/breadcrumb' },
            { text: 'Pagination', link: '/components/pagination' },
          ],
        },
        {
          text: 'Layout',
          items: [
            { text: 'Panel Layout (Preview)', link: '/components/panel-layout' },
            { text: 'Wizard (Preview)', link: '/components/wizard' },
          ],
        },
        {
          text: 'Overlay',
          items: [
            { text: 'Dialog', link: '/components/dialog' },
            { text: 'Popover', link: '/components/popover' },
            { text: 'Popconfirm', link: '/components/popconfirm' },
            { text: 'Toast', link: '/components/toast' },
            { text: 'Tooltip', link: '/components/tooltip' },
          ],
        },
        {
          text: 'Utilities',
          items: [
            { text: 'Transitions', link: '/components/transitions' },
            { text: 'Virtual List', link: '/components/virtual-list' },
            { text: 'Drag & Drop', link: '/components/drag-drop' },
            { text: 'Fragment Parser & Modal Routing', link: '/components/fragment-parser' },
          ],
        },
        {
          text: 'Content',
          items: [
            { text: 'Markdown', link: '/components/markdown' },
            { text: 'Markdown Editor (Preview)', link: '/components/markdown-editor' },
            { text: 'Markdown Form', link: '/components/markdown-form' },
            { text: 'Object Editor (Preview)', link: '/components/object-editor' },
            { text: 'Markdown Embeds (Preview)', link: '/components/markdown-embeds' },
            { text: 'Markdown Diagrams (Preview)', link: '/components/markdown-diagrams' },
            { text: 'Mermaid Diagram (Preview)', link: '/components/mermaid' },
            { text: 'Script Editor', link: '/components/script-editor' },
          ],
        },
        {
          text: 'Data Grid',
          items: [
            { text: 'Overview', link: '/components/data-grid' },
            { text: 'Editing', link: '/components/data-grid/editing' },
            { text: 'Text Column', link: '/components/data-grid/text' },
            { text: 'Number Column', link: '/components/data-grid/number' },
            { text: 'Select Column', link: '/components/data-grid/select' },
            { text: 'Multi-Select Column', link: '/components/data-grid/multi-select' },
            { text: 'Date Columns', link: '/components/data-grid/date-columns' },
            { text: 'Checkbox Column', link: '/components/data-grid/checkbox' },
          ],
        },
        {
          text: 'Page Builder (Preview)',
          items: [
            { text: 'Overview', link: '/components/page-builder/' },
            { text: 'CoarPageBuilder', link: '/components/page-builder/coar-page-builder' },
            { text: 'CoarPageRenderer', link: '/components/page-builder/coar-page-renderer' },
            { text: 'Authoring contract', link: '/components/page-builder/authoring-contract' },
            { text: 'Custom elements', link: '/components/page-builder/custom-elements' },
            { text: 'IDP integration', link: '/components/page-builder/idp-integration' },
            { text: 'Translation keys', link: '/components/page-builder/translation-keys' },
          ],
        },
        {
          text: 'Document Viewer (Preview)',
          items: [
            { text: 'Overview', link: '/components/document-viewer/' },
            {
              text: 'CoarDocumentViewer',
              link: '/components/document-viewer/coar-document-viewer',
            },
            { text: 'Toolbar customization', link: '/components/document-viewer/toolbar' },
            { text: 'Annotations', link: '/components/document-viewer/annotations' },
          ],
        },
        {
          text: 'Map (Preview)',
          items: [
            { text: 'Overview', link: '/components/map/' },
            { text: 'CoarMapEditor', link: '/components/map/editor' },
          ],
        },
        {
          text: 'File Explorer (Preview)',
          items: [
            { text: 'Overview', link: '/components/file-explorer/' },
            { text: 'useFileExplorer', link: '/components/file-explorer/use-file-explorer' },
            { text: 'AssetStore contract', link: '/components/file-explorer/asset-store' },
            { text: 'In-memory store', link: '/components/file-explorer/in-memory-store' },
          ],
        },
        {
          text: 'Calendar (Preview)',
          items: [
            { text: 'Overview', link: '/components/calendar/' },
            { text: 'CoarCalendar (composer)', link: '/components/calendar/coar-calendar' },
            { text: 'Year View', link: '/components/calendar/year-view' },
            { text: 'Month Views', link: '/components/calendar/month-view' },
            { text: 'Day View', link: '/components/calendar/day-view' },
            { text: 'Week View', link: '/components/calendar/week-view' },
            { text: 'Work Week View', link: '/components/calendar/work-week-view' },
            {
              text: 'Selecting time, drafts & bands',
              link: '/components/calendar/time-selection',
            },
            { text: 'Board', link: '/components/calendar/board' },
            { text: 'Mini Month', link: '/components/calendar/mini-month' },
            { text: 'Agenda View', link: '/components/calendar/agenda-view' },
            { text: 'Timeline View', link: '/components/calendar/timeline-view' },
            { text: 'Performance baseline', link: '/components/calendar/performance' },
          ],
        },
      ],
    },

    socialLinks: [
      {
        icon: 'github',
        link: 'https://github.com/cocoar-dev/cocoar-ui-vue',
      },
    ],

    search: { provider: 'local' },

    footer: {
      message: 'Released under the Apache-2.0 License.',
      copyright: 'Copyright 2026-present COCOAR e.U.',
    },
  },
});
