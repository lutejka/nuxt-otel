import type { NuxtIslandContext, NuxtRequestEvent, NuxtSSRContext } from '#app'
import { type Span, SpanStatusCode, type Tracer } from '@opentelemetry/api'
import {
  ATTR_HTTP_REQUEST_METHOD,
  ATTR_HTTP_RESPONSE_STATUS_CODE,
  ATTR_HTTP_ROUTE,
  ATTR_NETWORK_PROTOCOL_NAME,
  ATTR_URL_FULL,
  ATTR_URL_PATH,
  ATTR_URL_QUERY,
} from '@opentelemetry/semantic-conventions'
import type { H3Event } from 'h3'
import { getResponseStatus } from 'h3'
import type { ModuleOptions } from '../../otel/types'
import { isInternalRoute } from './otel-routes'
import { isTracingSuppressed, redactQueryParams, setAttr, traceChannel } from './traceChannel'

interface NuxtRequestMessage {
  event: NuxtRequestEvent
}

interface NuxtRenderMessage {
  event: H3Event
  ssrContext: NuxtSSRContext
  streaming?: boolean
}

interface NuxtIslandMessage {
  event: H3Event
  ssrContext: NuxtSSRContext
  islandContext: NuxtIslandContext
}

interface NuxtDataMessage {
  key: string
  functionName: string
}

interface NuxtPluginMessage {
  plugin: {
    name?: string
    parallel?: boolean
    dependsOn?: string[]
  }
}

interface NuxtHookMessage {
  name: string
  args: unknown[]
}

interface NuxtMiddlewareMessage {
  middleware: {
    name?: string
    path?: string | boolean
    global?: boolean
  }
}

/** Extract the matched route template from an event context, if available. */
function getMatchedRoute(event: { context?: unknown } | undefined): string | undefined {
  return (event?.context as Record<string, { route?: string } | undefined> | undefined)?.matchedRoute?.route
}

/** Split an absolute URL or path (dropping query/hash) into pathname and search. */
function splitUrl(url: string): { pathname: string; search?: string } {
  const qIndex = url.indexOf('?')
  return qIndex === -1
    ? { pathname: url }
    : { pathname: url.slice(0, qIndex), search: url.slice(qIndex + 1) }
}

/**
 * Name request-like spans `nuxt <phase> <path>` with the concrete request
 * pathname (query stripped). The matched route template is deliberately not
 * part of the name: Nuxt serves pages through a catch-all route, so every
 * page matches `/**` and the template carries no information. When h3 does
 * match a template, it is recorded on the `http.route` attribute instead.
 */
function updateSpanName(span: Span, phase: 'request' | 'render', url: string) {
  const { pathname } = splitUrl(url)
  span.updateName(`nuxt ${phase} ${pathname}`)
}

