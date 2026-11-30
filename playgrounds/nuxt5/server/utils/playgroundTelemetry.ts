import type { Counter } from '@opentelemetry/api'

let operations: Counter | undefined

/**
 * Shared telemetry handles for the playground API routes so every request
 * shows up in the DevTools traces, logs, and metrics panels.
 *
 * The counter is created lazily on the first request. Creating it at module
 * scope would run before the instrumentation SDK has registered the global
 * meter provider, which silently produces a no-op counter.
 */
export function usePlaygroundTelemetry(namespace: string) {
  const { trace } = useOtelTracer(namespace)
  const logger = useOtelLogger()

  operations ??= useOtelMeter('playground').createCounter('playground.api.operations', {
    description: 'Number of playground API operations',
    unit: '{operation}',
  })

  return { trace, logger, operations }
}
