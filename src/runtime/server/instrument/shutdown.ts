import { diag } from '@opentelemetry/api'

declare global {
  /** Idempotent SDK drain, awaited by the module's `close` hook. */
  var __nuxtOtelDrain: (() => Promise<void>) | undefined
}

/**
 * Drains the SDK started by the runtime preset. No-op when no SDK is running
 * (e.g. `instrument: false` or a non-Node runtime), so callers can await it
 * unconditionally.
 */
export function drainOtel(): Promise<void> | undefined {
  return globalThis.__nuxtOtelDrain?.()
}

const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const

/**
 * The SDK registers no shutdown handlers itself, so wire `shutdown` to the two
 * ways a server stops:
 *
 * - the Nuxt `close` hook awaits `globalThis.__nuxtOtelDrain` (dev and
 *   `nuxt preview`, where the CLI exits as soon as the hooks are done),
 * - process signal handlers drain before the process exits (a built server run
 *   as `node .output/server/index.mjs`, which has no Nuxt hooks).
 */
export function registerOtelShutdown(shutdown: () => Promise<void>): () => Promise<void> {
  // Memoized: the close hook and a signal handler can both fire for one stop.
  let drained: Promise<void> | undefined
  const drain = () => {
    drained ??= shutdown().catch((error) => {
      diag.error('nuxt-otel: failed to drain telemetry on shutdown', error)
    })
    return drained
  }
  globalThis.__nuxtOtelDrain = drain

  if (typeof process === 'undefined') {
    return drain
  }

  for (const signal of SHUTDOWN_SIGNALS) {
    const onSignal = () => {
      void drain().finally(() => {
        process.off(signal, onSignal)
        // With no listener left, the default action (terminate) no longer
        // applies, so exit explicitly. Other listeners (e.g. the Nuxt CLI's)
        // still run their own teardown.
        if (process.listenerCount(signal) === 0) {
          process.exit()
        }
      })
    }
    process.on(signal, onSignal)
  }

  return drain
}
