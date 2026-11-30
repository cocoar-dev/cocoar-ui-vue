/**
 * Cocoar Design System — Self-hosted fonts
 *
 * Imports Poppins (body/UI), Inter (display titles), and Cascadia Code (code)
 * with the weights used by the design system. Import this file once in your
 * app entry point:
 *
 *   import '@cocoar/vue-ui/fonts'
 *   import '@cocoar/vue-ui/styles'
 */

// Poppins — body, headings, UI elements (weights: 400, 500, 600, 700)
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';

// Inter — display titles (weights: 400, 700)
import '@fontsource/inter/400.css';
import '@fontsource/inter/700.css';

// Cascadia Code — code blocks, script editor (weights: 400, 600, 700)
// Ligatures are built in (`!=`, `=>`, `&&` etc. render as combined glyphs).
import '@fontsource/cascadia-code/400.css';
import '@fontsource/cascadia-code/600.css';
import '@fontsource/cascadia-code/700.css';

// Only CSS side effects: `export {}` makes the declaration a module, which the rolled-up types need.
export {};
