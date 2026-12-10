import { context, ROOT_CONTEXT, trace, type Tracer } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import { tracingChannel } from 'node:diagnostics_channel'
import { SUPPRESS_TRACING_KEY } from '../runtime/server/utils/traceChannel'

export interface Harness {
  exporter: InMemorySpanExporter
  tracer: Tracer
  /**
   * Publish a message on a tracing channel and wait for the span to finish.
   * The resolved value becomes `context.result`, mirroring how srvx publishes
   * the request message after the handler produced a response.
   */
  publish: (name: string, data?: unknown, result?: unknown) => Promise<void>
  /** Publish with tracing suppressed in the active context. */
  publishSuppressed: (name: string, data?: unknown, result?: unknown) => Promise<void>
}

export function createHarness(): Harness {
  const exporter = new InMemorySpanExporter()
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] })
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
  trace.setGlobalTracerProvider(provider)

  return {
    exporter,
    tracer: provider.getTracer('test'),
    publish: async (name, data, result) => {
      await tracingChannel(name).tracePromise(async () => result, data as object | undefined)
    },
    publishSuppressed: async (name, data, result) => {
      await context.with(ROOT_CONTEXT.setValue(SUPPRESS_TRACING_KEY, true), () => {
        return tracingChannel(name).tracePromise(async () => result, data as object | undefined)
      })
    },
  }
}
