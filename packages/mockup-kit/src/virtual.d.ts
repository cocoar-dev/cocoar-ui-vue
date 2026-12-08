declare module 'virtual:cocoar-mockup' {
  import type { ViteHotContext } from 'vite/types/hot.js';

  /** The name of the theme, as the plugin was given it. */
  export const name: string;
  /** The saved theme, or null where there is none yet or it cannot be read. */
  export const theme: Record<string, unknown> | null;
  /** Why the saved theme cannot be used, or null. */
  export const problem: string | null;
  /** The saved checkpoints of the Theme Editor, and why their file cannot be used when it cannot. */
  export const checkpoints: import('./protocol').MockupCheckpointsFile;
  /** The socket to the dev server; undefined in a static build. */
  export const hot: ViteHotContext | undefined;
}
