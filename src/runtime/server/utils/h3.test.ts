import { SpanStatusCode } from '@opentelemetry/api'
import type { H3Event } from 'h3'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHarness } from '../../../test/harness'
import { registerH3Channels } from './h3'

interface FakeEventOptions {
  method?: string
  route?: string
  statusCode?: number
  statusMessage?: string
  headers?: Record<string, string>
  withNode?: boolean
}

/** Duck-typed h3 event; the real h3 helpers only read these fields. */
function createEvent(path: string, options: FakeEventOptions = {}): H3Event {
  const headers: Record<string, string> = {
    host: 'localhost:3000',
    'user-agent': 'vitest',
    'x-forwarded-for': '9.9.9.9',
    ...options.headers,
  }
  return {
    path,
    method: options.method ?? 'GET',
    context: options.route ? { matchedRoute: { route: options.route } } : {},
    node: options.withNode === false
      ? undefined
      : {
        req: {
          httpVersion: '1.1',
          headers,
          socket: { remoteAddress: '127.0.0.1', remotePort: 4321 },
          connection: {},
        },
        res: {
          statusCode: options.statusCode ?? 200,
          statusMessage: options.statusMessage ?? 'OK',
        },
      },
  } as unknown as H3Event
}

const harness = createHarness()
beforeAll(() => registerH3Channels(harness.tracer))
beforeEach(() => harness.exporter.reset())

describe('h3.request channel', () => {
  it('sets HTTP attributes and prefers the matched route template', async () => {
    await harness.publish('h3.request', {
      event: createEvent('/api/users/42?page=2&sig=abc', { route: '/api/users/:id' }),
      type: 'route',
    })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('GET /api/users/:id')
    expect(span!.attributes).toMatchObject({
      'http.request.method': 'GET',
      'url.path': '/api/users/42',
      'url.query': 'page=2&sig=[REDACTED]',
      'url.scheme': 'http',
      'network.protocol.name': 'http',
      'network.protocol.version': '1.1',
      'server.address': 'localhost',
      'server.port': 3000,
      'client.address': '9.9.9.9',
      'client.port': 4321,
      'network.peer.address': '9.9.9.9',
      'network.peer.port': 4321,
      'user_agent.original': 'vitest',
      'h3.handler_type': 'route',
      'http.route': '/api/users/:id',
      'http.response.status_code': 200,
    })
    expect(span!.status.code).toBe(SpanStatusCode.OK)
  })

  it('falls back to the concrete path and prefixes middleware spans', async () => {
    await harness.publish('h3.request', {
      event: createEvent('/about', { method: 'HEAD' }),
      type: 'middleware',
    })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('middleware HEAD /about')
    expect(span!.attributes).not.toHaveProperty('http.route')
  })

  it('splits host and port for hosts with an explicit port', async () => {
    await harness.publish('h3.request', {
      event: createEvent('/', { headers: { host: 'example.com:8080' } }),
      type: 'route',
    })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.attributes).toMatchObject({
      'server.address': 'example.com',
      'server.port': 8080,
    })
  })

  it('defaults the port to 80 for hosts without one', async () => {
    await harness.publish('h3.request', {
      event: createEvent('/', { headers: { host: 'example.com' } }),
      type: 'route',
    })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.attributes).toMatchObject({
      'server.address': 'example.com',
      'server.port': 80,
    })
  })

  it('marks server errors as ERROR with the status text', async () => {
    await harness.publish('h3.request', {
      event: createEvent('/boom', { statusCode: 500, statusMessage: 'Internal Server Error' }),
      type: 'route',
    })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.status).toEqual({ code: SpanStatusCode.ERROR, message: 'Internal Server Error' })
  })

  it('handles events without a node request', async () => {
    await harness.publish('h3.request', {
      event: createEvent('/plain', { withNode: false }),
      type: 'route',
    })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('GET /plain')
    expect(span!.attributes).not.toHaveProperty('server.address')
    expect(span!.attributes).not.toHaveProperty('http.response.status_code')
  })

  it('skips internal routes', async () => {
    await harness.publish('h3.request', {
      event: createEvent('/__opentelemetry-ingest'),
      type: 'route',
    })

    expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
  })

  it('skips spans when tracing is suppressed', async () => {
    await harness.publishSuppressed('h3.request', {
      event: createEvent('/'),
      type: 'route',
    })

    expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
  })
})
