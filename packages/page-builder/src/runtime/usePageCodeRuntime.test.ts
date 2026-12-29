import { resolve } from 'node:path'
import { Worker as Thread } from 'node:worker_threads'
import { mount } from '@vue/test-utils'
import { build } from 'vite'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import CoarPageRenderer from '../CoarPageRenderer.vue'
import { applyPageCodeValues, constrainElementCode, setElementQuickProperty, setPageRootQuickProperty } from '../pageCode'
import type { PageConfig, PageNode } from '../schema'
import type { ActionValues } from '../context'
import { definePageRuntimeHost, type PageRuntimeHost } from './PageRuntimeHost'
import { usePageCodeRuntime } from './usePageCodeRuntime'

/** The real Worker module, in a thread of its own as in the browser. */
class ThreadWorker {
  static source: string
  static running = new Set<Thread>()
  private thread = new Thread(`'use strict'
    const { parentPort } = require('node:worker_threads')
    globalThis.self = {
      postMessage: (data) => parentPort.postMessage(data),
      addEventListener: (type, listener) => parentPort.on(type, (data) => listener({ data })),
    }
    // A module scope like in the browser: SES declares names that must not become globals.
    ;(() => { ${ThreadWorker.source}
    })()`, { eval: true })
  constructor() { ThreadWorker.running.add(this.thread) }
  addEventListener(type: string, listener: (event: unknown) => void) {
    this.thread.on(type, (value) => listener(type === 'message' ? { data: value } : value))
  }
  postMessage(message: unknown) { this.thread.postMessage(message) }
  terminate() { ThreadWorker.running.delete(this.thread); void this.thread.terminate() }
}

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: { entry: resolve(__dirname, 'pageScriptRuntime.worker.ts'), formats: ['cjs'], fileName: 'worker' },
    },
  }) as Array<{ output: Array<{ code: string }> }>
  ThreadWorker.source = output[0]!.output[0]!.code
  vi.stubGlobal('Worker', ThreadWorker)
}, 30_000)

const code = (compute: string, click = '') => constrainElementCode(`defineElement({
  compute(element, page) {
    ${compute}
  },
  actions: { async click(element, page, action) {
    ${click}
  } },
})`)

const pageOf = (children: unknown[], extra: Record<string, unknown> = {}) =>
  ({ id: 'root', type: 'page', schemaVersion: 6, children, ...extra }) as unknown as PageNode

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let unmount: (() => void) | undefined
afterEach(() => { unmount?.(); unmount = undefined; vi.restoreAllMocks() })

async function render(schema: PageNode, options: {
  host?: PageRuntimeHost
  context?: Record<string, unknown>
  initialValues?: ActionValues
  config?: PageConfig
} = {}) {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const context = ref(options.context ?? {})
  let runtime!: ReturnType<typeof usePageCodeRuntime>
  const wrapper = mount(defineComponent({
    setup() {
      runtime = usePageCodeRuntime({
        pageId: ref('test'),
        schema: ref(schema),
        context,
        viewport: ref({ width: 1280, breakpoint: 'desktop' }),
        runtimeHost: options.host,
      })
      return () => h(CoarPageRenderer, {
        schema,
        config: options.config,
        initialValues: options.initialValues,
        pageCodeValues: runtime.pageCodeValues.value,
        onRuntimeChange: runtime.onRuntimeChange,
        onAction: async (id: string, values: ActionValues) => { await runtime.runPageAction(id, values) },
      })
    },
  }), { attachTo: document.body })
  unmount = () => wrapper.unmount()
  await vi.waitFor(() => expect(
    runtime.pageCodeErrors.value.length > 0 || Object.keys(runtime.pageCodeValues.value?.nodes ?? {}).length > 0,
  ).toBe(true), { timeout: 4_000 })
  await wait(20)
  return { wrapper, runtime, context, warn }
}

const heading = (id: string, text: string) => ({
  id, type: 'heading', name: id, props: { text: 'static', level: 1 },
  elementCode: setElementQuickProperty(undefined, 'props.text', text),
})

