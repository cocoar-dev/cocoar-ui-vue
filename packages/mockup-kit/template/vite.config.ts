import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { cocoarMockup } from '@cocoar/vue-mockup-kit/vite';

export default defineConfig({
  // `name` is the theme: the editor's changes are saved to theme.json and coar-theme--mockup.css.
  plugins: [vue(), cocoarMockup({ name: 'mockup' })],
  resolve: { dedupe: ['vue'] },
});
