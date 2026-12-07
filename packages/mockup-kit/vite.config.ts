import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [
    vue(),
    dts({
      tsconfigPath: './tsconfig.json',
      rollupTypes: true,
      exclude: ['**/*.test.ts'],
    }),
  ],
  resolve: {
    conditions: ['source'],
  },
  build: {
    lib: {
      entry: {
        // The shell, for the browser.
        index: resolve(__dirname, 'src/index.ts'),
        // The plugin, for the Vite config (Node).
        vite: resolve(__dirname, 'src/vite.ts'),
        // The Model Context Protocol server of `cocoar-mockup mcp` (Node).
        mcp: resolve(__dirname, 'src/mcp.ts'),
      },
      formats: ['es'],
      cssFileName: 'index',
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rollupOptions: {
      // `virtual:cocoar-mockup` is served by the plugin in the app that uses the kit.
      external: ['vue', 'vite', /^@cocoar\//, /^node:/, /^virtual:/],
    },
  },
  test: {
    environment: 'node',
  },
});
