declare module 'virtual:cocoar-mockup' {
  import type { ViteHotContext } from 'vite/types/hot.js';

  /** The name of the theme, as the plugin was given it. */
  export const name: string;
  /** The saved theme, or null where there is none yet or it cannot be read. */
  export const theme: Record<string, unknown> | null;
  /** Why the saved theme cannot be used, or null. */
  export const problem: string | null;
  /** The socket to the dev server; undefined in a static build. */
  export const hot: ViteHotContext | undefined;
}
