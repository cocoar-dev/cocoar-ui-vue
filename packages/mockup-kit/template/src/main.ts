import '@cocoar/vue-ui/fonts';
import '@cocoar/vue-ui/styles';
import '@cocoar/vue-mockup-kit/styles';
import { createMockup } from '@cocoar/vue-mockup-kit';

// Every component under src/screens/ is a screen of the mockup, named after its file.
createMockup({
  title: 'Mockup',
  screens: import.meta.glob('./screens/*.vue', { eager: true }),
}).mount('#app');
