import type {
  ElementNode,
  ElementProps,
  FieldValidation,
  NodeStyle,
  PageNode,
  PageRootNode,
  ResponsiveNodeStyles,
  PropertyBinding,
  VisibleWhen,
} from './schema'

export const DEFAULT_PAGE_CODE = `definePage({
  state: {},

  compute({ elements, fields, form, state, context, resources, viewport }) {
    // Configure existing elements here. Structure stays in the visual builder.
  },

  actions: {},
})`

export const DEFAULT_PAGE_STATE_CODE = `definePageState({ // @locked @slot:state
  counter: 0,
}) // @locked`

export const DEFAULT_PAGE_ROOT_CODE = `definePageRoot({ // @locked
  compute(page, runtime) { // @locked
    // Properties Panel values // @locked @quick:start
    // Custom code (overrides values above) // @locked @quick:end @slot:compute
    // Configure the existing page root. Structure stays in the visual builder.
  }, // @locked
}) // @locked`

export const DEFAULT_ELEMENT_CODE = `defineElement({ // @locked
  compute(element, page) { // @locked
    // Properties Panel values // @locked @quick:start
    // Custom code (overrides values above) // @locked @quick:end @slot:compute
    // Configure this element. Page inputs live on page.*.
  }, // @locked
  actions: { // @locked
    async click(element, page, action) { // @locked @slot:click

    }, // @locked
  }, // @locked
}) // @locked`

export const elementBindingId = (nodeId: string) => `element-binding:${nodeId}`
export const pageRootBindingId = (nodeId: string) => `page-root-binding:${nodeId}`
export const elementActionDefinitionId = (nodeId: string) => `element-action:${nodeId}`
export const elementClickActionId = (nodeId: string) => `__element:${nodeId}:click`

export interface PageCodeElementDraft {
  /** Informational only. Runtime application never trusts these fields. */
  readonly id: string
  readonly type: string
  readonly name: string
  props: ElementProps
  style: NodeStyle
  responsive: ResponsiveNodeStyles
  validation: FieldValidation | null
  visibleWhen: VisibleWhen | null
  bindings: Record<string, PropertyBinding>
  defaultValue?: unknown
  enterSubmits?: boolean
}

export interface PageCodeDraftSet {
  elements: Record<string, PageCodeElementDraft>
  /** Stable mapping retained outside the sandbox; authored code cannot change it. */
  nodeIds: Record<string, string>
}

export interface PageCodeRuntimeValues {
  nodes: Readonly<Record<string, Partial<PageCodeElementDraft>>>
  state: Readonly<Record<string, unknown>>
  actionIds: readonly string[]
}

export interface PageCodeRuntimeInput {
  kind: 'compute' | 'action'
  elements: Record<string, PageCodeElementDraft>
  state?: Record<string, unknown>
  fields: Record<string, unknown>
  form: {
    valid: boolean
    dirty: boolean
    validating: boolean
    submitting: boolean
  }
  context?: Record<string, unknown>
  resources?: Record<string, unknown>
  viewport?: { width: number; breakpoint: string }
  locale?: string
  actionId?: string
  payload?: Record<string, unknown>
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor'])

function cloneJsonValue<T>(value: T): T {
  if (value === undefined || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((entry) => cloneJsonValue(entry)) as T
  const result: Record<string, unknown> = Object.create(null)
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!FORBIDDEN_KEYS.has(key)) result[key] = cloneJsonValue(entry)
  }
  return result as T
}

function identifierAlias(value: string): string {
  const words = value.split(/[^A-Za-z0-9_$]+/).filter(Boolean)
  const joined = words.map((word, index) => index === 0
    ? word
    : `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`).join('') || 'element'
  const safe = joined.replace(/^[^A-Za-z_$]/, (match) => `_${match}`)
  return /^(?:await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|false|finally|for|function|if|import|in|instanceof|let|new|null|return|static|super|switch|this|throw|true|try|typeof|var|void|while|with|yield)$/.test(safe)
    ? `_${safe}`
    : safe
}

