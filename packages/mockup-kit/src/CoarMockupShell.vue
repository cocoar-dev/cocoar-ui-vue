<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, type Component } from 'vue';
import { CoarOverlayHost } from '@cocoar/vue-ui';
import CoarThemeEditor, { useThemeEditorController } from '@cocoar/vue-ui/theme-editor';
import { connectMockup } from './client';
import type { MockupDevice, MockupPresentation } from './protocol';

const props = withDefaults(defineProps<{
  /**
   * The screens of the mockup: `import.meta.glob('./screens/*.vue', { eager: true })`, or
   * components by name. A file name becomes the name of its screen.
   */
  screens: Record<string, Component | { default: Component }>;
  title?: string;
  /**
   * The shell is the whole app: it mounts the Theme Editor and the overlay host, and keeps
   * the screen and the device in the address (`#/<screen>?device=phone`). Turn it off inside
   * an app that has an editor, overlays and a router of its own.
   */
  standalone?: boolean;
}>(), {
  title: 'Mockup',
  standalone: true,
});

const DEVICES: { id: MockupDevice; label: string; width: number | null }[] = [
  { id: 'desktop', label: 'Desktop', width: null },
  { id: 'tablet', label: 'Tablet', width: 820 },
  { id: 'phone', label: 'Phone', width: 390 },
];

const editor = useThemeEditorController();

