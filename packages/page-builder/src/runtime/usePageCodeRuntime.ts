import { onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue'
import {
  createPageCodeDrafts,
  elementActionDefinitionId,
  elementActionRuntimeSource,
  elementBindingId,
  elementCodeHasClickAction,
  elementClickActionId,
  elementComputeRuntimeSource,
  normalizePageCodeOutput,
  pageRootBindingId,
  pageRootComputeRuntimeSource,
  pageStateRuntimeSource,
  type PageCodeRuntimeInput,
  type PageCodeRuntimeValues,
} from '../pageCode'
import type { ActionValues } from '../context'
import type { ElementNode, PageNode, PageRootNode } from '../schema'
import {
  definePageRuntimeHost,
  type PageRuntimeHost,
  type PageRuntimeSession,
} from './PageRuntimeHost'
import {
  cloneRuntimeValue,
  runtimeValuesEqual,
  type RuntimeDefinition,
  type RuntimeReactiveUpdate,
  type RuntimeStatePatch,
  type RuntimeValue,
} from './runtimeProtocol'

type ReadonlyValue<T> = Readonly<Ref<T>> | ComputedRef<T>

export interface PageCodeRuntimeOptions {
  pageId: ReadonlyValue<string>
  schema: ReadonlyValue<PageNode>
  context: ReadonlyValue<Record<string, unknown>>
  viewport: ReadonlyValue<{ width: number; breakpoint: string }>
  locale?: ReadonlyValue<string | undefined>
  enabled?: ReadonlyValue<boolean>
  tenantId?: string
  /** Application-owned host. Create once and reuse it for every renderer session. */
  runtimeHost?: PageRuntimeHost
}

/** Authored code that does not work. The element it belongs to keeps its Properties-Panel values only. */
export interface PageCodeError {
  /** Node of the code; the page root for Page Code, Page State and the runtime itself. */
  nodeId: string
  code: 'element' | 'root' | 'state' | 'runtime'
  phase: 'compile' | 'run'
  message: string
}

const PAGE_STATE_ID = 'page-state'

const defaultPageRuntimeHost = definePageRuntimeHost({})

/**
 * Owns one isolated SES session for the current page and returns data-only
 * normalized patches. Applications that expose host capabilities pass a shared
 * `runtimeHost`; the default host deliberately exposes none.
 */
export function usePageCodeRuntime(options: PageCodeRuntimeOptions) {
  const pageCodeValues = ref<PageCodeRuntimeValues>()
  const pageCodeErrors = ref<PageCodeError[]>([])
  const rendererScope = ref<Pick<PageCodeRuntimeInput, 'fields' | 'form'>>({
    fields: {},
    form: { valid: false, dirty: false, validating: false, submitting: false },
  })

  let pageState: Record<string, unknown> = {}
  let session: PageRuntimeSession | undefined
  let restartTimer: ReturnType<typeof setTimeout> | undefined
  let syncTimer: ReturnType<typeof setTimeout> | undefined
  let generation = 0
  /** Errors are published from here on, so that a restart replaces the list at once. */
  let sessionStarted = false
  let actionQueue: Promise<void> = Promise.resolve()
  let drafts = createPageCodeDrafts(options.schema.value)
  let elementActions = new Map<string, { definitionId: string }>()
  let bindingNodeIds = new Map<string, string>()
  /** The scope the Worker holds; undefined until it received its first one. */
  let sentScope: Record<string, RuntimeValue> | undefined
  /** Current failures by definition id; published once the session has started. */
  let failures = new Map<string, PageCodeError>()
  const unsupportedKeys = new Set<string>()

  /** Copies what may cross into the Worker; one unsupported value must not hold back the others. */
  function dataOnly(source: Record<string, unknown>, label: string): Record<string, RuntimeValue> {
    const result: Record<string, RuntimeValue> = {}
    for (const [key, value] of Object.entries(source)) {
      try {
        result[key] = cloneRuntimeValue(value)
      } catch (error) {
        const path = `${label}.${key}`
        if (unsupportedKeys.has(path)) continue
        unsupportedKeys.add(path)
        console.warn(`[PageBuilder runtime] "${path}" is not available to page code.`, error)
      }
    }
    return result
  }

  /** Everything page code reads that changes while the session lives. */
  const reactiveScope = (): Record<string, RuntimeValue> => ({
    state: cloneRuntimeValue(pageState),
    fields: dataOnly(rendererScope.value.fields, 'fields'),
    form: cloneRuntimeValue(rendererScope.value.form),
    context: dataOnly(options.context.value, 'context'),
    viewport: dataOnly(options.viewport.value, 'viewport'),
    locale: options.locale?.value,
  })

  function errorFor(definitionId: string, phase: PageCodeError['phase'], message: string): PageCodeError {
    const rootId = options.schema.value.id
    if (definitionId === PAGE_STATE_ID) return { nodeId: rootId, code: 'state', phase, message }
    const nodeId = bindingNodeIds.get(definitionId) ?? rootId
    return { nodeId, code: nodeId === rootId ? 'root' : 'element', phase, message }
  }

  const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error)

  function publishErrors() {
    pageCodeErrors.value = [...failures.values()]
  }

  function collectDefinitions(schema: PageNode): RuntimeDefinition[] {
    const definitions: RuntimeDefinition[] = []
    elementActions = new Map()
    bindingNodeIds = new Map()
    const stateCode = schema.type === 'page'
      ? (schema as PageRootNode).stateCode ?? 'definePageState({})'
      : 'definePageState({})'
    definitions.push({ id: PAGE_STATE_ID, source: pageStateRuntimeSource(stateCode) })

    const root = schema.type === 'page' ? schema as PageRootNode : undefined
    if (root?.rootCode) {
      const id = pageRootBindingId(root.id)
      definitions.push({
        id,
        kind: 'binding',
        source: pageRootComputeRuntimeSource(root.rootCode),
      })
      bindingNodeIds.set(id, root.id)
    }

    const walk = (node: PageNode) => {
      if (node.type !== 'page') {
        const element = node as ElementNode
        if (element.elementCode && element.name) {
          const actionId = elementClickActionId(element.id)
          const actionDefinition = elementActionDefinitionId(element.id)
          definitions.push({
            id: elementBindingId(element.id),
            kind: 'binding',
            source: elementComputeRuntimeSource(element.elementCode, element.name, actionId),
          })
          bindingNodeIds.set(elementBindingId(element.id), element.id)
          if (elementCodeHasClickAction(element.elementCode)) {
            definitions.push({
              id: actionDefinition,
              source: elementActionRuntimeSource(element.elementCode, element.name),
            })
            elementActions.set(actionId, { definitionId: actionDefinition })
          }
        }
      }
      if ('children' in node && Array.isArray(node.children)) node.children.forEach(walk)
    }
    walk(schema)
    return definitions
  }

  function applyElementUpdate(update: RuntimeReactiveUpdate) {
    if (update.kind === 'resource') return
    const nodeId = bindingNodeIds.get(update.id) ?? ''
    if (update.kind === 'binding-error') {
      const known = failures.get(update.id)?.message === update.error
      failures.set(update.id, errorFor(update.id, 'run', update.error))
      if (sessionStarted && !known) {
        console.warn('[PageBuilder runtime] Page code failed.', failures.get(update.id))
        publishErrors()
      }
      // Values of an earlier run no longer describe the current state.
      if (pageCodeValues.value?.nodes[nodeId]) {
        const nodes = { ...pageCodeValues.value.nodes }
        delete nodes[nodeId]
        pageCodeValues.value = { ...pageCodeValues.value, nodes }
      }
      return
    }
    if (failures.delete(update.id) && sessionStarted) publishErrors()
    const alias = Object.entries(drafts.nodeIds).find(([, id]) => id === nodeId)?.[0]
    if (!alias) return
    const normalized = normalizePageCodeOutput({
      elements: { [alias]: update.value },
      state: pageState,
    }, drafts)
    pageCodeValues.value = {
      nodes: { ...(pageCodeValues.value?.nodes ?? {}), ...normalized.nodes },
      state: { ...pageState },
      actionIds: [...elementActions.keys()],
    }
  }

  function runtimePatches(previous: RuntimeValue, next: RuntimeValue, path: string[]): RuntimeStatePatch[] {
    if (runtimeValuesEqual(previous, next)) return []
    if (
      !previous || !next || typeof previous !== 'object' || typeof next !== 'object'
      || Array.isArray(previous) || Array.isArray(next)
    ) return [{ op: 'set', path, value: next }]
    const patches: RuntimeStatePatch[] = []
    for (const key of Object.keys(previous)) {
      if (!(key in next)) patches.push({ op: 'delete', path: [...path, key] })
    }
    for (const [key, value] of Object.entries(next)) {
      if (!(key in previous)) patches.push({ op: 'set', path: [...path, key], value })
      else patches.push(...runtimePatches(previous[key], value, [...path, key]))
    }
    return patches
  }

  /** Page State as the author declared it; a declaration that fails leaves the page without state. */
  async function readInitialState(current: PageRuntimeSession): Promise<Record<string, unknown>> {
    try {
      const { value } = await current.invoke(PAGE_STATE_ID, {})
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('Page State must return a plain object.')
      }
      return { ...value }
    } catch (error) {
      if (!current.isAvailable) throw error
      if (!failures.has(PAGE_STATE_ID)) {
        failures.set(PAGE_STATE_ID, errorFor(PAGE_STATE_ID, 'run', messageOf(error)))
      }
      return {}
    }
  }

  async function restart() {
    const currentGeneration = ++generation
    session?.dispose('Page State, Element Code, or structure changed.')
    session = undefined
    sessionStarted = false
    sentScope = undefined
    failures = new Map()
    pageCodeValues.value = undefined
    pageState = {}
    actionQueue = Promise.resolve()
    drafts = createPageCodeDrafts(options.schema.value)

    if (options.enabled?.value === false || typeof Worker === 'undefined') {
      publishErrors()
      return
    }

    try {
      const nextSession = (options.runtimeHost ?? defaultPageRuntimeHost).createSession({
        pageId: options.pageId.value,
        tenantId: options.tenantId,
        definitions: collectDefinitions(options.schema.value),
      })
      session = nextSession
      nextSession.subscribe(applyElementUpdate)
      const { failures: compileFailures } = await nextSession.initialize()
      if (currentGeneration !== generation) return
      for (const { id, error } of compileFailures) {
        // An action shares its source with the element's compute code, which reports it.
        if (id === PAGE_STATE_ID || bindingNodeIds.has(id)) failures.set(id, errorFor(id, 'compile', error))
      }
      const initialState = await readInitialState(nextSession)
      if (currentGeneration !== generation) return
      pageState = initialState
      pageCodeValues.value = {
        nodes: {},
        state: { ...pageState },
        actionIds: [...elementActions.keys()],
      }
      sentScope = reactiveScope()
      await nextSession.setState({ ...sentScope, elements: drafts.elements })
    } catch (error) {
      if (currentGeneration !== generation) return
      console.warn('[PageBuilder runtime] Page code could not start; only Properties-Panel values apply.', error)
      failures.set('runtime', {
        nodeId: options.schema.value.id, code: 'runtime', phase: 'run', message: messageOf(error),
      })
      session?.dispose('Page runtime initialization failed.')
      session = undefined
    }
    if (currentGeneration !== generation) return
    sessionStarted = true
    for (const failure of failures.values()) {
      if (failure.code !== 'runtime') console.warn('[PageBuilder runtime] Page code failed.', failure)
    }
    publishErrors()
  }

  function scheduleRestart() {
    if (restartTimer) clearTimeout(restartTimer)
    restartTimer = setTimeout(() => { void restart() }, 100)
  }

  /**
   * Brings the Worker to the current scope. It compares with what was sent
   * last, not with the previous change, so any number of changes can fall
   * between two calls.
   */
  async function syncScope() {
    const currentSession = session
    if (!currentSession || !sentScope) return
    const next = reactiveScope()
    const patches = runtimePatches(sentScope, next, [])
    if (patches.length === 0) return
    sentScope = next
    try {
      await currentSession.patchState(patches)
    } catch (error) {
      if (currentSession !== session) return
      console.warn('[PageBuilder runtime] Page code could not follow a change.', error)
      // Authored code that throws leaves the session usable. A timeout or a
      // Worker crash ends it; rebuild once from the persisted definitions so a
      // transient failure does not disable the page. If that fails again,
      // restart() leaves the panel values and waits for a document edit.
      if (!currentSession.isAvailable) scheduleRestart()
    }
  }

  function scheduleSync() {
    if (syncTimer) return
    syncTimer = setTimeout(() => {
      syncTimer = undefined
      void syncScope()
    }, 0)
  }

  function onRuntimeChange(scope: Pick<PageCodeRuntimeInput, 'fields' | 'form'>) {
    rendererScope.value = scope
    scheduleSync()
  }

  async function runPageAction(id: string, payload: ActionValues): Promise<boolean> {
    const currentSession = session
    const action = elementActions.get(id)
    if (!currentSession || !action) return false
    // One action at a time, because each returns the complete Page State.
    // Scope changes do not wait for it: an action may take as long as its host calls.
    const operation = actionQueue.then(async () => {
      const result = await currentSession.invoke(action.definitionId, {
        ...reactiveScope(),
        elements: drafts.elements,
        actionName: 'click',
        payload: dataOnly(payload, 'payload'),
      })
      if (currentSession !== session) return
      const value = result.value as { state?: unknown } | undefined
      if (!value?.state || typeof value.state !== 'object' || Array.isArray(value.state)) {
        throw new Error('Element action returned invalid Page State.')
      }
      pageState = { ...(value.state as Record<string, unknown>) }
      pageCodeValues.value = pageCodeValues.value && {
        ...pageCodeValues.value,
        state: { ...pageState },
      }
      await syncScope()
    })
    actionQueue = operation.then(() => undefined, () => undefined)
    try {
      await operation
    } catch (error) {
      if (currentSession === session && !currentSession.isAvailable) scheduleRestart()
      throw error
    }
    return true
  }

  watch([options.schema, options.pageId], scheduleRestart, { immediate: true, deep: true })
  if (options.enabled) watch(options.enabled, scheduleRestart)
  watch([options.context, options.viewport], scheduleSync, { deep: true })
  if (options.locale) watch(options.locale, scheduleSync)

  onBeforeUnmount(() => {
    generation += 1
    if (restartTimer) clearTimeout(restartTimer)
    if (syncTimer) clearTimeout(syncTimer)
    session?.dispose()
    // Work in flight rejects now; it must not take that for a crash and restart.
    session = undefined
  })

  return { pageCodeValues, pageCodeErrors, onRuntimeChange, runPageAction }
}