function matchingBrace(source: string, openIndex: number): number {
  let depth = 0
  let quote: "'" | '"' | '`' | null = null
  let escaped = false
  let lineComment = false
  let blockComment = false
  for (let index = openIndex; index < source.length; index++) {
    const current = source[index]
    const next = source[index + 1]
    if (lineComment) {
      if (current === '\n') lineComment = false
      continue
    }
    if (blockComment) {
      if (current === '*' && next === '/') { blockComment = false; index++ }
      continue
    }
    if (quote) {
      if (escaped) { escaped = false; continue }
      if (current === '\\') { escaped = true; continue }
      if (current === quote) quote = null
      continue
    }
    if (current === '/' && next === '/') { lineComment = true; index++; continue }
    if (current === '/' && next === '*') { blockComment = true; index++; continue }
    if (current === "'" || current === '"' || current === '`') { quote = current; continue }
    if (current === '{') depth++
    else if (current === '}' && --depth === 0) return index
  }
  return -1
}

function normalizeBody(body: string, indentation: string): string {
  const lines = body.replace(/\r\n/g, '\n').split('\n')
  while (lines.length && !lines[0].trim()) lines.shift()
  while (lines.length && !lines.at(-1)?.trim()) lines.pop()
  const nonEmpty = lines.filter((line) => line.trim())
  const common = nonEmpty.length
    ? Math.min(...nonEmpty.map((line) => line.match(/^\s*/)?.[0].length ?? 0))
    : 0
  return lines.map((line) => `${indentation}${line.slice(common)}`).join('\n')
}

function methodBody(source: string, method: string): string {
  const match = new RegExp(`\\b(?:async\\s+)?${method}\\s*\\([^)]*\\)\\s*\\{`).exec(source)
  if (!match) return ''
  const open = source.indexOf('{', match.index + match[0].lastIndexOf('{'))
  const close = matchingBrace(source, open)
  return close < 0 ? '' : source.slice(open + 1, close)
}

function namedSlot(source: string, name: string): string | undefined {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const start = lines.findIndex((line) =>
    !parseQuickLine(line) && new RegExp(`//\\s*@locked\\b[^\\n]*?@slot:${name}\\b`).test(line))
  if (start < 0) return undefined
  let end = start + 1
  while (end < lines.length && !/\/\/\s*@locked\b/.test(lines[end])) end++
  return lines.slice(start + 1, end).join('\n')
}

const QUICK_PROPERTY_PATH = /^(props|style|validation)\.([A-Za-z_$][\w$]*)$/

function quickPropertyMetadata(path: string, value: unknown): string {
  const serialized = JSON.stringify(value)
  if (serialized === undefined) throw new TypeError(`Quick Property "${path}" must be JSON-safe.`)
  return `@quick:${encodeURIComponent(path)} @value:${encodeURIComponent(serialized)}`
}

/**
 * `receiver` is the compute slot's draft parameter: `element` for element code,
 * `page` for page root code. Both expose the same `style` draft.
 */
function quickPropertyLine(path: string, value: unknown, receiver: 'element' | 'page' = 'element'): string {
  return `    ${quickAssignment(path, value, receiver, JSON.stringify)} // @locked ${quickPropertyMetadata(path, value)}`
}

/** `literal` writes a JSON-safe value as JavaScript. */
function quickAssignment(
  path: string,
  value: unknown,
  receiver: 'element' | 'page',
  literal: (value: unknown) => string,
): string {
  const match = QUICK_PROPERTY_PATH.exec(path)
  if (!match) throw new TypeError(`Unsupported Quick Property path "${path}".`)
  const [, root, property] = match
  if (JSON.stringify(value) === undefined) throw new TypeError(`Quick Property "${path}" must be JSON-safe.`)
  const candidate = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
  const expression = candidate?.source === 'translation' && typeof candidate.key === 'string'
    ? `i18n.text(${literal(candidate.key)}, ${candidate.params === undefined ? 'undefined' : literal(candidate.params)}, ${candidate.fallback === undefined ? 'undefined' : literal(candidate.fallback)})`
    : literal(value)
  if (receiver === 'page' && root !== 'style') {
    throw new TypeError(`Page Root Quick Properties support style.* only, got "${path}".`)
  }
  return root === 'validation'
    ? `element.validation = { ...(element.validation || {}), ${property}: ${expression} };`
    : `${receiver}.${root}.${property} = ${expression};`
}