export function registerNuxtChannels(tracer: Tracer, options: Pick<ModuleOptions, 'redactedQueryParams'> = {}) {
  traceChannel<NuxtRequestMessage>('nuxt.request', tracer, {
    skip(data) {
      return isTracingSuppressed() || isInternalRoute(data.event?.path ?? '')
    },
    startUpdate(span, data) {
      const event = data.event
      const { pathname, search } = splitUrl(event.path ?? '')

      updateSpanName(span, 'request', event.path ?? '')
      setAttr(span, ATTR_HTTP_REQUEST_METHOD, event.method)
      setAttr(span, ATTR_URL_PATH, pathname)
      setAttr(span, ATTR_NETWORK_PROTOCOL_NAME, 'http')
      setAttr(span, ATTR_HTTP_ROUTE, getMatchedRoute(event))
      if (search) {
        setAttr(span, ATTR_URL_QUERY, redactQueryParams(search, options.redactedQueryParams))
      }
    },
    beforeEndUpdate(span, data) {
      // h3 only populates `matchedRoute` while the handler runs, so pick the
      // template up here for the attribute.
      setAttr(span, ATTR_HTTP_ROUTE, getMatchedRoute(data.event))
      if (!data.event.node) return
      const statusCode = getResponseStatus(data.event)
      setAttr(span, ATTR_HTTP_RESPONSE_STATUS_CODE, statusCode)
      span.setStatus(statusCode < 500 ? { code: SpanStatusCode.OK } : { code: SpanStatusCode.ERROR })
    },
    errorUpdate(span, data) {
      setAttr(span, ATTR_HTTP_ROUTE, getMatchedRoute(data.event))
    },
  })

  traceChannel<NuxtRenderMessage>('nuxt.render', tracer, {
    skip(data) {
      return isTracingSuppressed() || isInternalRoute(data.ssrContext?.url ?? data.event?.path ?? '')
    },
    startUpdate(span, data) {
      const rawUrl = data.ssrContext?.url ?? data.event?.path ?? ''
      const { pathname, search } = splitUrl(rawUrl)
      const redactedUrl = search
        ? `${pathname}?${redactQueryParams(search, options.redactedQueryParams)}`
        : pathname

      updateSpanName(span, 'render', rawUrl)
      setAttr(span, ATTR_HTTP_ROUTE, getMatchedRoute(data.event))
      setAttr(span, ATTR_URL_FULL, redactedUrl)
    },
    beforeEndUpdate(span, data) {
      setAttr(span, ATTR_HTTP_ROUTE, getMatchedRoute(data.event))
      if (!data.event.node) return
      const statusCode = getResponseStatus(data.event)
      setAttr(span, ATTR_HTTP_RESPONSE_STATUS_CODE, statusCode)
      span.setStatus(statusCode < 500 ? { code: SpanStatusCode.OK } : { code: SpanStatusCode.ERROR })
    },
    errorUpdate(span, data) {
      setAttr(span, ATTR_HTTP_ROUTE, getMatchedRoute(data.event))
    },
  })

  traceChannel<NuxtIslandMessage>('nuxt.island', tracer, {
    skip(data) {
      return isTracingSuppressed() || isInternalRoute(data.event?.path ?? data.ssrContext?.url ?? '')
    },
    startUpdate(span, data) {
      span.updateName(`nuxt island ${data.islandContext.name ?? data.islandContext.id ?? ''}`)
      setAttr(span, 'component', data.islandContext.name)
      setAttr(span, 'id', data.islandContext.id)
    },
    beforeEndUpdate(span, data) {
      if (!data.event.node) return
      const statusCode = getResponseStatus(data.event)
      setAttr(span, ATTR_HTTP_RESPONSE_STATUS_CODE, statusCode)
      span.setStatus(statusCode < 500 ? { code: SpanStatusCode.OK } : { code: SpanStatusCode.ERROR })
    },
  })

  traceChannel<NuxtDataMessage>('nuxt.data', tracer, {
    skip() {
      return isTracingSuppressed()
    },
    startUpdate(span, data) {
      span.updateName(`nuxt data ${data.key}`)
      setAttr(span, 'key', data.key)
      setAttr(span, 'functionName', data.functionName)
    },
  })

  traceChannel<NuxtPluginMessage>('nuxt.plugin', tracer, {
    skip() {
      return isTracingSuppressed()
    },
    startUpdate(span, data) {
      span.updateName(`nuxt plugin ${data.plugin.name || 'unknown'}`)
      setAttr(span, 'nuxt.plugin.name', data.plugin.name || 'unknown')
      setAttr(span, 'nuxt.plugin.parallel', !!data.plugin.parallel)
      setAttr(span, 'nuxt.plugin.dependsOn', data.plugin.dependsOn || [])
    },
  })

  traceChannel<NuxtHookMessage>('nuxt.hook', tracer, {
    skip() {
      return isTracingSuppressed()
    },
    startUpdate(span, data) {
      span.updateName(`nuxt hook ${data.name}`)
      setAttr(span, 'nuxt.hook.name', data.name)
    },
  })

  traceChannel<NuxtMiddlewareMessage>('nuxt.middleware', tracer, {
    skip() {
      return isTracingSuppressed()
    },
    startUpdate(span, data) {
      const mwName = data.middleware.name || 'anonymous'
      span.updateName(`nuxt middleware ${mwName}`)
      setAttr(span, 'nuxt.middleware.name', mwName)
      setAttr(span, 'nuxt.middleware.path', data.middleware.path)
      setAttr(span, 'nuxt.middleware.global', data.middleware.global)
    },
  })
}
