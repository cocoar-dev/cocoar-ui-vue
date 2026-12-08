/**
 * The look of the editor's own surfaces (the panel, the palette editor): a tool around the
 * design, not a part of it. It keeps its type, sizes, radii and colours whatever theme it
 * edits; only light or dark follows the page.
 */
const FONTS = {
  '--te-font': 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  '--te-mono': 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};
const LIGHT = {
  ...FONTS,
  '--te-bg': '#ffffff', '--te-sunk': '#f5f6f8', '--te-sunk-2': '#ebedf0',
  '--te-line': '#e3e6eb', '--te-line-strong': '#c4c9d1',
  '--te-text': '#1d2129', '--te-text-2': '#4a5260', '--te-muted': '#68717f',
  '--te-accent': '#2563eb', '--te-accent-soft': '#e8f0fe', '--te-on-accent': '#ffffff',
  '--te-changed': '#c2410c', '--te-warn': '#a15c00', '--te-error': '#b3261e',
  'color-scheme': 'light',
};
const DARK: typeof LIGHT = {
  ...FONTS,
  '--te-bg': '#1e2126', '--te-sunk': '#17191d', '--te-sunk-2': '#101215',
  '--te-line': '#32363d', '--te-line-strong': '#4d535c',
  '--te-text': '#eceef1', '--te-text-2': '#c3c8d0', '--te-muted': '#9aa2ae',
  '--te-accent': '#7aa7ff', '--te-accent-soft': '#253452', '--te-on-accent': '#0b1220',
  '--te-changed': '#ff9d6c', '--te-warn': '#f0b35a', '--te-error': '#ff8a80',
  'color-scheme': 'dark',
};

/** The custom properties of the look, for the `style` of a surface of the editor. */
export const editorLook = (dark: boolean): Record<string, string> => (dark ? DARK : LIGHT);