/**
 * The sandbox refuses source in which `import` or `eval` might be called or an
 * HTML comment might start, without telling code from text. A text set in the
 * panel ("Start the import.") is data, so spell these sequences as escapes.
 */
const sandboxLiteral = (value: unknown): string => JSON.stringify(value).replace(
  /import|eval|<!--|-->/g,
  (match) => `\\u${match.charCodeAt(0).toString(16).padStart(4, '0')}${match.slice(1)}`,
)

/** Authored code as the sandbox gets it: the panel's lines rebuilt from their data, without comments. */
function sandboxSource(source: string, receiver: 'element' | 'page'): string {
  return source.replace(/\r\n/g, '\n').split('\n').map((line) => {
    const entry = parseQuickLine(line)
    return entry ? `    ${quickAssignment(entry.path, entry.value, receiver, sandboxLiteral)}` : line
  }).join('\n')
}

/**
 * The panel value a line of code carries. The marker ends the line: the text of
 * a value stands before it and may look like one ("see @quick:props.action").
 */
function parseQuickLine(line: string): { path: string; value: unknown } | undefined {
  const match = /\/\/\s*@locked\s+@quick:(\S+)\s+@value:(\S+)\s*$/.exec(line)
  if (!match) return undefined
  try {
    const path = decodeURIComponent(match[1])
    return QUICK_PROPERTY_PATH.test(path)
      ? { path, value: JSON.parse(decodeURIComponent(match[2])) as unknown }
      : undefined
  } catch {
    // Damaged metadata. Constrained Mode still protects the executable line.
    return undefined
  }
}

/** Whether a line is the given boundary of the panel's block, not a value that mentions it. */
function isQuickBoundary(line: string, boundary: 'start' | 'end'): boolean {
  return !parseQuickLine(line) && new RegExp(`//\\s*@locked\\s+@quick:${boundary}\\b`).test(line)
}

function quickPropertyLines(source: string): string[] {
  return source.replace(/\r\n/g, '\n').split('\n').filter((line) => parseQuickLine(line))
}

/**
 * Reads only deterministic Properties-Panel assignments, never arbitrary
 * customer code. The metadata format is identical for element and page root
 * code, so this serves both.
 */
export function readElementQuickProperties(source?: string): Record<string, unknown> {
  const values: Record<string, unknown> = Object.create(null)
  for (const line of (source ?? '').split('\n')) {
    const entry = parseQuickLine(line)
    if (entry) values[entry.path] = entry.value
  }
  return values
}

function setQuickProperty(
  constrained: string,
  path: string,
  value: unknown,
  receiver: 'element' | 'page',
  label: string,
): string {
  if (!QUICK_PROPERTY_PATH.test(path)) throw new TypeError(`Unsupported Quick Property path "${path}".`)
  const lines = constrained.replace(/\r\n/g, '\n').split('\n')
  const existing = lines.findIndex((line) => parseQuickLine(line)?.path === path)
  if (existing >= 0) lines.splice(existing, 1)
  if (value !== undefined) {
    const end = lines.findIndex((line) => isQuickBoundary(line, 'end'))
    if (end < 0) throw new Error(`${label} is missing its Quick Properties boundary.`)
    lines.splice(end, 0, quickPropertyLine(path, value, receiver))
  }
  const start = lines.findIndex((line) => isQuickBoundary(line, 'start'))
  const end = lines.findIndex((line) => isQuickBoundary(line, 'end'))
  if (start >= 0 && end > start) {
    const assignments = lines.slice(start + 1, end).sort((left, right) => {
      return (parseQuickLine(left)?.path ?? '').localeCompare(parseQuickLine(right)?.path ?? '')
    })
    lines.splice(start + 1, end - start - 1, ...assignments)
  }
  return lines.join('\n')
}

/** Whether the code holds more than the frame and the values of the panel. */
export function hasCustomCode(source: string | undefined, receiver: 'element' | 'page' = 'element'): boolean {
  if (!source?.trim()) return false
  const constrained = receiver === 'page' ? constrainPageRootCode(source) : constrainElementCode(source)
  const own = constrained.replace(/\r\n/g, '\n').split('\n').filter((line) => !parseQuickLine(line)).join('\n')
  return own !== (receiver === 'page' ? DEFAULT_PAGE_ROOT_CODE : DEFAULT_ELEMENT_CODE)
}

