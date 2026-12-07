export interface ThemeChange {
  /** Where in the theme, such as `controls.accent`. */
  path: string;
  /** The value of the proposal; undefined where it had none. */
  proposed?: unknown;
  /** The value now; undefined where it is gone. */
  now?: unknown;
}

/** A difference by its keys, to carry it over to another theme. */
export interface ThemeDelta {
  keys: string[];
  before?: unknown;
  after?: unknown;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
/** A group that is empty or not there holds no value. */
const empty = (value: unknown) => value === undefined || (isObject(value) && Object.keys(value).length === 0);

/** What differs between two themes, one entry per value. */
export function themeDelta(before: unknown, after: unknown, keys: string[] = []): ThemeDelta[] {
  if (empty(before) && empty(after)) return [];
  if (isObject(before) || isObject(after)) {
    // A group against a plain value: the value is one entry, the group below it the others.
    const plain: ThemeDelta[] = [];
    if (!isObject(before) && before !== undefined) plain.push({ keys, before });
    if (!isObject(after) && after !== undefined) plain.push({ keys, after });
    const from = isObject(before) ? before : {};
    const to = isObject(after) ? after : {};
    return [
      ...plain,
      ...[...new Set([...Object.keys(from), ...Object.keys(to)])].sort()
        .flatMap((key) => themeDelta(from[key], to[key], [...keys, key])),
    ];
  }
  if (JSON.stringify(before) === JSON.stringify(after)) return [];
  return [{ keys, ...(before !== undefined ? { before } : {}), ...(after !== undefined ? { after } : {}) }];
}

/** What differs between a proposed theme and the theme now, as an agent reads it. */
export function themeChanges(proposed: unknown, now: unknown): ThemeChange[] {
  return themeDelta(proposed, now).map(({ keys, before, after }) => ({
    path: keys.join('.'),
    ...(before !== undefined ? { proposed: before } : {}),
    ...(after !== undefined ? { now: after } : {}),
  }));
}

/** Carries differences over to another theme: each place gets its new value, or loses its old one. */
export function applyDelta<T>(theme: T, delta: ThemeDelta[]): T {
  const result: unknown = JSON.parse(JSON.stringify(theme ?? {}));
  for (const { keys, after } of delta) {
    if (keys.length === 0) continue;
    let at = result as Record<string, unknown>;
    for (const key of keys.slice(0, -1)) {
      if (!isObject(at[key])) at[key] = {};
      at = at[key] as Record<string, unknown>;
    }
    const last = keys.at(-1)!;
    if (after !== undefined) at[last] = after;
    else if (!isObject(at[last])) delete at[last];
  }
  return result as T;
}
