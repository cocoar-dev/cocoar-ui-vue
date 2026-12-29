// Writes the list of translation keys of the Page Builder from its source, so an application
// can translate all of them: apps/docs/components/page-builder/translation-keys.md.
// sync-skill.mjs runs it before it reads the pages.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SOURCE = path.join(ROOT, 'packages/page-builder/src');
const PAGE = path.join(ROOT, 'apps/docs/components/page-builder/translation-keys.md');
const PREFIX = 'coar.pageBuilder.';

const GROUPS = {
  chrome: 'Tabs, toolbar and panes',
  palette: 'Element library',
  outline: 'Structure',
  canvas: 'Canvas',
  type: 'Elements',
  default: 'Texts of a new element',
  props: 'Properties panel',
  quick: 'Properties panel: controls',
  option: 'Properties panel: choices',
  breakpoint: 'Screen sizes',
  placeholder: 'Placeholders of select fields, in the Builder and on the page',
  common: 'Shared buttons',
  code: 'Code editors',
  translations: 'Translations tab',
  compositions: 'Compositions tab',
  visualMarkup: 'Visual markup',
  finding: 'Findings about the document',
  validation: 'Validation messages on the page',
  formError: 'Failed actions on the page',
};

/** Writes the page, or with `check` only compares it. Returns whether it is up to date. */
export function syncPageBuilderTexts({ check }) {
  const files = fs.readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(ts|vue)$/.test(file) && !file.includes('.test.'))
    .sort();
  const texts = new Map();
  const problems = [];
  const TEXT = String.raw`'((?:[^'\\]|\\.)*)'`;

  function add(key, raw, file) {
    const text = raw.replace(/\\'/g, "'");
    const known = texts.get(key);
    if (known !== undefined && known !== text) problems.push(`${key} has two texts: "${known}" and "${text}" (${file})`);
    texts.set(key, text);
  }

  for (const file of files) {
    const source = fs.readFileSync(path.join(SOURCE, file), 'utf8').replace(/\r\n/g, '\n');
    const each = (pattern, use) => { for (const match of source.matchAll(pattern)) use(match); };
    // t('key', params, 'English') and { key: 'key', fallback: 'English' }
    each(new RegExp(String.raw`'coar\.pageBuilder\.([\w.-]+)',\s*(?:undefined|\{[^}]*?\}),\s*${TEXT}`, 'g'), (m) => add(m[1], m[2], file));
    each(new RegExp(String.raw`'coar\.pageBuilder\.([\w.-]+)',\s*fallback: ${TEXT}`, 'g'), (m) => add(m[1], m[2], file));
    // The helpers that build a key.
    each(/quickLabel\('([^']+)'\)/g, (m) => add(`quick.${m[1].toLowerCase().replaceAll(' ', '')}`, m[1], file));
    each(/choices\('(\w+)', \[([^\]]*)\]/g, (m) => {
      for (const value of m[2].split(',').map((entry) => entry.trim().replaceAll("'", ''))) {
        add(`option.${m[1]}.${value}`, m[1] === 'level' ? `H${value}` : value, file);
      }
    });
    if (/findingTexts\.ts$/.test(file)) each(new RegExp(`^  (\\w+): ${TEXT},$`, 'gm'), (m) => add(`finding.${m[1]}`, m[2], file));
    if (/breakpointLabel\.ts$/.test(file)) each(new RegExp(`^  (\\w+): ${TEXT},$`, 'gm'), (m) => add(`breakpoint.${m[1]}`, m[2], file));
  }
  // A key written in another way would silently miss from the page.
  for (const file of files) {
    for (const [, key] of fs.readFileSync(path.join(SOURCE, file), 'utf8').matchAll(/'coar\.pageBuilder\.([\w.-]+)'/g)) {
      if (!texts.has(key)) problems.push(`${PREFIX}${key} has no English text this script can read (${file})`);
    }
  }
  for (const key of texts.keys()) {
    if (!GROUPS[key.split('.')[0]]) problems.push(`${PREFIX}${key} belongs to no group of this script`);
  }
  if (problems.length > 0) {
    throw new Error(problems.map((problem) => `page-builder-texts: ${problem}`).join('\n'));
  }

  const sections = Object.entries(GROUPS).map(([group, title]) => {
    const rows = [...texts].filter(([key]) => key.startsWith(`${group}.`)).sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, text]) => `| \`${PREFIX}${key}\` | ${text.includes('`') ? `\`\` ${text} \`\`` : `\`${text}\``} |`);
    return `## ${title}\n\n| Key | English |\n|---|---|\n${rows.join('\n')}\n`;
  });
  const page = `---
description: "Page Builder translation keys — every text of the Builder and the renderer, with its key under coar.pageBuilder and its English default."
---

# Translation keys

<!-- Written by \`pnpm skill:sync\` from the source of the package. Do not edit. -->

Every text of the Page Builder has a key for [\`@cocoar/vue-localization\`](/foundations/localization/translations).
A key without a translation shows the English text, so an English application needs no setup. Values in \`{braces}\` are
filled in; a translation keeps the placeholders it needs. Text between backticks shows as code.

Some messages for developers stay English: errors of the sandbox, of the JSON tab, of a compositions repository and of
[\`validatePageDocument()\`](./authoring-contract).

${sections.join('\n')}`;

  const current = fs.existsSync(PAGE) ? fs.readFileSync(PAGE, 'utf8').replace(/\r\n/g, '\n') : '';
  if (current === page) return true;
  if (!check) fs.writeFileSync(PAGE, page);
  return !check;
}
