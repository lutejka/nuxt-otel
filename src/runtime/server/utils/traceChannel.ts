import { type Context, context, type Span, type SpanKind, SpanStatusCode, trace, type Tracer } from '@opentelemetry/api'
import { getRPCMetadata, RPCType } from '@opentelemetry/core'
import type { AsyncLocalStorage } from 'node:async_hooks'
import { tracingChannel as createTracingChannel } from 'node:diagnostics_channel'

/**
 * Context key marking a request (or nested operation) whose tracing has been
 * suppressed (e.g. internal devtools/ingest routes). Nested channels and the
 * `useOtelTracer` composable check this to avoid creating spans.
 */
export const SUPPRESS_TRACING_KEY = Symbol.for('nuxt-otel.suppress')

/**
 * Query parameters redacted when `redactedQueryParams` is not set. Mirrors the
 * default list of `@opentelemetry/instrumentation-http`, which does not export it.
 */
export const DEFAULT_REDACTED_QUERY_PARAMS = [
  'sig',
  'Signature',
  'AWSAccessKeyId',
  'X-Goog-Signature',
  'X-Amz-Signature',
  'X-Amz-Credential',
  'X-Amz-Security-Token',
]

/**
 * Redact sensitive query parameters from a query string.
 * Replaces the value of any matching param (case-insensitive) with `[REDACTED]`.
 * Falls back to `DEFAULT_REDACTED_QUERY_PARAMS` when no list is given; an
 * empty list disables redaction.
 */
export function redactQueryParams(
  query: string,
  paramsToRedact: string[] = DEFAULT_REDACTED_QUERY_PARAMS,
): string {
  if (paramsToRedact.length === 0) {
    return query
  }

  const lowerRedact = new Set(paramsToRedact.map(p => p.toLowerCase()))
  const parts = query.split('&')
  const redacted = parts.map(part => {
    const eqIndex = part.indexOf('=')
    if (eqIndex === -1) {
      return part
    }
    const key = part.slice(0, eqIndex)
    if (lowerRedact.has(key.toLowerCase())) {
      return `${key}=[REDACTED]`
    }
    return part
  })
  return redacted.join('&')
}

/** Whether tracing is suppressed in the currently active context. */
export function isTracingSuppressed(): boolean {
  return context.active().getValue(SUPPRESS_TRACING_KEY) === true
}

/** OTel's async-hooks context manager keeps its store in a private ALS. */
function getContextStore(): AsyncLocalStorage<Context> | undefined {
  return (
    context as unknown as {
      _getContextManager(): { _asyncLocalStorage?: AsyncLocalStorage<Context> } | undefined
    }
  )._getContextManager()?._asyncLocalStorage
}

/**
 * Make `ctx` the active OpenTelemetry context for the current async scope and
 * everything it spawns.
 *
 * Unlike `context.with`, this persists after the caller returns, which is what
 * lets a request-scoped root span (established from a Nitro `request` hook)
 * remain active while the h3 dispatch loop later runs the individual
 * middleware/route handlers.
 */
export function enterWithContext(ctx: Context): void {
  getContextStore()?.enterWith(ctx)
}

export function setAttr(span: Span, key: string, value: unknown) {
  if (value !== null && value !== undefined) {
    span.setAttribute(key, value as number | string | boolean)
  }
}

/**
 * Publish the matched route template to the active RPC metadata. Node's HTTP
 * instrumentation reads it when the response closes and renames its parent
 * server span to `METHOD <route>` (otherwise it keeps just the method name).
 * The metadata lives on a `Symbol.for` context key, so this works even when
 * the host app resolves a different copy of `@opentelemetry/core`.
 */
export function setRpcRoute(route: string): void {
  const metadata = getRPCMetadata(context.active())
  if (metadata?.type === RPCType.HTTP) {
    metadata.route = route
  }
}

/**
 * Fallback trace roots for requests that have no active parent span.
 *
 * The `srvx.request` channel is published before this module subscribes to it
 * on the first request after a (re)start (Nitro loads the app lazily), and no
 * HTTP server span exists when the HTTP instrumentation is not patching. In
 * both cases the sibling `h3.request` spans of one request (each middleware,
 * then the route) would each start their own trace. The first parentless span
 * of a request becomes the root its siblings attach to, keyed by the request
 * object (`event` for h3/nuxt, `request` for srvx).
 */
const requestRoots = new WeakMap<object, Context>()

function getRequestKey(data: unknown): object | undefined {
  const { event, request } = (data ?? {}) as { event?: unknown; request?: unknown }
  const key = event ?? request
  return typeof key === 'object' && key !== null ? key : undefined
}

export function traceChannel<T>(
  channelName: string,
  tracer: Tracer,
  {
    startUpdate,
    beforeEndUpdate,
    errorUpdate,
    skip,
    kind,
  }: {
    startUpdate?: (span: Span, data: T) => void
    beforeEndUpdate?: (span: Span, data: T) => void
    errorUpdate?: (span: Span, data: T) => void
    skip?: (data: T) => boolean
    /** Span kind; defaults to INTERNAL. */
    kind?: SpanKind
  },
) {
  const contextStore = getContextStore()
  if (!contextStore) {
    console.warn('Propagation will not work without asyncLocalStorage')
    return
  }
  const channel = createTracingChannel(channelName)
  channel.start.bindStore(contextStore, (rawData) => {
    const data = rawData as T
    if (skip?.(data)) {
      // Propagate suppression to nested channels/composables in this request
      // so that, e.g., `nuxt.plugin` spans are skipped once `nuxt.render` is.
      return context.active().setValue(SUPPRESS_TRACING_KEY, true)
    }
    const activeContext = context.active()
    const hasParent = trace.getSpan(activeContext) !== undefined
    const requestKey = hasParent ? undefined : getRequestKey(data)
    const parentContext = (requestKey && requestRoots.get(requestKey)) || activeContext
    const span = tracer.startSpan(channelName, { kind }, parentContext)
    startUpdate?.(span, data)
    ;(rawData as Record<string, unknown>).span = span
    const spanContext = trace.setSpan(parentContext, span)
    if (requestKey && !requestRoots.has(requestKey)) {
      requestRoots.set(requestKey, spanContext)
    }
    return spanContext
  })
  channel.subscribe({
    start() {},
    asyncStart() {},
    asyncEnd(data) {
      const { span, ...restData } = data as T & { span?: Span & { status: { code: SpanStatusCode } } }
      if (!span) return
      beforeEndUpdate?.(span, restData as T)
      // OK is final in the SDK, so only default to it when beforeEndUpdate()
      // (or user code) has not set a status.
      if (span.status?.code === SpanStatusCode.UNSET) {
        span.setStatus({ code: SpanStatusCode.OK })
      }
      span.end()
    },
    end() {},
    error(data) {
      const { span, error, ...restData } = data as T & {
        span?: Span & { status: { code: SpanStatusCode } }
        error?: Error
      }
      if (!span) return
      errorUpdate?.(span, restData as T)
      if (error) span.recordException(error)
      // set span status to error when it was not set in errorUpdate()
      if (span.status?.code === SpanStatusCode.UNSET) {
        span.setStatus({ code: SpanStatusCode.ERROR })
      }
      span.end()
      // A rejected `tracePromise` publishes `asyncEnd` right after `error`;
      // drop the span so it isn't ended a second time there.
      delete (data as Record<string, unknown>).span
    },
  })
}