describe('usePageCodeRuntime', () => {
  it('delivers every field when several changes fall into one update (#122)', async () => {
    const { wrapper } = await render(pageOf([
      { id: 'u', type: 'text-input', name: 'user', props: {} },
      { id: 'p', type: 'text-input', name: 'password', props: {} },
      {
        id: 'b', type: 'button', name: 'go', props: { label: 'Go' },
        elementCode: code('element.props.disabled = !(page.fields.user && page.fields.password)'),
      },
    ]))
    const button = wrapper.get('button').element as HTMLButtonElement
    expect(button.disabled).toBe(true)

    const [user, password] = wrapper.findAll('input')
    await user!.setValue('alice')
    await nextTick()
    await password!.setValue('secret')

    await vi.waitFor(() => expect(button.disabled).toBe(false))
  })

  it('follows context that the host changes in place', async () => {
    const { wrapper, context } = await render(pageOf([
      { id: 'h', type: 'heading', name: 'h', props: { text: '' }, elementCode: code('element.props.text = page.context.user.name') },
    ]), { context: { user: { name: 'Ann' } } })
    expect(wrapper.text()).toContain('Ann')

    ;(context.value.user as { name: string }).name = 'Bob'
    await vi.waitFor(() => expect(wrapper.text()).toContain('Bob'))
  })

  it('withholds an unsupported value without stopping the others', async () => {
    const { wrapper } = await render(pageOf([
      { id: 'h', type: 'heading', name: 'h', props: { text: '' }, elementCode: code('element.props.text = page.context.title + typeof page.context.load') },
    ]), { context: { title: 'Title ', load: () => undefined } })
    expect(wrapper.text()).toContain('Title undefined')
  })

  it.each([
    ['throws', 'element.props.text = page.context.user.name', 'run'],
    ['does not compile', 'element.props.text = ;', 'compile'],
  ])('keeps the other elements working when the code of one %s', async (_label, faulty, phase) => {
    const { wrapper, runtime } = await render(pageOf([
      heading('before', 'BEFORE'),
      {
        id: 'bad', type: 'paragraph', name: 'bad', props: { text: 'static' },
        elementCode: setElementQuickProperty(code(faulty), 'props.text', 'panel value'),
      },
      heading('after', 'AFTER'),
    ]))
    expect(wrapper.text()).toContain('BEFORE')
    expect(wrapper.text()).toContain('panel value')
    expect(wrapper.text()).toContain('AFTER')
    expect(runtime.pageCodeErrors.value).toEqual([
      { nodeId: 'bad', code: 'element', phase, message: expect.any(String) },
    ])
  })

  it('gives panel values the same result before and after the worker ran', async () => {
    const assign = (values: Record<string, unknown>) => Object.entries(values)
      .reduce<string | undefined>((source, [path, value]) => setElementQuickProperty(source, path, value), undefined)
    const schema = pageOf([
      {
        id: 'f', type: 'text-input', name: 'f', props: { label: 'static', placeholder: 'kept' },
        style: { width: '10px', padding: '4px' }, responsive: { tablet: { width: '20px' } }, validation: { minLength: 3 },
        elementCode: assign({
          'props.label': { source: 'translation', key: 'f.label', fallback: 'Name' },
          'props.disabled': false,
          'style.width': '240px',
          'validation.required': true,
        }),
      },
    ], { rootCode: setPageRootQuickProperty(undefined, 'style.gap', '40px') })
    const { runtime } = await render(schema)

    const before = applyPageCodeValues(schema) as unknown as { style: object; children: object[] }
    const after = applyPageCodeValues(schema, runtime.pageCodeValues.value) as unknown as typeof before
    expect(before.style).toEqual({ gap: '40px' })
    expect(before.style).toEqual(after.style)
    expect(before.children[0]).toMatchObject({
      props: { label: { key: 'f.label', fallback: 'Name' }, placeholder: 'kept', disabled: false },
      style: { width: '240px', padding: '4px' },
      responsive: { tablet: { width: '20px' } },
      validation: { minLength: 3, required: true },
    })
    // The worker leaves optional parts of a translation out or undefined; both mean the same.
    expect(JSON.parse(JSON.stringify(before.children[0]))).toMatchObject(JSON.parse(JSON.stringify({
      ...after.children[0], bindings: undefined, visibleWhen: undefined,
    })))
  })

  it.each(['Start the import.', 'import (CSV)', 'eval(x)', '<!-- note -->', 'back\\\\slash import.'])(
    'treats a panel text as text, whatever it says: %s', async (text) => {
      const elementCode = setElementQuickProperty(
        setElementQuickProperty(code('element.props.text = element.props.text + "!"'), 'props.text', text),
        'props.level', 3,
      )
      const { wrapper, runtime } = await render(pageOf([{ id: 'h', type: 'heading', name: 'h', props: { text: '' }, elementCode }]))
      expect(runtime.pageCodeErrors.value).toEqual([])
      expect(wrapper.get('h3').text()).toBe(`${text}!`)
    })

  it('says what is wrong when custom code contains a refused word', async () => {
    const { runtime } = await render(pageOf([
      { id: 'h', type: 'heading', name: 'h', props: { text: '' }, elementCode: code('element.props.text = "Start the import."') },
    ]))
    expect(runtime.pageCodeErrors.value).toEqual([
      { nodeId: 'h', code: 'element', phase: 'compile', message: expect.stringContaining('"im" + "port"') },
    ])
  })

  it('clears an error once the code runs again', async () => {
    const { wrapper, runtime, context } = await render(pageOf([
      { id: 'h', type: 'heading', name: 'h', props: { text: 'fallback' }, elementCode: code('element.props.text = page.context.user.name') },
    ]))
    expect(runtime.pageCodeErrors.value).toHaveLength(1)

    context.value = { user: { name: 'Ann' } }
    await vi.waitFor(() => expect(wrapper.text()).toContain('Ann'))
    expect(runtime.pageCodeErrors.value).toEqual([])

    context.value = {}
    await vi.waitFor(() => expect(wrapper.text()).toContain('fallback'))
    expect(runtime.pageCodeErrors.value).toHaveLength(1)
  })

  it('runs elements without state when Page State fails', async () => {
    const { wrapper, runtime } = await render(pageOf([heading('h', 'OK')], { stateCode: 'definePageState({ a: missing.value })' }))
    expect(wrapper.text()).toContain('OK')
    expect(runtime.pageCodeErrors.value).toEqual([
      { nodeId: 'root', code: 'state', phase: 'run', message: expect.stringContaining('value') },
    ])
  })

  it('takes over default values from code until the user edits the field', async () => {
    const { wrapper, context } = await render(pageOf([
      { id: 'a', type: 'text-input', name: 'a', props: {}, elementCode: code('element.defaultValue = page.context.city') },
      { id: 'b', type: 'text-input', name: 'b', props: {}, elementCode: code('element.defaultValue = page.context.city') },
      { id: 'c', type: 'text-input', name: 'c', props: {}, elementCode: code('element.defaultValue = page.context.city') },
    ]), { context: { city: 'Wien' }, initialValues: { c: 'Host' } })
    const values = () => wrapper.findAll('input').map((input) => (input.element as HTMLInputElement).value)
    await vi.waitFor(() => expect(values()).toEqual(['Wien', 'Wien', 'Host']))

    await wrapper.findAll('input')[0]!.setValue('Linz')
    context.value = { city: 'Graz' }
    await vi.waitFor(() => expect(values()).toEqual(['Linz', 'Graz', 'Host']))
  })

  it('lets an action wait for the host longer than its own limit, and the page stays live', async () => {
    let answer!: () => void
    const host = definePageRuntimeHost({
      endowments: { api: { login: () => new Promise<boolean>((resolve) => { answer = () => resolve(true) }) } },
      grants: ({ definition }) => definition.id.startsWith('element-action:') ? ['api'] : [],
    })
    const { wrapper } = await render(pageOf([
      { id: 'f', type: 'text-input', name: 'f', props: {} },
      {
        id: 'b', type: 'button', name: 'go', props: { label: '' },
        elementCode: code(
          'element.props.label = `n=${page.state.n} f=${page.fields.f || ""}`',
          'await page.api.login(); page.state.n = page.state.n + 1',
        ),
      },
    ], { stateCode: 'definePageState({ n: 1 })' }), { host })
    expect(wrapper.text()).toContain('n=1')

    await wrapper.get('button').trigger('click')
    await wait(1_200)
    await wrapper.get('input').setValue('typed')
    await vi.waitFor(() => expect(wrapper.text()).toContain('n=1 f=typed'))

    answer()
    await vi.waitFor(() => expect(wrapper.text()).toContain('n=2 f=typed'))
    expect(wrapper.text()).not.toContain('limit')
  })

  it('reports a host result that cannot cross the boundary to the action', async () => {
    const host = definePageRuntimeHost({
      endowments: { api: { load: () => new Map() as never } },
      grants: ({ definition }) => definition.id.startsWith('element-action:') ? ['api'] : [],
    })
    const { wrapper } = await render(pageOf([{
      id: 'b', type: 'button', name: 'go', props: { label: '' },
      elementCode: code('element.props.label = page.state.result', 'try { await page.api.load() } catch (e) { page.state.result = e.message }'),
    }], { stateCode: 'definePageState({ result: "idle" })' }), { host })

    await wrapper.get('button').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('plain objects only'))
  })

  it('ends code that never yields and keeps the page on its static values', async () => {
    const { wrapper, runtime } = await render(pageOf([
      { id: 'h', type: 'heading', name: 'h', props: { text: 'fallback' }, elementCode: code('while (true) {}') },
    ]))
    expect(wrapper.text()).toContain('fallback')
    expect(runtime.pageCodeErrors.value).toEqual([
      { nodeId: 'root', code: 'runtime', phase: 'run', message: expect.stringContaining('limit') },
    ])
    expect(ThreadWorker.running.size).toBe(0)
  })

  it('starts no new session when the page goes away while an action runs', async () => {
    const host = definePageRuntimeHost({
      endowments: { api: { wait: () => new Promise<void>(() => undefined) } },
      grants: ({ definition }) => definition.id.startsWith('element-action:') ? ['api'] : [],
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = await render(pageOf([{
      id: 'b', type: 'button', name: 'go', props: { label: 'Go' }, elementCode: code('', 'await page.api.wait()'),
    }]), { host })
    await wrapper.get('button').trigger('click')
    await wait(20)
    unmount!()
    unmount = undefined
    await wait(200)
    expect(host.activeSessionCount).toBe(0)
  })
})
