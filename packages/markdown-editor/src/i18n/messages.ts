/**
 * Default translation catalogs for every `coar.markdownEditor.*` key the
 * package reads through `useI18n().t(key, params, fallback)`.
 *
 * The components carry English fallbacks inline, so a host that never
 * registers anything still renders English. A host registers the shipped
 * catalogs instead of maintaining the keys by hand:
 *
 *   import { createMarkdownEditorTranslationSource } from '@cocoar/vue-markdown-editor';
 *   const loc = createCoarLocalization({ defaultLanguage: 'de' });
 *   loc.service.addTranslationSource(createMarkdownEditorTranslationSource());
 *
 * A host's own source registered AFTER this one wins per key.
 *
 * `messages.test.ts` scans the source tree and fails when a key is used in
 * a component but missing here, in either language.
 */

import type { CoarTranslationSource } from '@cocoar/vue-localization';

export type MarkdownEditorMessageCatalog = Readonly<Record<string, string>>;

const en: MarkdownEditorMessageCatalog = {
  'coar.markdownEditor.mode.source': 'Source',
  'coar.markdownEditor.mode.rendered': 'Rendered',
  'coar.markdownEditor.mode.editSource': 'Edit source',
  'coar.markdownEditor.mode.showRendered': 'Show rendered',
};

const de: MarkdownEditorMessageCatalog = {
  'coar.markdownEditor.mode.source': 'Quelltext',
  'coar.markdownEditor.mode.rendered': 'Formatierte Ansicht',
  'coar.markdownEditor.mode.editSource': 'Quelltext bearbeiten',
  'coar.markdownEditor.mode.showRendered': 'Formatierte Ansicht anzeigen',
};

/** The shipped catalogs, keyed by base language. */
export const markdownEditorMessages: Readonly<Record<'en' | 'de', MarkdownEditorMessageCatalog>> = {
  en,
  de,
};

/**
 * A `CoarTranslationSource` serving the shipped catalogs. Regional tags
 * resolve to their base language (`de-AT` → `de`); unknown languages yield
 * `null` so the service moves on and the inline English fallbacks take over.
 */
export function createMarkdownEditorTranslationSource(): CoarTranslationSource {
  return {
    load(language: string) {
      const base = language.split('-')[0].toLowerCase();
      const catalog = (markdownEditorMessages as Record<string, MarkdownEditorMessageCatalog | undefined>)[base];
      return Promise.resolve(catalog ? { ...catalog } : null);
    },
  };
}
