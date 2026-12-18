/// <reference types="vite/client" />
/**
 * Drift guard for the shipped translation catalogs: every
 * `'coar.markdownEditor.<key>'` literal in a non-test source file must
 * exist in BOTH catalogs, and no catalog key may be orphaned.
 */

import { describe, expect, it } from 'vitest';
import { createMarkdownEditorTranslationSource, markdownEditorMessages } from './messages';

const sources = import.meta.glob<string>('../**/*.{ts,vue}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function usedKeys(): Set<string> {
  const keys = new Set<string>();
  for (const [path, text] of Object.entries(sources)) {
    if (/\.test\.ts$/.test(path) || path.endsWith('/i18n/messages.ts')) continue;
    for (const match of text.matchAll(/'(coar\.markdownEditor\.[A-Za-z0-9_.]+)'/g)) {
      keys.add(match[1]);
    }
  }
  return keys;
}

describe('markdownEditorMessages', () => {
  const used = usedKeys();

  it('finds keys in the source tree (sanity check for the scanner)', () => {
    expect(used.has('coar.markdownEditor.mode.source')).toBe(true);
  });

  it.each(['en', 'de'] as const)('covers every key the components read — %s', (language) => {
    const missing = [...used].filter((k) => !(k in markdownEditorMessages[language]));
    expect(missing).toEqual([]);
  });

  it('has no orphan keys that nothing reads any more', () => {
    const orphans = Object.keys(markdownEditorMessages.en).filter((k) => !used.has(k));
    expect(orphans).toEqual([]);
  });
});

describe('createMarkdownEditorTranslationSource', () => {
  it('serves the base catalog for regional tags', async () => {
    const source = createMarkdownEditorTranslationSource();
    expect((await source.load('de-AT'))?.['coar.markdownEditor.mode.source']).toBe('Quelltext');
    expect((await source.load('en-GB'))?.['coar.markdownEditor.mode.source']).toBe('Source');
  });

  it('yields null for languages it does not ship', async () => {
    expect(await createMarkdownEditorTranslationSource().load('fr')).toBeNull();
  });
});
