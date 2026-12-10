import type { NuxtRequestEvent, NuxtSSRContext } from '#app'
import { SpanStatusCode } from '@opentelemetry/api'
import type { H3Event } from 'h3'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHarness } from '../../../test/harness'
import { registerNuxtChannels } from './nuxt'

interface FakeEventOptions {
  method?: string
  route?: string
  statusCode?: number
  withNode?: boolean
}

function createEvent(path: string, options: FakeEventOptions = {}): H3Event {
  return {
    path,
    method: options.method ?? 'GET',
    context: options.route ? { matchedRoute: { route: options.route } } : {},
    node: options.withNode === false
      ? undefined
      : {
        req: {
          httpVersion: '1.1',
          headers: { host: 'localhost:3000' },
          socket: { remoteAddress: '127.0.0.1', remotePort: 4321 },
          connection: {},
        },
        res: { statusCode: options.statusCode ?? 200, statusMessage: 'OK' },
      },
  } as unknown as H3Event
}

const harness = createHarness()
beforeAll(() => registerNuxtChannels(harness.tracer))
beforeEach(() => harness.exporter.reset())

describe('nuxt channels', () => {
  describe('nuxt.request', () => {
    it('names the span with the redacted URL and records attributes', async () => {
      await harness.publish('nuxt.request', {
        event: createEvent('/api/users/42?sig=abc&page=2', { route: '/api/users/:id' }) as NuxtRequestEvent,
      })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt request /api/users/42?sig=[REDACTED]&page=2')
      expect(span!.attributes).toMatchObject({
        'http.request.method': 'GET',
        'url.path': '/api/users/42',
        'url.query': 'sig=[REDACTED]&page=2',
        'network.protocol.name': 'http',
        'http.route': '/api/users/:id',
        statusCode: 200,
      })
      expect(span!.status.code).toBe(SpanStatusCode.OK)
    })

    it('marks server errors as ERROR', async () => {
      await harness.publish('nuxt.request', {
        event: createEvent('/boom', { statusCode: 500 }) as NuxtRequestEvent,
      })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.status.code).toBe(SpanStatusCode.ERROR)
    })

    it('skips status handling for events without a node request', async () => {
      await harness.publish('nuxt.request', {
        event: createEvent('/plain', { withNode: false }) as NuxtRequestEvent,
      })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt request /plain')
      expect(span!.attributes).not.toHaveProperty('statusCode')
    })

    it('skips internal routes', async () => {
      await harness.publish('nuxt.request', {
        event: createEvent('/__opentelemetry-ingest') as NuxtRequestEvent,
      })

      expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
    })
  })

  describe('nuxt.render', () => {
    it('names the span from the SSR context URL', async () => {
      const event = createEvent('/checkout')
      await harness.publish('nuxt.render', {
        event,
        ssrContext: { url: '/checkout?sig=abc' } as NuxtSSRContext,
      })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt render /checkout?sig=[REDACTED]')
      expect(span!.attributes).toMatchObject({ url: '/checkout?sig=[REDACTED]', statusCode: 200 })
    })

    it('falls back to the event path and handles missing URLs', async () => {
      await harness.publish('nuxt.render', {
        event: createEvent('/fallback'),
        ssrContext: {} as NuxtSSRContext,
      })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt render /fallback')
    })

    it('skips internal routes', async () => {
      await harness.publish('nuxt.render', {
        event: createEvent('/__otel/debug'),
        ssrContext: {} as NuxtSSRContext,
      })

      expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
    })
  })

  describe('nuxt.island', () => {
    it('names the span after the island component', async () => {
      await harness.publish('nuxt.island', {
        event: createEvent('/__nuxt_island'),
        ssrContext: {} as NuxtSSRContext,
        islandContext: { name: 'MyCard', id: 'abc123' },
      })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt island MyCard')
      expect(span!.attributes).toMatchObject({ component: 'MyCard', id: 'abc123' })
    })

    it('falls back to the island id when there is no name', async () => {
      await harness.publish('nuxt.island', {
        event: createEvent('/__nuxt_island'),
        ssrContext: {} as NuxtSSRContext,
        islandContext: { id: 'xyz' },
      })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt island xyz')
    })

    it('skips internal routes', async () => {
      await harness.publish('nuxt.island', {
        event: createEvent('/__nuxt-otel/x'),
        ssrContext: {} as NuxtSSRContext,
        islandContext: { id: 'xyz' },
      })

      expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
    })
  })

  describe('nuxt.data', () => {
    it('names the span after the data key', async () => {
      await harness.publish('nuxt.data', { key: 'users', functionName: 'getUsers' })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt data users')
      expect(span!.attributes).toMatchObject({ key: 'users', functionName: 'getUsers' })
    })
  })

  describe('nuxt.plugin', () => {
    it('records the plugin name, parallel flag, and dependencies', async () => {
      await harness.publish('nuxt.plugin', {
        plugin: { name: 'auth', parallel: true, dependsOn: ['session'] },
      })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt plugin auth')
      expect(span!.attributes).toMatchObject({
        'nuxt.plugin.name': 'auth',
        'nuxt.plugin.parallel': true,
        'nuxt.plugin.dependsOn': ['session'],
      })
    })

    it('defaults anonymous plugins', async () => {
      await harness.publish('nuxt.plugin', { plugin: {} })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt plugin unknown')
      expect(span!.attributes).toMatchObject({
        'nuxt.plugin.name': 'unknown',
        'nuxt.plugin.parallel': false,
        'nuxt.plugin.dependsOn': [],
      })
    })
  })

  describe('nuxt.hook', () => {
    it('names the span after the hook', async () => {
      await harness.publish('nuxt.hook', { name: 'app:rendered', args: [] })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt hook app:rendered')
      expect(span!.attributes).toMatchObject({ 'nuxt.hook.name': 'app:rendered' })
    })
  })

  describe('nuxt.middleware', () => {
    it('records the middleware name, path, and scope', async () => {
      await harness.publish('nuxt.middleware', {
        middleware: { name: 'auth', path: '/auth', global: true },
      })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt middleware auth')
      expect(span!.attributes).toMatchObject({
        'nuxt.middleware.name': 'auth',
        'nuxt.middleware.path': '/auth',
        'nuxt.middleware.global': true,
      })
    })

    it('defaults anonymous middleware', async () => {
      await harness.publish('nuxt.middleware', { middleware: {} })

      const [span] = harness.exporter.getFinishedSpans()
      expect(span!.name).toBe('nuxt middleware anonymous')
      expect(span!.attributes).not.toHaveProperty('nuxt.middleware.path')
    })
  })
})
