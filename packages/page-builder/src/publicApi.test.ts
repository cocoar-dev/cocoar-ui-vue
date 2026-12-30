import { expect, it } from 'vitest';
import * as api from './index';

/** Whatever is exported has to be kept until the next major version, so a new name here is a decision. */
it('exports what applications need, and no internal helper', () => {
  expect(Object.keys(api).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))).toEqual([
    'breakpointForWidth',
    'CoarPageBuilder',
    'CoarPageRenderer',
    'collectPageRuntimeExpressions',
    'compilePageCompositions',
    'createInMemoryPageCompositionRepository',
    'CURRENT_PAGE_SCHEMA_VERSION',
    'defineFields',
    'definePageElement',
    'definePageRuntimeHost',
    'FORM_ERROR_KEY',
    'KNOWN_ELEMENT_TYPES',
    'materializePageComposition',
    'mergeElementRegistries',
    'migrateLegacyTypes',
    'migrateV1PropsBag',
    'normalizePageSchema',
    'OptionsEditor',
    'PAGE_BREAKPOINT_WIDTHS',
    'PAGE_ELEMENT_TYPES_KEY',
    'PageRuntimeHost',
    'PageRuntimeSession',
    'QUICK_COMPOUND_PRESETS',
    'QUICK_PROPERTY_PRESETS',
    'readElementQuickProperties',
    'setElementQuickProperty',
    'useAuthoringFindings',
    'usePageCodeRuntime',
    'usePageElement',
    'useResolvedOptions',
    'validatePageCompositionReferences',
    'validatePageDocument',
    'withRuntimeEndowmentContext',
  ]);
});
