import { createApp, h, type App, type Component } from 'vue';
import { CoarOverlayPlugin } from '@cocoar/vue-ui';
import CoarMockupShell from './CoarMockupShell.vue';

export { CoarMockupShell };
export type { MockupDevice, MockupPresentation, MockupTheme } from './protocol';

export interface CreateMockupOptions {
  /** `import.meta.glob('./screens/*.vue', { eager: true })`, or components by name. */
  screens: Record<string, Component | { default: Component }>;
  title?: string;
}

/**
 * A mockup as an app: the shell with the given screens, the Theme Editor and the overlays
 * of the library. Mount it, or add what the screens need first (`app.use(...)`).
 */
export function createMockup(options: CreateMockupOptions): App {
  return createApp({ render: () => h(CoarMockupShell, { screens: options.screens, title: options.title }) })
    .use(CoarOverlayPlugin);
}
