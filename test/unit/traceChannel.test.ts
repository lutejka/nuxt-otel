import type { Span } from '@opentelemetry/api'
import { context, diag, DiagLogLevel, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { getRPCMetadata, RPCType, setRPCMetadata } from '@opentelemetry/core'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import { tracingChannel } from 'node:diagnostics_channel'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { redactQueryParams, setAttr, setRpcRoute, traceChannel } from '../../src/runtime/server/utils/traceChannel'

function createMockSpan() {
  return { setAttribute: vi.fn() } as unknown as Span
}

describe('setAttr', () => {
  it('sets attribute when value is a string', () => {
    const span = createMockSpan()
    setAttr(span, 'key', 'value')
    expect(span.setAttribute).toHaveBeenCalledWith('key', 'value')
  })

  it('sets attribute when value is a number', () => {
    const span = createMockSpan()
    setAttr(span, 'key', 42)
    expect(span.setAttribute).toHaveBeenCalledWith('key', 42)
  })

  it('sets attribute when value is a boolean', () => {
    const span = createMockSpan()
    setAttr(span, 'key', true)
    expect(span.setAttribute).toHaveBeenCalledWith('key', true)
  })

  it('does not set attribute when value is null', () => {
    const span = createMockSpan()
    setAttr(span, 'key', null)
    expect(span.setAttribute).not.toHaveBeenCalled()
  })

  it('does not set attribute when value is undefined', () => {
    const span = createMockSpan()
    setAttr(span, 'key', undefined)
    expect(span.setAttribute).not.toHaveBeenCalled()
  })
})

describe('redactQueryParams', () => {
  it('redacts the default sensitive params when no list is given', () => {
    expect(redactQueryParams('page=2&X-Amz-Signature=abc&sig=def', undefined)).toBe(
      'page=2&X-Amz-Signature=[REDACTED]&sig=[REDACTED]',
    )
  })

  it('uses the given list instead of the defaults', () => {
    expect(redactQueryParams('token=abc&sig=def', ['token'])).toBe('token=[REDACTED]&sig=def')
  })

  it('does not redact anything for an empty list', () => {
    expect(redactQueryParams('token=abc&sig=def', [])).toBe('token=abc&sig=def')
  })
})

describe('setRpcRoute', () => {
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
  })

  it('sets the route on the active HTTP RPC metadata', () => {
    const ctx = setRPCMetadata(ROOT_CONTEXT, {
      type: RPCType.HTTP,
      span: trace.getTracer('test').startSpan('test'),
    })

    context.with(ctx, () => {
      setRpcRoute('/users/:id')
      expect(getRPCMetadata(context.active())?.route).toBe('/users/:id')
    })
  })

  it('does nothing when there is no HTTP RPC metadata', () => {
    expect(() => setRpcRoute('/')).not.toThrow()
  })
})

describe('traceChannel parenting', () => {
  const exporter = new InMemorySpanExporter()
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] })

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
    traceChannel<{ event: object }>('test.parenting', provider.getTracer('test'), {})
  })

  it('groups parentless spans of one request into a single trace', async () => {
    const channel = tracingChannel('test.parenting')
    const event = {}
    await channel.tracePromise(async () => {}, { event })
    await channel.tracePromise(async () => {}, { event })
    await channel.tracePromise(async () => {}, { event: {} })

    await provider.forceFlush()
    const [first, second, other] = exporter.getFinishedSpans()
    expect(first!.parentSpanContext).toBeUndefined()
    expect(second!.spanContext().traceId).toBe(first!.spanContext().traceId)
    expect(second!.parentSpanContext?.spanId).toBe(first!.spanContext().spanId)
    expect(other!.spanContext().traceId).not.toBe(first!.spanContext().traceId)
  })
})

describe('traceChannel completion', () => {
  const exporter = new InMemorySpanExporter()
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] })

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
    traceChannel<object>('test.completion', provider.getTracer('test'), { kind: SpanKind.CLIENT })
  })

  it('ends a rejected operation once, with an error status', async () => {
    const warn = vi.fn()
    diag.setLogger({ warn, error: vi.fn(), info: vi.fn(), debug: vi.fn(), verbose: vi.fn() }, DiagLogLevel.WARN)
    try {
      await expect(
        tracingChannel('test.completion').tracePromise(async () => {
          throw new Error('boom')
        }, {}),
      ).rejects.toThrow('boom')
    } finally {
      diag.disable()
    }

    const [span] = exporter.getFinishedSpans()
    expect(span!.kind).toBe(SpanKind.CLIENT)
    expect(span!.status.code).toBe(SpanStatusCode.ERROR)
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('traceChannel status', () => {
  const exporter = new InMemorySpanExporter()
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] })

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
    traceChannel<{ status?: number }>('test.status', provider.getTracer('test'), {
      beforeEndUpdate(span, { status }) {
        if (status !== undefined && status >= 500) {
          span.setStatus({ code: SpanStatusCode.ERROR })
        }
      },
    })
  })

  it('keeps an error status set in beforeEndUpdate', async () => {
    exporter.reset()
    await tracingChannel('test.status').tracePromise(async () => {}, { status: 503 })

    const [span] = exporter.getFinishedSpans()
    expect(span!.status.code).toBe(SpanStatusCode.ERROR)
  })

  it('defaults to OK when no status was set', async () => {
    exporter.reset()
    await tracingChannel('test.status').tracePromise(async () => {}, { status: 200 })

    const [span] = exporter.getFinishedSpans()
    expect(span!.status.code).toBe(SpanStatusCode.OK)
  })
})
