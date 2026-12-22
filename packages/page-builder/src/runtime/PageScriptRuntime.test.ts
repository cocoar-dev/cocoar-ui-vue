import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PageScriptRuntime } from './PageScriptRuntime'
import type { MainToRuntimeMessage, RuntimeToMainMessage } from './runtimeProtocol'

/** A Worker that answers nothing by itself. */
class SilentWorker {
  static last: SilentWorker
  sent: MainToRuntimeMessage[] = []
  terminated = false
  private listener?: (event: { data: RuntimeToMainMessage }) => void
  constructor() { SilentWorker.last = this }
  addEventListener(type: string, listener: (event: { data: RuntimeToMainMessage }) => void) {
    if (type === 'message') this.listener = listener
  }
  postMessage(message: MainToRuntimeMessage) { this.sent.push(message) }
  terminate() { this.terminated = true }
  emit(data: RuntimeToMainMessage) { this.listener?.({ data }) }
}

function start(endowments = {}) {
  const runtime = new PageScriptRuntime(endowments)
  runtime.bootstrap.catch(() => undefined)
  const result = runtime.invoke('action', {}, 1_000)
  const outcome = vi.fn()
  result.then(outcome, outcome)
  const worker = SilentWorker.last
  const requestId = (worker.sent[0] as { requestId: number }).requestId
  const callHost = (callId: number) => worker.emit({
    type: 'endowment-call', callId, ownerId: `invoke:${requestId}`, definitionId: 'action',
    endowment: 'api', method: 'load', args: [],
  })
  return { runtime, worker, outcome, callHost, requestId }
}

describe('PageScriptRuntime limits', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('Worker', SilentWorker) })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('ends a script that does not answer', async () => {
    const { worker, outcome } = start()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(worker.terminated).toBe(true)
    expect(outcome).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('1000 ms limit') }))
  })

  it('suspends the limit while host calls are in flight and starts it anew afterwards', async () => {
    const answers: Array<() => void> = []
    const { worker, callHost } = start({ api: { load: () => new Promise<void>((resolve) => answers.push(resolve)) } })
    callHost(1)
    callHost(2)
    await vi.advanceTimersByTimeAsync(5_000)
    answers[0]!()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(worker.terminated).toBe(false)

    answers[1]!()
    await vi.advanceTimersByTimeAsync(999)
    expect(worker.terminated).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(worker.terminated).toBe(true)
  })

  it('rejects only the request whose input the boundary refuses', async () => {
    const { runtime, worker, requestId } = start()
    worker.emit({ type: 'result', requestId, value: null, durationMs: 1 })
    await expect(runtime.invoke('action', { run: () => undefined })).rejects.toThrow('unsupported type')
    await vi.advanceTimersByTimeAsync(5_000)
    expect(runtime.isAvailable).toBe(true)
  })
})
