/**
 * Fonts for the experimental compact presentation only.
 * Kept separate so loading the legacy font entry cannot silently change its
 * synthesized Inter weights. Code continues to use the existing monospace role.
 */
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';

// Only CSS side effects: `export {}` makes the declaration a module, which the rolled-up types need.
export {};