/** Adds, replaces, or removes one machine-owned assignment without parsing custom code. */
export function setElementQuickProperty(source: string | undefined, path: string, value: unknown): string {
  return setQuickProperty(constrainElementCode(source), path, value, 'element', 'Element Code')
}

/**
 * Page-root counterpart. The root draft exposes `style` only, so `props.*` and
 * `validation.*` paths are rejected rather than silently written.
 */
export function setPageRootQuickProperty(source: string | undefined, path: string, value: unknown): string {
  return setQuickProperty(constrainPageRootCode(source), path, value, 'page', 'Page Root Code')
}

function migrateLegacyElementBody(body: string, action: boolean): string {
  let migrated = body.replace(/\bself\./g, 'element.')
  migrated = migrated
    .replace(/\belement\.state\b/g, 'page.state')
    .replace(/\belement\.fields\b/g, 'page.fields')
    .replace(/\belement\.form\b/g, 'page.form')
    .replace(/\belement\.context\b/g, 'page.context')
    .replace(/\belement\.resources\b/g, 'page.resources')
    .replace(/\belement\.viewport\b/g, 'page.viewport')
  if (action) migrated = migrated.replace(/\belement\.payload\b/g, 'action.payload')
  const candidates = [
    'state', 'fields', 'form', 'context', 'resources', 'viewport',
  ]
  const used = candidates.filter((name) => new RegExp(`\\b${name}\\b`).test(migrated))
  const declarations: string[] = []
  if (used.length > 0) declarations.push(`const { ${used.join(', ')} } = page;`)
  if (action && /\bpayload\b/.test(migrated)) declarations.push('const { payload } = action;')
  return declarations.length > 0 ? `${declarations.join('\n')}\n${migrated}` : migrated
}

function migrateElementContextAccess(body: string, action: boolean): string {
  let migrated = body
    .replace(/\belement\.state\b/g, 'page.state')
    .replace(/\belement\.fields\b/g, 'page.fields')
    .replace(/\belement\.form\b/g, 'page.form')
    .replace(/\belement\.context\b/g, 'page.context')
    .replace(/\belement\.resources\b/g, 'page.resources')
    .replace(/\belement\.viewport\b/g, 'page.viewport')
  if (action) migrated = migrated.replace(/\belement\.payload\b/g, 'action.payload')
  return migrated
}

/** Converts legacy free-form state source into the constrained persisted template. */
export function constrainPageStateCode(source?: string): string {
  const current = source?.trim() || DEFAULT_PAGE_STATE_CODE
  if (/\/\/\s*@locked\b/.test(current)) return current
  const call = current.indexOf('definePageState')
  const open = current.indexOf('{', Math.max(0, call))
  const close = open >= 0 ? matchingBrace(current, open) : -1
  const body = open >= 0 && close > open ? current.slice(open + 1, close) : ''
  return `definePageState({ // @locked @slot:state\n${normalizeBody(body, '  ')}\n}) // @locked`
}

/** Converts Page Root Code into one constrained reactive compute slot. */
export function constrainPageRootCode(source?: string): string {
  const current = source?.trim() || DEFAULT_PAGE_ROOT_CODE
  const constrained = /\/\/\s*@locked\b/.test(current)
    && /\bcompute\s*\(\s*page\s*,\s*runtime\s*\)/.test(current)
  // Sources predating the Quick Properties boundary are rebuilt so the panel
  // has somewhere to write; already-bounded sources round-trip unchanged.
  if (constrained && /@quick:start\b/.test(current) && /@quick:end\b/.test(current)) return current
  const body = constrained ? namedSlot(current, 'compute') ?? '' : methodBody(current, 'compute')
  const quick = quickPropertyLines(current).join('\n')
  return `definePageRoot({ // @locked
  compute(page, runtime) { // @locked
    // Properties Panel values // @locked @quick:start
${quick ? `${quick}\n` : ''}    // Custom code (overrides values above) // @locked @quick:end @slot:compute
${normalizeBody(body, '    ')}
  }, // @locked
}) // @locked`
}

/**
 * Converts the original free-form prototype into fixed compute/click slots.
 * Once markers exist, the source round-trips unchanged through Constrained Mode.
 */
