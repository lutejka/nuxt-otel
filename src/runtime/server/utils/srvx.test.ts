import { context, ROOT_CONTEXT, SpanStatusCode } from '@opentelemetry/api'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHarness } from '../../../test/harness'
import { registerSrvxChannels } from './srvx'
import { SUPPRESS_TRACING_KEY } from './traceChannel'

interface SrvxRequestOverrides {
  url?: string
  method?: string
  ip?: string
  withRuntime?: boolean
  route?: string
  result?: { status: number; statusText?: string } | undefined
  headers?: Record<string, string>
}

/**
 * Build an srvx request message. The response travels as the traced promise's
 * resolved value because `tracePromise` assigns it to `context.result`, which
 * is exactly where the real srvx message carries the response.
 */
function createSrvxRequest(overrides: SrvxRequestOverrides = {}) {
  const result = 'result' in overrides ? overrides.result : { status: 200, statusText: 'OK' }
  return {
    result,
    message: {
      request: {
        url: overrides.url ?? 'https://example.com:8443/api/users?page=2&sig=abc',
        method: overrides.method ?? 'GET',
        headers: new Headers(overrides.headers ?? { 'User-Agent': 'vitest' }),
        ip: overrides.ip ?? '9.8.7.6',
        ...(overrides.withRuntime === false
          ? {}
          : { runtime: { node: { req: { httpVersion: '1.1', socket: { remotePort: 51234 } } } } }),
        ...(overrides.route ? { context: { matchedRoute: { route: overrides.route } } } : {}),
      },
    },
  }
}

function publishRequest(overrides: SrvxRequestOverrides = {}) {
  const { result, message } = createSrvxRequest(overrides)
  return harness.publish('srvx.request', message, result)
}

function publishMiddleware(
  overrides: SrvxRequestOverrides & { middleware: { index: number; handler?: { name?: string } } },
) {
  const { result, message } = createSrvxRequest(overrides)
  return harness.publish('srvx.middleware', { ...message, middleware: overrides.middleware }, result)
}

const harness = createHarness()
beforeAll(() => registerSrvxChannels(harness.tracer))
beforeEach(() => harness.exporter.reset())

describe('srvx.request channel', () => {
  it('sets HTTP semantic-convention attributes and names the span', async () => {
    await publishRequest()

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('GET /api/users')
    expect(span!.attributes).toMatchObject({
      'http.request.method': 'GET',
      'url.path': '/api/users',
      'url.scheme': 'https',
      'url.query': 'page=2&sig=[REDACTED]',
      'network.protocol.name': 'http',
      'network.protocol.version': '1.1',
      'client.address': '9.8.7.6',
      'client.port': 51234,
      'server.address': 'example.com',
      'server.port': 8443,
      'network.peer.address': '9.8.7.6',
      'network.peer.port': 51234,
      'user_agent.original': 'vitest',
      'http.response.status_code': 200,
    })
    expect(span!.status.code).toBe(SpanStatusCode.OK)
  })

  it('prefers the matched route template in the span name', async () => {
    await publishRequest({ route: '/api/users/:id' })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('GET /api/users/:id')
    expect(span!.attributes).toMatchObject({ 'http.route': '/api/users/:id' })
  })

  it('marks server errors as ERROR with the status text', async () => {
    await publishRequest({ result: { status: 503, statusText: 'Service Unavailable' } })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.status).toEqual({ code: SpanStatusCode.ERROR, message: 'Service Unavailable' })
  })

  it('leaves the status unset when no result was produced', async () => {
    await publishRequest({ result: undefined })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.attributes).not.toHaveProperty('http.response.status_code')
    expect(span!.status.code).toBe(SpanStatusCode.OK)
  })

  it('omits port attributes for URLs without an explicit port', async () => {
    await publishRequest({ url: 'http://example.com/health', withRuntime: false })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.attributes).toMatchObject({ 'url.scheme': 'http' })
    expect(span!.attributes).not.toHaveProperty('server.port')
    expect(span!.attributes).not.toHaveProperty('network.protocol.version')
  })

  it('parses a pre-resolved _url when the raw url is malformed', async () => {
    await harness.publish(
      'srvx.request',
      {
        request: {
          url: 'not-a-url',
          method: 'POST',
          headers: new Headers(),
          _url: new URL('http://internal:3000/submit'),
        },
      },
      { status: 201 },
    )

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('POST /submit')
    expect(span!.attributes).toMatchObject({ 'server.address': 'internal', 'server.port': 3000 })
  })

  it('skips internal and malformed requests', async () => {
    await publishRequest({ url: '/__opentelemetry-ingest' })
    await publishRequest({ url: 'not-a-url', headers: {} })

    expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
  })

  it('skips spans when tracing is suppressed', async () => {
    await harness.publishSuppressed('srvx.request', createSrvxRequest().message, { status: 200 })

    expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
  })
})

describe('srvx.middleware channel', () => {
  it('names the span after the handler and records index and name', async () => {
    await publishMiddleware({ middleware: { index: 1, handler: { name: 'cors' } } })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('middleware cors')
    expect(span!.attributes).toMatchObject({
      'srvx.middleware.index': 1,
      'srvx.middleware.name': 'cors',
      'http.response.status_code': 200,
    })
    expect(span!.status.code).toBe(SpanStatusCode.OK)
  })

  it('falls back to the middleware index when the handler is anonymous', async () => {
    await publishMiddleware({ middleware: { index: 3 } })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('middleware #3')
    expect(span!.attributes).not.toHaveProperty('srvx.middleware.name')
  })

  it('marks server errors as ERROR', async () => {
    await publishMiddleware({
      result: { status: 500, statusText: 'Internal Server Error' },
      middleware: { index: 0, handler: { name: 'boom' } },
    })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.status.code).toBe(SpanStatusCode.ERROR)
  })

  it('leaves the status unset when the middleware produced no result', async () => {
    await publishMiddleware({ result: undefined, middleware: { index: 0 } })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.status.code).toBe(SpanStatusCode.OK)
  })

  it('skips internal routes', async () => {
    await publishMiddleware({ url: '/__otel/debug', middleware: { index: 0 } })

    expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
  })

  it('skips spans when tracing is suppressed', async () => {
    await context.with(ROOT_CONTEXT.setValue(SUPPRESS_TRACING_KEY, true), async () => {
      await publishMiddleware({ middleware: { index: 0 } })
    })

    expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
  })
})
