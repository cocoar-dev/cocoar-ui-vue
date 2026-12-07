import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';
import { defineConfig, type Plugin } from 'vite';
import dts from 'vite-plugin-dts';

/**
 * The styles of the Theme Editor travel with its own entry, not with `dist/index.css`: an app
 * that never imports `@cocoar/vue-ui/theme-editor` carries none of them. The entry adds them
 * to the document when it is imported, as the editor does with the theme it previews.
 */
function themeEditorStyles(): Plugin {
  const ENTRY = 'theme-editor.js';
  const styles = new Map<string, string>();
  return {
    name: 'cocoar:theme-editor-styles',
    apply: 'build',
    // After the Vue plugin scoped a style block and before Vite collects it for the stylesheet.
    transform(code, id) {
      if (!/\/components\/theme-editor\/[^?]+\.vue\?.*\btype=style\b/.test(id)) return null;
      styles.set(id, code);
      return { code: '', map: null };
    },
    generateBundle(_options, bundle) {
      const entry = bundle[ENTRY];
      const sheet = bundle['index.css'];
      if (entry?.type !== 'chunk' || styles.size === 0) {
        this.error(`themeEditorStyles: no ${ENTRY} chunk or no style of the editor was found.`);
      }
      if (sheet?.type === 'asset' && /\.te-(panel|fab)\b/.test(String(sheet.source))) {
        this.error('themeEditorStyles: dist/index.css still holds styles of the Theme Editor.');
      }
      const css = [...styles.values()].join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '');
      entry.code = [
        `if (typeof document !== 'undefined' && !document.getElementById('coar-theme-editor-styles')) {`,
        `  const style = document.createElement('style');`,
        `  style.id = 'coar-theme-editor-styles';`,
        `  style.textContent = ${JSON.stringify(css)};`,
        `  document.head.appendChild(style);`,
        `}`,
        entry.code,
      ].join('\n');
    },
  };
}

export default defineConfig({
  plugins: [
    vue(),
    themeEditorStyles(),
    dts({
      tsconfigPath: './tsconfig.json',
      rollupTypes: true,
      exclude: ['**/*.stories.ts', '**/*.test.ts'],
    }),
  ],
  resolve: {
    conditions: ['source'],
  },
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        fonts: resolve(__dirname, 'src/fonts.ts'),
        'theme-editor': resolve(__dirname, 'src/theme-editor.ts'),
        'compact-fonts': resolve(__dirname, 'src/compact-fonts.ts'),
        'onest-fonts': resolve(__dirname, 'src/onest-fonts.ts'),
      },
      formats: ['es'],
      cssFileName: 'index',
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rollupOptions: {
      external: [
        'vue',
        '@cocoar/vue-localization',
        '@cocoar/vue-fragment-parser',
        '@js-temporal/polyfill',
        '@maskito/core',
        '@maskito/kit',
        '@maskito/vue',
        'prismjs',
        /^@fontsource\//,
      ],
      output: {
        globals: {
          vue: 'Vue',
          '@cocoar/vue-localization': 'CocoarVueLocalization',
          '@cocoar/vue-fragment-parser': 'CocoarVueFragmentParser',
        },
      },
    },
  },
  test: {
    environment: 'happy-dom',
    globals: true,
  },
});