const byName = computed(() => {
  const entries = Object.entries(props.screens).map(([key, value]): [string, Component] => [
    key.replace(/^.*\//, '').replace(/\.vue$/, ''),
    (value as { default?: Component }).default ?? (value as Component),
  ]);
  return new Map(entries.sort(([a], [b]) => a.localeCompare(b)));
});
const names = computed(() => [...byName.value.keys()]);

const screen = ref('');
const device = ref<MockupDevice>('desktop');
const scheme = ref<'light' | 'dark'>('light');
const notice = ref<string | null>(null);

// `#/<screen>?device=phone`: a reload and a shared link show the same thing.
function readHash() {
  const [path, query = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  const name = decodeURIComponent(path);
  screen.value = byName.value.has(name) ? name : names.value[0] ?? '';
  const wanted = new URLSearchParams(query).get('device') as MockupDevice | null;
  device.value = DEVICES.some((entry) => entry.id === wanted) ? wanted! : 'desktop';
}
function writeHash() {
  if (!props.standalone) return;
  const query = device.value === 'desktop' ? '' : `?device=${device.value}`;
  const hash = `#/${encodeURIComponent(screen.value)}${query}`;
  if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
}

function presentation(): MockupPresentation {
  return { screen: screen.value, device: device.value, scheme: scheme.value };
}

function present(change: Partial<MockupPresentation>) {
  if (change.screen !== undefined && !byName.value.has(change.screen)) {
    throw new Error(`No screen "${change.screen}"; there is ${names.value.join(', ') || 'none'}.`);
  }
  if (change.device !== undefined && !DEVICES.some((entry) => entry.id === change.device)) {
    throw new Error(`No device "${change.device}"; there is ${DEVICES.map((entry) => entry.id).join(', ')}.`);
  }
  if (change.scheme !== undefined && change.scheme !== 'light' && change.scheme !== 'dark') {
    throw new Error('The scheme is light or dark.');
  }
  if (change.scheme !== undefined && change.scheme !== scheme.value) {
    editor.setScheme(change.scheme);
    scheme.value = change.scheme;
  }
  if (change.screen !== undefined) screen.value = change.screen;
  if (change.device !== undefined) device.value = change.device;
  writeHash();
}

const frame = computed(() => DEVICES.find((entry) => entry.id === device.value)!);
const current = computed(() => byName.value.get(screen.value));

/** A switch of the bar: what cannot be shown is said, not thrown. */
function choose(change: Partial<MockupPresentation>) {
  try {
    present(change);
  } catch (cause) {
    notice.value = cause instanceof Error ? cause.message : String(cause);
  }
}

const connection = shallowRef<{ stop(): void } | null>(null);
let stopScheme: (() => void) | undefined;
let unmounted = false;

onMounted(async () => {
  if (props.standalone) {
    readHash();
    writeHash();
    window.addEventListener('hashchange', readHash);
  } else {
    screen.value = names.value[0] ?? '';
  }
  // The scheme is the editor's: its own switch and this one show the same.
  stopScheme = editor.onChange(({ state }) => { scheme.value = state.scheme; });
  const connected = await connectMockup({
    screens: () => names.value, presentation, present,
    notice: (message) => { notice.value = message; },
  });
  // The shell may be gone before the editor was there to connect to.
  if (unmounted) return connected.stop();
  connection.value = connected;
  scheme.value = editor.getState().scheme;
});

onBeforeUnmount(() => {
  unmounted = true;
  window.removeEventListener('hashchange', readHash);
  stopScheme?.();
  connection.value?.stop();
});
</script>

<template>
  <div class="cmk-shell">
    <header class="cmk-bar">
      <strong class="cmk-title">{{ title }}</strong>
      <label class="cmk-field">
        <span>Screen</span>
        <select :value="screen" aria-label="Screen" @change="choose({ screen: ($event.target as HTMLSelectElement).value })">
          <option v-for="name in names" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <div class="cmk-group" role="group" aria-label="Device">
        <button
          v-for="entry in DEVICES" :key="entry.id" type="button"
          :aria-pressed="device === entry.id" @click="choose({ device: entry.id })"
        >{{ entry.label }}</button>
      </div>
      <div class="cmk-group" role="group" aria-label="Scheme">
        <button type="button" :aria-pressed="scheme === 'light'" @click="choose({ scheme: 'light' })">Light</button>
        <button type="button" :aria-pressed="scheme === 'dark'" @click="choose({ scheme: 'dark' })">Dark</button>
      </div>
    </header>
    <p v-if="notice" class="cmk-notice" role="alert">{{ notice }}</p>

    <main class="cmk-stage" :class="`cmk-stage--${device}`">
      <!-- A phone is the mobile presentation of the library; tablet and desktop are its default. -->
      <div
        class="cmk-frame" :class="{ 'coar-mobile': device === 'phone' }"
        :style="frame.width ? { width: `${frame.width}px` } : undefined"
        data-mockup-frame
      >
        <component :is="current" v-if="current" />
        <p v-else class="cmk-empty">No screen yet. Add a component under <code>src/screens/</code>.</p>
      </div>
    </main>

    <template v-if="standalone">
      <CoarOverlayHost />
      <CoarThemeEditor />
    </template>
  </div>
</template>

<style scoped>
/* The bar is a tool around the design, not a part of it: it keeps its own plain look
   whatever theme the screens show. */
.cmk-shell { display: flex; flex-direction: column; min-height: 100vh; }
.cmk-bar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 12px;
  padding: 8px 16px; background: #1f2430; color: #f4f5f7;
  font: 13px/1.4 ui-sans-serif, system-ui, sans-serif;
}
.cmk-title { margin-right: auto; font-weight: 600; }
.cmk-field { display: inline-flex; align-items: center; gap: 6px; }
.cmk-field select, .cmk-group button {
  height: 28px; padding: 0 10px; border: 1px solid #4a5163; background: #2b3140; color: inherit;
  font: inherit; cursor: pointer;
}
.cmk-field select { border-radius: 4px; }
.cmk-group { display: inline-flex; }
.cmk-group button + button { border-left: none; }
.cmk-group button:first-child { border-radius: 4px 0 0 4px; }
.cmk-group button:last-child { border-radius: 0 4px 4px 0; }
.cmk-group button[aria-pressed='true'] { background: #f4f5f7; color: #1f2430; border-color: #f4f5f7; }
.cmk-field select:focus-visible, .cmk-group button:focus-visible { outline: 2px solid #8ab4ff; outline-offset: 1px; }
.cmk-notice { margin: 0; padding: 8px 16px; background: #5c1f1f; color: #ffe3e3; font: 13px/1.4 ui-sans-serif, system-ui, sans-serif; }

.cmk-stage { flex: 1; min-width: 0; display: flex; justify-content: center; }
.cmk-stage--tablet, .cmk-stage--phone { padding: 24px 16px; background: #d9dce3; }
.cmk-frame { width: 100%; min-width: 0; background: var(--coar-background-neutral-primary, #fff); color: var(--coar-text-neutral-primary, #444); }
.cmk-stage--tablet .cmk-frame, .cmk-stage--phone .cmk-frame {
  max-width: 100%; min-height: 600px; overflow: auto;
  border: 1px solid #b6bbc7; border-radius: 12px; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
}
.cmk-empty { padding: 24px; }
</style>