export function constrainElementCode(source?: string): string {
  const current = source?.trim() || DEFAULT_ELEMENT_CODE
  const constrained = /\/\/\s*@locked\b/.test(current)
  if (constrained && /\bcompute\s*\(\s*element\s*,\s*page\s*\)/.test(current)
    && /\bclick\s*\(\s*element\s*,\s*page\s*,\s*action\s*\)/.test(current)
    && /@quick:start\b/.test(current) && /@quick:end\b/.test(current)) return current
  const legacySignature = /\bcompute\s*\(\s*\{/.test(current)
    || /\bclick\s*\(\s*\{/.test(current)
  const computeBody = constrained ? namedSlot(current, 'compute') ?? '' : methodBody(current, 'compute')
  const clickBody = constrained ? namedSlot(current, 'click') ?? '' : methodBody(current, 'click')
  const compute = normalizeBody(
    legacySignature
      ? migrateLegacyElementBody(computeBody, false)
      : migrateElementContextAccess(computeBody, false),
    '    ',
  )
  const click = normalizeBody(
    legacySignature
      ? migrateLegacyElementBody(clickBody, true)
      : migrateElementContextAccess(clickBody, true),
    '      ',
  )
  const quick = quickPropertyLines(current).join('\n')
  return `defineElement({ // @locked
  compute(element, page) { // @locked
    // Properties Panel values // @locked @quick:start
${quick ? `${quick}\n` : ''}    // Custom code (overrides values above) // @locked @quick:end @slot:compute
${compute}
  }, // @locked
  actions: { // @locked
    async click(element, page, action) { // @locked @slot:click
${click}
    }, // @locked
  }, // @locked
}) // @locked`
}

export function elementCodeHasClickAction(source: string): boolean {
  const slot = namedSlot(source, 'click')
  return slot === undefined
    ? /\bclick\s*\([^)]*\)\s*\{/.test(source)
    : slot.trim().length > 0
}

/** Creates mutable configuration drafts without exposing tree structure. */
export function createPageCodeDrafts(schema: PageNode): PageCodeDraftSet {
  const elements: Record<string, PageCodeElementDraft> = Object.create(null)
  const nodeIds: Record<string, string> = Object.create(null)
  const used = new Set<string>()

  const walk = (node: PageNode) => {
    const preferred = node.type === 'page'
      ? 'page'
      : ((node as ElementNode).name || identifierAlias(node.id))
    let alias = preferred
    let suffix = 2
    while (used.has(alias)) alias = `${preferred}${suffix++}`
    used.add(alias)
    nodeIds[alias] = node.id
    elements[alias] = node.type === 'page'
      ? {
          id: node.id,
          type: node.type,
          name: 'page',
          style: cloneJsonValue(node.style ?? {}),
          responsive: cloneJsonValue(node.responsive ?? {}),
          props: {},
          validation: null,
          visibleWhen: null,
          bindings: {},
          enterSubmits: !!(node as PageRootNode).enterSubmits,
        }
      : {
          id: node.id,
          type: node.type,
          name: (node as ElementNode).name ?? alias,
          props: cloneJsonValue((node as ElementNode).props ?? {}),
          style: cloneJsonValue(node.style ?? {}),
          responsive: cloneJsonValue(node.responsive ?? {}),
          validation: cloneJsonValue((node as ElementNode).validation ?? null),
          visibleWhen: cloneJsonValue((node as ElementNode).visibleWhen ?? null),
          bindings: cloneJsonValue((node as ElementNode).bindings ?? {}),
          defaultValue: cloneJsonValue((node as ElementNode).defaultValue),
        }
    if ('children' in node && Array.isArray(node.children)) node.children.forEach(walk)
  }
  walk(schema)
  return { elements, nodeIds }
}

function plainRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  return cloneJsonValue(value as Record<string, unknown>)
}

/**
 * Converts untrusted sandbox output into node-id keyed configuration patches.
 * Identity and structure are selected exclusively from the host-retained map.
 */
export function normalizePageCodeOutput(
  output: unknown,
  drafts: PageCodeDraftSet,
): PageCodeRuntimeValues {
  const record = plainRecord(output) ?? {}
  const returnedElements = plainRecord(record.elements) ?? {}
  const nodes: Record<string, Partial<PageCodeElementDraft>> = Object.create(null)
  for (const [alias, nodeId] of Object.entries(drafts.nodeIds)) {
    const candidate = plainRecord(returnedElements[alias])
    if (!candidate) continue
    const patch: Partial<PageCodeElementDraft> = {}
    const props = plainRecord(candidate.props)
    const style = plainRecord(candidate.style)
    const responsive = plainRecord(candidate.responsive)
    const bindings = plainRecord(candidate.bindings)
    if (props) patch.props = props
    if (style) patch.style = style as NodeStyle
    if (responsive) patch.responsive = responsive as ResponsiveNodeStyles
    if (bindings) patch.bindings = bindings as Record<string, PropertyBinding>
    if ('defaultValue' in candidate) patch.defaultValue = cloneJsonValue(candidate.defaultValue)
    patch.validation = candidate.validation === null
      ? null
      : (plainRecord(candidate.validation) as FieldValidation | undefined)
    patch.visibleWhen = candidate.visibleWhen === null
      ? null
      : (plainRecord(candidate.visibleWhen) as VisibleWhen | undefined)
    if (typeof candidate.enterSubmits === 'boolean') patch.enterSubmits = candidate.enterSubmits
    nodes[nodeId] = patch
  }
  const state = plainRecord(record.state) ?? {}
  const actionIds = Array.isArray(record.actionIds)
    ? record.actionIds.filter((id): id is string => typeof id === 'string')
    : []
  return { nodes, state, actionIds }
}

/**
 * What the Properties-Panel assignments of a node set, read from its code
 * instead of running it. The Worker runs the same assignments before custom
 * code, so its result only adds what custom code changes.
 */
function quickPropertyPatch(node: PageNode): Partial<PageCodeElementDraft> | undefined {
  const isPage = node.type === 'page'
  const source = isPage ? (node as PageRootNode).rootCode : (node as ElementNode).elementCode
  if (!source) return undefined
  const groups: Record<string, Record<string, unknown>> = {}
  for (const [path, value] of Object.entries(readElementQuickProperties(source))) {
    const [group, key] = path.split('.') as [string, string]
    if (FORBIDDEN_KEYS.has(key) || (isPage && group !== 'style')) continue
    groups[group] = { ...groups[group], [key]: value }
  }
  const element = node as ElementNode
  const patch: Partial<PageCodeElementDraft> = {}
  if (groups.props) patch.props = { ...element.props, ...groups.props }
  if (groups.style) patch.style = { ...node.style, ...groups.style } as NodeStyle
  if (groups.validation) patch.validation = { ...element.validation, ...groups.validation } as FieldValidation
  return Object.keys(patch).length > 0 ? patch : undefined
}

/**
 * The document as its code configures it. A node without a result from the
 * Worker (not started yet, no runtime, faulty custom code) gets its
 * Properties-Panel values. Nodes that code does not touch keep their identity.
 */
export function applyPageCodeValues(schema: PageNode, values?: PageCodeRuntimeValues): PageNode {
  const walk = (node: PageNode): PageNode => {
    const patch = values?.nodes[node.id] ?? quickPropertyPatch(node)
    let children = 'children' in node && Array.isArray(node.children) ? node.children : undefined
    const nextChildren = children?.map(walk)
    if (nextChildren?.some((child, index) => child !== children![index])) children = nextChildren
    else if (!patch) return node
    if (node.type === 'page') {
      const root = node as PageRootNode
      return {
        ...root,
        ...(patch?.style ? { style: cloneJsonValue(patch.style) } : {}),
        ...(patch?.responsive ? { responsive: cloneJsonValue(patch.responsive) } : {}),
        ...(typeof patch?.enterSubmits === 'boolean' ? { enterSubmits: patch.enterSubmits } : {}),
        children: children ?? root.children,
      }
    }
    const element = node as ElementNode
    return {
      ...element,
      ...(patch?.props ? { props: cloneJsonValue(patch.props) } : {}),
      ...(patch?.style ? { style: cloneJsonValue(patch.style) } : {}),
      ...(patch?.responsive ? { responsive: cloneJsonValue(patch.responsive) } : {}),
      ...(patch && 'validation' in patch
        ? { validation: patch.validation ?? undefined }
        : {}),
      ...(patch && 'visibleWhen' in patch
        ? { visibleWhen: patch.visibleWhen ?? undefined }
        : {}),
      ...(patch?.bindings ? { bindings: cloneJsonValue(patch.bindings) } : {}),
      ...(patch && 'defaultValue' in patch
        ? { defaultValue: cloneJsonValue(patch.defaultValue) }
        : {}),
      ...(children ? { children } : {}),
    } as PageNode
  }
  return walk(schema)
}

/**
 * Host-generated SES script. Page source is a JavaScript expression returning
 * `definePage({ state, compute, actions })`; capabilities are available only
 * as properties of the scope when the host grants their endowment object.
 */
export function pageCodeRuntimeSource(source: string): string {
  return `async (input, capabilities) => {
  const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
  const clone = (value) => {
    if (value === undefined || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(clone);
    const result = Object.create(null);
    for (const key of Object.keys(value)) {
      if (!forbidden.has(key)) result[key] = clone(value[key]);
    }
    return result;
  };
  const i18n = Object.freeze({
    text: (key, params, fallback) => ({ source: 'translation', key, ...(params ? { params } : {}), ...(fallback === undefined ? {} : { fallback }) }),
  });
  const definePage = (definition) => definition;
  const definition = (${source || DEFAULT_PAGE_CODE}\n);
  if (!definition || typeof definition !== 'object') throw new TypeError('Page Code must call definePage({...}).');
  const state = Object.assign(clone(definition.state || {}), clone(input.state || {}));
  const elements = clone(input.elements || {});
  const scope = {
    elements,
    fields: input.fields || {},
    form: input.form || {},
    state,
    context: input.context || {},
    resources: input.resources || {},
    viewport: input.viewport || {},
    payload: input.payload || {},
  };
  for (const name of Object.keys(capabilities || {})) scope[name] = capabilities[name];
  const actions = definition.actions || {};
  if (input.kind === 'action') {
    const action = actions[input.actionId];
    if (typeof action !== 'function') throw new Error('Unknown Page Code action "' + input.actionId + '".');
    await action(scope);
  }
  if (typeof definition.compute === 'function') await definition.compute(scope);
  return { elements, state, actionIds: Object.keys(actions) };
}`
}

/** Evaluates only the page-authored initial state declaration. */
export function pageStateRuntimeSource(source: string): string {
  return `(input) => {
  const definePageState = (value) => value;
  const value = (${source || DEFAULT_PAGE_STATE_CODE}\n);
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Page State must call definePageState({...}).');
  }
  return value;
}`
}

/** Pure reactive binding. Property reads on the supplied scope are tracked by the Worker. */
export function elementComputeRuntimeSource(
  source: string,
  elementName: string,
  clickActionId: string,
): string {
  const hasClickAction = elementCodeHasClickAction(source)
  const legacyComputeSignature = !/\bcompute\s*\(\s*element\s*,\s*page\s*\)/.test(source)
  return `(scope) => {
  const clone = (value) => {
    if (value === undefined || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(clone);
    const result = Object.create(null);
    for (const key of Object.keys(value)) {
      if (key !== '__proto__' && key !== 'prototype' && key !== 'constructor') result[key] = clone(value[key]);
    }
    return result;
  };
  const i18n = Object.freeze({
    text: (key, params, fallback) => ({ source: 'translation', key, ...(params ? { params } : {}), ...(fallback === undefined ? {} : { fallback }) }),
  });
  const defineElement = (definition) => definition;
  const definition = (${sandboxSource(source || DEFAULT_ELEMENT_CODE, 'element')}\n);
  if (!definition || typeof definition !== 'object') throw new TypeError('Element Code must call defineElement({...}).');
  const self = clone(scope.elements[${JSON.stringify(elementName)}]);
  if (!self) throw new Error('Element ${elementName.replaceAll("'", "\\'")} is not available.');
  if (typeof definition.compute === 'function') {
    const element = Object.assign({}, self);
    const page = {
      state: scope.state || {},
      fields: scope.fields || {},
      form: scope.form || {},
      context: scope.context || {},
      resources: scope.resources || {},
      viewport: scope.viewport || {},
      locale: scope.locale,
    };
    let computedElement = element;
    if (${JSON.stringify(legacyComputeSignature)}) {
      computedElement = Object.assign({}, element, page, { self, elements: scope.elements || {} });
      definition.compute(computedElement);
    } else {
      definition.compute(element, page);
    }
    for (const key of ['props', 'style', 'responsive', 'validation', 'visibleWhen', 'bindings', 'defaultValue']) {
      if (key in computedElement) self[key] = computedElement[key];
    }
  }
  if (${JSON.stringify(hasClickAction)} && definition.actions && typeof definition.actions.click === 'function') {
    self.props = self.props || {};
    self.props.action = ${JSON.stringify(clickActionId)};
  }
  return self;
}`
}

/** Pure reactive binding for the page root's controlled presentation draft. */
export function pageRootComputeRuntimeSource(source: string): string {
  return `(scope) => {
  const clone = (value) => {
    if (value === undefined || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(clone);
    const result = Object.create(null);
    for (const key of Object.keys(value)) {
      if (key !== '__proto__' && key !== 'prototype' && key !== 'constructor') result[key] = clone(value[key]);
    }
    return result;
  };
  const definePageRoot = (definition) => definition;
  const definition = (${sandboxSource(source || DEFAULT_PAGE_ROOT_CODE, 'page')}\n);
  if (!definition || typeof definition !== 'object') throw new TypeError('Page Root Code must call definePageRoot({...}).');
  const current = clone(scope.elements.page);
  if (!current) throw new Error('Page root is not available.');
  const page = {
    id: current.id,
    type: current.type,
    name: current.name,
    style: clone(current.style || {}),
    responsive: clone(current.responsive || {}),
    enterSubmits: !!current.enterSubmits,
  };
  const runtime = {
    state: scope.state || {},
    fields: scope.fields || {},
    form: scope.form || {},
    context: scope.context || {},
    resources: scope.resources || {},
    viewport: scope.viewport || {},
    locale: scope.locale,
  };
  if (typeof definition.compute === 'function') definition.compute(page, runtime);
  return {
    id: current.id,
    type: current.type,
    name: current.name,
    style: page.style,
    responsive: page.responsive,
    enterSubmits: page.enterSubmits,
  };
}`
}

/** Async action wrapper. Only returned shared state crosses back to the host. */
export function elementActionRuntimeSource(source: string, elementName: string): string {
  const legacyActionSignature = !/\b(?:async\s+)?click\s*\(\s*element\s*,\s*page\s*,\s*action\s*\)/.test(source)
  return `async (input, capabilities) => {
  const clone = (value) => {
    if (value === undefined || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(clone);
    const result = Object.create(null);
    for (const key of Object.keys(value)) {
      if (key !== '__proto__' && key !== 'prototype' && key !== 'constructor') result[key] = clone(value[key]);
    }
    return result;
  };
  const i18n = Object.freeze({
    text: (key, params, fallback) => ({ source: 'translation', key, ...(params ? { params } : {}), ...(fallback === undefined ? {} : { fallback }) }),
  });
  const defineElement = (definition) => definition;
  const definition = (${sandboxSource(source || DEFAULT_ELEMENT_CODE, 'element')}\n);
  const action = definition && definition.actions && definition.actions[input.actionName];
  if (typeof action !== 'function') throw new Error('Unknown element action "' + input.actionName + '".');
  const self = clone(input.elements[${JSON.stringify(elementName)}]);
  if (!self) throw new Error('Element ${elementName.replaceAll("'", "\\'")} is not available.');
  const element = Object.assign({}, self);
  const page = {
    state: clone(input.state || {}),
    fields: input.fields || {},
    form: input.form || {},
    context: input.context || {},
    resources: input.resources || {},
    viewport: input.viewport || {},
    locale: input.locale,
  };
  const actionContext = { payload: input.payload || {} };
  for (const name of Object.keys(capabilities || {})) page[name] = capabilities[name];
  if (${JSON.stringify(legacyActionSignature)}) {
    const legacy = Object.assign({}, element, page, actionContext, { self, elements: input.elements || {} });
    for (const name of Object.keys(capabilities || {})) legacy[name] = capabilities[name];
    await action(legacy);
  } else {
    await action(element, page, actionContext);
  }
  return { state: page.state };
}`
}
