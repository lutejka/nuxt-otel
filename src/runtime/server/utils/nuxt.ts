import type { NuxtIslandContext, NuxtRequestEvent, NuxtSSRContext } from '#app'
import { SpanStatusCode, type Tracer } from '@opentelemetry/api'
import {
  ATTR_HTTP_REQUEST_METHOD,
  ATTR_HTTP_ROUTE,
  ATTR_NETWORK_PROTOCOL_NAME,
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

export function registerNuxtChannels(tracer: Tracer, options: Pick<ModuleOptions, 'redactedQueryParams'> = {}) {
  traceChannel<NuxtRequestMessage>('nuxt.request', tracer, {
    skip(data) {
      return isTracingSuppressed() || isInternalRoute(data.event?.path ?? '')
    },
    startUpdate(span, data) {
      const event = data.event
      const path = event.path ?? ''
      const qIndex = path.indexOf('?')
      const pathname = qIndex === -1 ? path : path.slice(0, qIndex)
      const search = qIndex === -1 ? undefined : path.slice(qIndex + 1)
      const route = (event.context as Record<string, { route?: string } | undefined> | undefined)?.matchedRoute?.route

      const redactedUrl = search
        ? `${pathname}?${redactQueryParams(search, options.redactedQueryParams)}`
        : pathname

      span.updateName(`nuxt request ${redactedUrl}`)
      setAttr(span, ATTR_HTTP_REQUEST_METHOD, event.method)
      setAttr(span, ATTR_URL_PATH, pathname)
      setAttr(span, ATTR_NETWORK_PROTOCOL_NAME, 'http')
      if (search) {
        setAttr(span, ATTR_URL_QUERY, redactQueryParams(search, options.redactedQueryParams))
      }
      if (route) {
        setAttr(span, ATTR_HTTP_ROUTE, route)
      }
    },
    beforeEndUpdate(span, data) {
      if (!data.event.node) return
      const statusCode = getResponseStatus(data.event)
      setAttr(span, 'statusCode', statusCode)
      span.setStatus(statusCode < 500 ? { code: SpanStatusCode.OK } : { code: SpanStatusCode.ERROR })
    },
    errorUpdate() {},
  })

  traceChannel<NuxtRenderMessage>('nuxt.render', tracer, {
    skip(data) {
      return isTracingSuppressed() || isInternalRoute(data.ssrContext?.url ?? data.event?.path ?? '')
    },
    startUpdate(span, data) {
      const rawUrl = data.ssrContext?.url ?? data.event?.path ?? ''
      const qIndex = rawUrl.indexOf('?')
      const pathname = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex)
      const search = qIndex === -1 ? '' : rawUrl.slice(qIndex + 1)
      const redactedUrl = search
        ? `${pathname}?${redactQueryParams(search, options.redactedQueryParams)}`
        : pathname
      span.updateName(`nuxt render ${redactedUrl}`)
      setAttr(span, 'url', redactedUrl)
    },
    beforeEndUpdate(span, data) {
      if (!data.event.node) return
      const statusCode = getResponseStatus(data.event)
      setAttr(span, 'statusCode', statusCode)
      span.setStatus(statusCode < 500 ? { code: SpanStatusCode.OK } : { code: SpanStatusCode.ERROR })
    },
    errorUpdate() {},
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
      setAttr(span, 'statusCode', statusCode)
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
