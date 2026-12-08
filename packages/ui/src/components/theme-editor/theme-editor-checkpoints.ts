import { shallowRef, type Ref } from 'vue';

/** Who set a checkpoint: a person in the panel, a tool through the controller, or the app by itself. */
export type CoarThemeCheckpointAuthor = 'user' | 'agent' | 'auto';

/** A named state of the theme to return to. */
export interface CoarThemeCheckpoint<Theme = Record<string, unknown>> {
  id: string;
  name: string;
  /** When it was set, as an ISO date. */
  createdAt: string;
  by: CoarThemeCheckpointAuthor;
  /** The state of the editor without the scheme it showed. */
  theme: Theme;
}

/** Where checkpoints are kept between visits. The editor uses the browser's local storage unless told otherwise. */
export interface CoarThemeCheckpointStore {
  load(): CoarThemeCheckpoint[];
  save(checkpoints: CoarThemeCheckpoint[]): void;
}

const AUTHORS: CoarThemeCheckpointAuthor[] = ['user', 'agent', 'auto'];
const STORAGE_KEY = 'coar-theme-editor:checkpoints';
const MAX_NAME = 80;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A checkpoint as it must be to be kept; what a file or a storage holds may be anything. */
export function isCheckpoint(value: unknown): value is CoarThemeCheckpoint {
  return isObject(value)
    && typeof value.id === 'string' && value.id !== ''
    && typeof value.name === 'string' && value.name.trim() !== '' && value.name.length <= MAX_NAME
    && typeof value.createdAt === 'string' && !Number.isNaN(Date.parse(value.createdAt))
    && AUTHORS.includes(value.by as CoarThemeCheckpointAuthor)
    && isObject(value.theme);
}

/** The same theme gives the same text, whatever the order of its keys. */
export function themeText(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(themeText).join(',')}]`;
  if (isObject(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${themeText(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

const localStore: CoarThemeCheckpointStore = {
  load() {
    try {
      const kept: unknown = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? '[]');
      return Array.isArray(kept) ? kept.filter(isCheckpoint) : [];
    } catch {
      // No storage, or something else under the key: there are no checkpoints.
      return [];
    }
  },
  save(checkpoints) {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(checkpoints));
    } catch {
      // A full or forbidden storage: the checkpoints live as long as the page.
    }
  },
};

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** The checkpoints of the editor of this page, newest first. Frozen: they change only through the functions here. */
const items = shallowRef<CoarThemeCheckpoint[]>([]);
let store: CoarThemeCheckpointStore | null = localStore;
let loaded = false;
const listeners = new Set<(checkpoints: CoarThemeCheckpoint[]) => void>();

let watching = false;

function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    for (const part of Object.values(value)) frozen(part);
    Object.freeze(value);
  }
  return value;
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  items.value = frozen(store?.load().filter(isCheckpoint) ?? []);
  // Another tab of the same site changed the list: this one shows it too.
  if (!watching && typeof globalThis.addEventListener === 'function') {
    watching = true;
    globalThis.addEventListener('storage', (event) => {
      if ((event as StorageEvent).key === STORAGE_KEY && store === localStore) show(localStore.load());
    });
  }
}

/** The list as it is kept now: somebody else may have written since it was read. */
function kept(): CoarThemeCheckpoint[] {
  ensureLoaded();
  if (store) items.value = frozen(store.load().filter(isCheckpoint));
  return items.value;
}

function show(next: CoarThemeCheckpoint[]) {
  items.value = frozen(next);
  const copy = checkpointList();
  for (const listener of [...listeners]) listener(copy);
}

function update(next: CoarThemeCheckpoint[]) {
  show(next);
  store?.save(next);
}

/** The reactive list, for the panel. */
export function checkpointItems(): Readonly<Ref<readonly CoarThemeCheckpoint[]>> {
  ensureLoaded();
  return items;
}

export function checkpointList(): CoarThemeCheckpoint[] {
  ensureLoaded();
  return JSON.parse(JSON.stringify(items.value));
}

export function findCheckpoint(id: string): CoarThemeCheckpoint | undefined {
  ensureLoaded();
  return items.value.find((checkpoint) => checkpoint.id === id);
}

/** A name as it is kept, or the reason it cannot be one. */
export function checkpointName(name: string | undefined): string {
  ensureLoaded();
  if (name === undefined || name.trim() === '') {
    // The next free number, so two unnamed checkpoints can be told apart.
    const used = new Set(items.value.map((checkpoint) => checkpoint.name));
    let number = items.value.length + 1;
    while (used.has(`Checkpoint ${number}`)) number += 1;
    return `Checkpoint ${number}`;
  }
  const trimmed = name.trim();
  if (trimmed.length > MAX_NAME) throw new Error(`A checkpoint name has at most ${MAX_NAME} characters.`);
  return trimmed;
}

export function addCheckpoint(theme: Record<string, unknown>, name: string | undefined, by: CoarThemeCheckpointAuthor): CoarThemeCheckpoint {
  if (!AUTHORS.includes(by)) throw new Error(`A checkpoint is set by one of ${AUTHORS.join(', ')}.`);
  const checkpoint: CoarThemeCheckpoint = {
    id: newId(), name: checkpointName(name), createdAt: new Date().toISOString(), by,
    theme: JSON.parse(JSON.stringify(theme)),
  };
  update([checkpoint, ...kept()]);
  return JSON.parse(JSON.stringify(checkpoint));
}

export function renameCheckpoint(id: string, name: string) {
  if (!findCheckpoint(id)) throw new Error(`There is no checkpoint "${id}".`);
  if (name.trim() === '') throw new Error('A checkpoint needs a name.');
  const next = checkpointName(name);
  update(kept().map((checkpoint) => (checkpoint.id === id ? { ...checkpoint, name: next } : checkpoint)));
}

export function removeCheckpoint(id: string) {
  if (!findCheckpoint(id)) throw new Error(`There is no checkpoint "${id}".`);
  update(kept().filter((checkpoint) => checkpoint.id !== id));
}

/** Takes a whole list, such as one read from a file. Entries that are no checkpoints make it fail as a whole. */
export function replaceCheckpoints(checkpoints: unknown) {
  if (!Array.isArray(checkpoints)) throw new Error('Checkpoints are a list.');
  const bad = checkpoints.findIndex((checkpoint) => !isCheckpoint(checkpoint));
  if (bad >= 0) throw new Error(`Entry ${bad} is not a checkpoint: it needs id, name, createdAt, by and theme.`);
  const ids = new Set(checkpoints.map((checkpoint: CoarThemeCheckpoint) => checkpoint.id));
  if (ids.size !== checkpoints.length) throw new Error('Two checkpoints have the same id.');
  loaded = true;
  update(JSON.parse(JSON.stringify(checkpoints)));
}

/** Keeps the checkpoints somewhere else, and reads what is there. null: only as long as the page lives. */
export function useCheckpointStore(next: CoarThemeCheckpointStore | null) {
  // Read first: a store that cannot be read leaves the list and its place as they were.
  const list = next?.load().filter(isCheckpoint) ?? [];
  store = next;
  loaded = true;
  show(list);
}

export function onCheckpointsChange(listener: (checkpoints: CoarThemeCheckpoint[]) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** For tests: the state of a page that was never opened. */
export function resetCheckpointsForTests() {
  store = localStore;
  loaded = false;
  items.value = [];
  listeners.clear();
}
