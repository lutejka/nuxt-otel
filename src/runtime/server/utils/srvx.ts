import { type Span, SpanStatusCode, type Tracer } from '@opentelemetry/api'
import {
  ATTR_CLIENT_ADDRESS,
  ATTR_CLIENT_PORT,
  ATTR_HTTP_REQUEST_METHOD,
  ATTR_HTTP_RESPONSE_STATUS_CODE,
  ATTR_HTTP_ROUTE,
  ATTR_NETWORK_PEER_ADDRESS,
  ATTR_NETWORK_PEER_PORT,
  ATTR_NETWORK_PROTOCOL_NAME,
  ATTR_NETWORK_PROTOCOL_VERSION,
  ATTR_SERVER_ADDRESS,
  ATTR_SERVER_PORT,
  ATTR_URL_PATH,
  ATTR_URL_QUERY,
  ATTR_URL_SCHEME,
  ATTR_USER_AGENT_ORIGINAL,
} from '@opentelemetry/semantic-conventions'
import type { ModuleOptions } from '../../otel/types'
import { isInternalRoute } from './otel-routes'
import { isTracingSuppressed, redactQueryParams, setAttr, setRpcRoute, traceChannel } from './traceChannel'

interface SrvxRequestMessage {
  request: {
    readonly url: string
    readonly method: string
    readonly headers: Headers
    ip?: string
    _url?: URL
    context?: { matchedRoute?: { route?: string } }
    runtime?: {
      node?: {
        req: { httpVersion: string; socket: { remotePort?: number } }
      }
    }
  }
  result: Response
}

interface SrvxMiddlewareMessage extends SrvxRequestMessage {
  middleware: {
    index: number
    handler?: { name?: string }
  }
}

/** Parse the request URL, tolerating malformed values instead of throwing. */
function getSrvxUrl(data: SrvxRequestMessage): URL | undefined {
  if (data.request._url) return data.request._url
  try {
    return new URL(data.request.url)
  } catch {
    return undefined
  }
}

function setSrvxAttributes(span: Span, data: SrvxRequestMessage, redactParams?: string[]) {
  const url = getSrvxUrl(data)
  if (!url) return

  setAttr(span, ATTR_HTTP_REQUEST_METHOD, data.request.method)
  setAttr(span, ATTR_URL_PATH, url.pathname)
  setAttr(span, ATTR_URL_SCHEME, url.protocol.replace(':', ''))
  setAttr(span, ATTR_NETWORK_PROTOCOL_NAME, 'http')
  setAttr(span, ATTR_CLIENT_ADDRESS, data.request.ip)
  setAttr(span, ATTR_SERVER_ADDRESS, url.hostname)
  setAttr(span, ATTR_SERVER_PORT, url.port ? Number(url.port) : undefined)
  setAttr(span, ATTR_NETWORK_PEER_ADDRESS, data.request.ip)
  setAttr(span, ATTR_USER_AGENT_ORIGINAL, data.request.headers.get('User-Agent'))

  if (url.search) {
    setAttr(span, ATTR_URL_QUERY, redactQueryParams(url.search.substring(1), redactParams))
  }

  if (data.request.runtime?.node) {
    setAttr(span, ATTR_NETWORK_PROTOCOL_VERSION, data.request.runtime.node.req.httpVersion)
    setAttr(span, ATTR_CLIENT_PORT, data.request.runtime.node.req.socket.remotePort)
    setAttr(span, ATTR_NETWORK_PEER_PORT, data.request.runtime.node.req.socket.remotePort)
  }
}

/**
 * Name the request span like Nitro's telemetry does: `<method> <route>`. The
 * srvx span wraps the whole request, so h3 only populates `matchedRoute` on the
 * shared request context after the span started; this runs again on
 * completion to pick the route template up for a low-cardinality name (OTEL
 * HTTP semconv), falling back to the concrete path for unmatched requests
 * (static assets, 404s).
 */
function updateRoute(span: Span, data: SrvxRequestMessage) {
  const url = getSrvxUrl(data)
  if (!url) return
  const route = data.request.context?.matchedRoute?.route
  const target = route || url.pathname
  span.updateName(`${data.request.method} ${target}`)
  setAttr(span, ATTR_HTTP_ROUTE, route)
  setRpcRoute(target)
}

export function registerSrvxChannels(tracer: Tracer, options: Pick<ModuleOptions, 'redactedQueryParams'> = {}) {
  traceChannel<SrvxRequestMessage>('srvx.request', tracer, {
    skip(data) {
      const url = getSrvxUrl(data)
      return isTracingSuppressed() || !url || isInternalRoute(url.pathname)
    },
    startUpdate(span, data) {
      setSrvxAttributes(span, data, options.redactedQueryParams)
      updateRoute(span, data)
    },
    errorUpdate: updateRoute,
    beforeEndUpdate(span, data) {
      updateRoute(span, data)
      if (!data.result) return
      const statusCode = data.result.status
      const statusText = data.result.statusText?.trim() ?? undefined
      setAttr(span, ATTR_HTTP_RESPONSE_STATUS_CODE, statusCode)
      span.setStatus(
        statusCode < 500
          ? { code: SpanStatusCode.OK, message: statusText }
          : { code: SpanStatusCode.ERROR, message: statusText },
      )
    },
  })

  traceChannel<SrvxMiddlewareMessage>('srvx.middleware', tracer, {
    skip(data) {
      const url = getSrvxUrl(data)
      return isTracingSuppressed() || !url || isInternalRoute(url.pathname)
    },
    startUpdate(span, data) {
      const handlerName = data.middleware.handler?.name
      span.updateName(`middleware ${handlerName || `#${data.middleware.index}`}`)
      setSrvxAttributes(span, data, options.redactedQueryParams)
      setAttr(span, 'srvx.middleware.index', data.middleware.index)
      setAttr(span, 'srvx.middleware.name', handlerName || undefined)
    },
    beforeEndUpdate(span, data) {
      if (!data.result) return
      const statusCode = data.result.status
      const statusText = data.result.statusText?.trim() ?? undefined
      setAttr(span, ATTR_HTTP_RESPONSE_STATUS_CODE, statusCode)
      span.setStatus(
        statusCode < 500
          ? { code: SpanStatusCode.OK, message: statusText }
          : { code: SpanStatusCode.ERROR, message: statusText },
      )
    },
  })
}
