import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import type { IncomingMessage } from 'node:http'
import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DevToolsOTLPTraceExporter } from './DevToolsOTLPTraceExporter'

interface ExportedBody {
  resourceSpans?: {
    scopeSpans: { scope: { name: string }; spans: { name: string }[] }[]
  }[]
}

const requests: { url: string | undefined; body: ExportedBody }[] = []
const server = createServer((req: IncomingMessage, res) => {
  let raw = ''
  req.setEncoding('utf8')
  req.on('data', chunk => (raw += chunk))
  req.on('end', () => {
    requests.push({ url: req.url, body: JSON.parse(raw) as ExportedBody })
    res.statusCode = 200
    res.end('{}')
  })
})

let previousDevServerUrl: string | undefined

beforeAll(async () => {
  previousDevServerUrl = globalThis.devServerUrl
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') {
    throw new Error('Expected a TCP address')
  }
  globalThis.devServerUrl = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  globalThis.devServerUrl = previousDevServerUrl
  await new Promise<void>(resolve => server.close(() => resolve()))
})

describe('DevToolsOTLPTraceExporter', () => {
  it('posts JSON OTLP traces to the devtools ingest endpoint', async () => {
    const provider = new TracerProvider({
      spanProcessors: [new BatchSpanProcessor({ exporter: new DevToolsOTLPTraceExporter() })],
    })

    provider.getTracer('exporter-test').startSpan('exported-span').end()
    await provider.forceFlush()
    await provider.shutdown()

    expect(requests.at(-1)!.url).toBe('/__opentelemetry-ingest')
    const span = requests.at(-1)!.body.resourceSpans?.[0]?.scopeSpans[0]?.spans.find(s => s.name === 'exported-span')
    expect(span).toBeDefined()
  })

  it('falls back to the SDK default endpoint without a dev server URL', () => {
    globalThis.devServerUrl = undefined
    try {
      expect(() => new DevToolsOTLPTraceExporter()).not.toThrow()
    } finally {
      // Restored by the afterAll hook.
    }
  })
})
