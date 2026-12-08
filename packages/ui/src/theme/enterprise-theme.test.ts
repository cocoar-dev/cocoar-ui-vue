import { describe, expect, it } from 'vitest';
import { COMPACT_THEME } from './compact-theme';
import { ENTERPRISE_THEME } from './enterprise-theme';
import { DEFAULT_PALETTE_INPUTS } from './palette-inputs';
import { ROLE_VALUE_GROUPS } from '../components/theme-editor/theme-editor-state';
import { ROLE_INPUT_DEFAULTS, ROLE_ROOT_DEFAULTS, ROLE_SCHEME_DEFAULTS } from './role-input-defaults';
import { ENTERPRISE_MARKDOWN_TOKENS } from './enterprise-packages/markdown';
import { ENTERPRISE_MERMAID_TOKENS } from './enterprise-packages/mermaid';
import { ENTERPRISE_SCRIPT_EDITOR_TOKENS } from './enterprise-packages/script-editor';
import { ENTERPRISE_DOCUMENT_VIEWER_TOKENS } from './enterprise-packages/document-viewer';
import { ENTERPRISE_MAP_TOKENS } from './enterprise-packages/map';
import { ENTERPRISE_PAGE_BUILDER_TOKENS } from './enterprise-packages/page-builder';
import { ENTERPRISE_CALENDAR_TOKENS } from './enterprise-packages/calendar';

async function source(relativePath: string): Promise<string> {
  const fsModule = 'node:fs';
  const fs = (await import(/* @vite-ignore */ fsModule)) as {
    readFileSync(path: string, encoding: 'utf8'): string;
  };
  const dir = decodeURIComponent(import.meta.url)
    .replace(/^file:\/\//, '')
    .replace(/^\/([A-Za-z]:)/, '$1')
    .replace(/\/[^/]*$/, '');
  return fs.readFileSync(`${dir}/${relativePath}`, 'utf8');
}

describe('Enterprise theme values', () => {
  it('has the same complete curve contract as Compact, with the common palette', () => {
    const curves = (tokens: Record<string, string>) =>
      Object.keys(tokens).filter((token) => /-lc(?:-dark)?$/.test(token)).sort();
    expect(curves(ENTERPRISE_THEME.tokens)).toEqual(curves(COMPACT_THEME.tokens));
    for (const [token, value] of Object.entries(DEFAULT_PALETTE_INPUTS)) {
      expect(ENTERPRISE_THEME.tokens[token], token).toBe(value);
    }
  });

  it('supplies every value exposed by the shared editor, or leaves it to a token the library declares', async () => {
    const values = { ...ENTERPRISE_THEME.tokens, ...ENTERPRISE_THEME.roles };
    const offered = ROLE_VALUE_GROUPS.flatMap((group) => group.entries.map((entry) => entry.token));
    // What the theme does not set, the editor shows as the page has it and writes when it is
    // changed: these are tokens of the library, not names only the editor knows.
    const left = offered.filter((token) => values[token] === undefined);
    expect(left).toEqual([
      '--coar-body-bold-weight', '--coar-titles-display-size', '--coar-titles-title-size', '--coar-titles-subtitle-size',
      '--coar-headings-heading-size', '--coar-headings-subheading-size', '--coar-titles-title-weight', '--coar-headings-heading-weight',
      '--coar-spacing-xxs', '--coar-dialog-padding', '--coar-sidebar-item-radius',
      '--coar-icon-neutral-primary', '--coar-icon-neutral-secondary',
      '--coar-focus-width', '--coar-focus-offset', '--coar-ease-out', '--coar-navbar-height',
    ]);
    const stylesheets = (await Promise.all(['spacing.css', 'focus.css', 'motion.css']
      .map((file) => source(`../../styles/tokens/${file}`)))).join('\n');
    // The library's own values, as its token stylesheets have them (role-input-defaults.ts is
    // generated from those), and the three stylesheets of the scales that file does not cover.
    const defaults = { ...ROLE_INPUT_DEFAULTS, ...ROLE_ROOT_DEFAULTS, ...ROLE_SCHEME_DEFAULTS.light };
    for (const token of left) {
      expect(defaults[token] !== undefined || stylesheets.includes(`${token}:`), token).toBe(true);
    }
  });

  it('keeps automatic ink and the shared APCA threshold', () => {
    expect(ENTERPRISE_THEME.tokens['--coar-text-on-threshold']).toBeUndefined();
    for (const role of ['accent', 'success', 'error', 'warning', 'info']) {
      expect(ENTERPRISE_THEME.tokens[`--coar-text-on-${role}`]).toBeUndefined();
      expect(ENTERPRISE_THEME.roles?.[`--coar-text-on-${role}`]).toBeUndefined();
    }
    expect(Object.keys(ENTERPRISE_THEME.tokens).some((token) => token.startsWith('--coar-d-'))).toBe(false);
  });

  it('supplies package inputs without changing Compact or private derivations', () => {
    const packages = {
      ...ENTERPRISE_MARKDOWN_TOKENS,
      ...ENTERPRISE_MERMAID_TOKENS,
      ...ENTERPRISE_SCRIPT_EDITOR_TOKENS,
      ...ENTERPRISE_DOCUMENT_VIEWER_TOKENS,
      ...ENTERPRISE_MAP_TOKENS,
      ...ENTERPRISE_PAGE_BUILDER_TOKENS,
      ...ENTERPRISE_CALENDAR_TOKENS,
    };
    for (const [input, value] of Object.entries(packages)) {
      expect(input).toMatch(/^--coar-theme-(markdown|mermaid|script-editor|document-viewer|map|page-builder|calendar)-/);
      expect(ENTERPRISE_THEME.roles?.[input], input).toBe(value);
      expect(COMPACT_THEME.tokens[input], input).toBeUndefined();
      expect(COMPACT_THEME.roles?.[input], input).toBeUndefined();
    }
  });
});
