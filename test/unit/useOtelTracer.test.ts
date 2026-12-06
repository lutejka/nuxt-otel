import { context, SpanStatusCode, trace } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { useOtelTracer } from '../../src/runtime/server/composables/useOtelTracer'

describe('useOtelTracer', () => {
  const exporter = new InMemorySpanExporter()
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] })

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
    trace.setGlobalTracerProvider(provider)
  })

  beforeEach(() => {
    exporter.reset()
  })

  it('ends the span and returns the callback result', async () => {
    const { trace } = useOtelTracer('test')

    await expect(trace('ok', async () => 'done')).resolves.toBe('done')

    const [span] = exporter.getFinishedSpans()
    expect(span!.name).toBe('test.ok')
    expect(span!.status.code).toBe(SpanStatusCode.UNSET)
  })

  it('ends the span with an error status when the callback throws', async () => {
    const { trace } = useOtelTracer('test')

    await expect(
      trace('boom', async () => {
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')

    const [span] = exporter.getFinishedSpans()
    expect(span!.name).toBe('test.boom')
    expect(span!.status).toEqual({ code: SpanStatusCode.ERROR, message: 'boom' })
    expect(span!.events.map(e => e.name)).toContain('exception')
  })
})
