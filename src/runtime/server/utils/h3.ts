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
import {
  getRequestHeader,
  getRequestHost,
  getRequestIP,
  getRequestProtocol,
  getResponseStatus,
  getResponseStatusText,
} from 'h3'
import type { H3Event } from 'h3'
import type { ModuleOptions } from '../../otel/types'
import { isInternalRoute } from './otel-routes'
import { isTracingSuppressed, redactQueryParams, setAttr, setRpcRoute, traceChannel } from './traceChannel'

interface H3RequestMessage {
  event: H3Event
  type: 'route' | 'middleware'
}

/** Extract the matched route template from an h3 event context, if available. */
function getMatchedRoute(event: H3Event): string | undefined {
  const ctx = event.context as Record<string, { route?: string } | undefined>
  return ctx?.matchedRoute?.route
}

function getPathname(event: H3Event): string {
  const path = event.path
  const qIndex = path.indexOf('?')
  return qIndex === -1 ? path : path.slice(0, qIndex)
}

/**
 * Name the span like Nitro's telemetry does: `[middleware ]<method> <route>`,
 * preferring the matched route template (`/users/:id`) so it stays
 * low-cardinality per OTEL HTTP semconv, and falling back to the concrete path
 * when the request didn't match a route (404, middleware-only). Called again
 * on completion in case the route was matched while the handler ran.
 */
function updateRoute(span: Span, data: H3RequestMessage) {
  const event = data.event
  const route = getMatchedRoute(event)
  const target = route || getPathname(event)
  span.updateName(data.type === 'middleware' ? `middleware ${event.method} ${target}` : `${event.method} ${target}`)
  setAttr(span, ATTR_HTTP_ROUTE, route)
  setRpcRoute(target)
}

export function registerH3Channels(tracer: Tracer, options: Pick<ModuleOptions, 'redactedQueryParams'> = {}) {
  traceChannel<H3RequestMessage>('h3.request', tracer, {
    skip(data) {
      return isTracingSuppressed() || isInternalRoute(data.event.path ?? '')
    },
    startUpdate(span, data) {
      const event = data.event
      const path = event.path
      const qIndex = path.indexOf('?')
      const pathname = getPathname(event)
      const search = qIndex === -1 ? undefined : path.slice(qIndex + 1)

      setAttr(span, ATTR_HTTP_REQUEST_METHOD, event.method)
      setAttr(span, ATTR_URL_PATH, pathname)
      setAttr(span, ATTR_NETWORK_PROTOCOL_NAME, 'http')
      setAttr(span, 'h3.handler_type', data.type)
      updateRoute(span, data)

      if (search) {
        setAttr(span, ATTR_URL_QUERY, redactQueryParams(search, options.redactedQueryParams))
      }

      if (event.node) {
        const node = event.node
        setAttr(span, ATTR_URL_SCHEME, getRequestProtocol(event))
        setAttr(span, ATTR_NETWORK_PROTOCOL_VERSION, node.req.httpVersion)

        const host = getRequestHost(event)
        const colon = host.lastIndexOf(':')
        setAttr(span, ATTR_SERVER_ADDRESS, colon === -1 ? host : host.slice(0, colon))
        setAttr(span, ATTR_SERVER_PORT, colon === -1 ? 80 : Number(host.slice(colon + 1)))

        const ip = getRequestIP(event, { xForwardedFor: true })
        setAttr(span, ATTR_CLIENT_ADDRESS, ip)
        setAttr(span, ATTR_NETWORK_PEER_ADDRESS, ip)
        setAttr(span, ATTR_CLIENT_PORT, node.req.socket.remotePort)
        setAttr(span, ATTR_NETWORK_PEER_PORT, node.req.socket.remotePort)
        setAttr(span, ATTR_USER_AGENT_ORIGINAL, getRequestHeader(event, 'User-Agent'))
      }
    },
    errorUpdate: updateRoute,
    beforeEndUpdate(span, data) {
      updateRoute(span, data)
      if (!data.event.node) return
      const statusCode = getResponseStatus(data.event)
      const statusText = getResponseStatusText(data.event)?.trim() ?? undefined
      setAttr(span, ATTR_HTTP_RESPONSE_STATUS_CODE, statusCode)
      span.setStatus(
        statusCode < 500
          ? { code: SpanStatusCode.OK, message: statusText }
          : { code: SpanStatusCode.ERROR, message: statusText },
      )
    },
  })
}
