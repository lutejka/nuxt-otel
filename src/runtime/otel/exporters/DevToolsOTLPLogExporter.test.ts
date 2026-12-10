import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs'
import type { IncomingMessage } from 'node:http'
import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DevToolsOTLPLogExporter } from './DevToolsOTLPLogExporter'

interface ExportedBody {
  resourceLogs?: {
    scopeLogs: { scope: { name: string }; logRecords: { body: { stringValue?: string } }[] }[]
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

describe('DevToolsOTLPLogExporter', () => {
  it('posts JSON OTLP logs to the devtools ingest endpoint', async () => {
    const provider = new LoggerProvider({
      processors: [new BatchLogRecordProcessor({ exporter: new DevToolsOTLPLogExporter() })],
    })

    provider.getLogger('exporter-test').emit({ body: 'exported-log' })
    await provider.forceFlush()
    await provider.shutdown()

    expect(requests.at(-1)!.url).toBe('/__opentelemetry-ingest')
    const record = requests.at(-1)!.body.resourceLogs?.[0]?.scopeLogs[0]?.logRecords.find(r =>
      r.body.stringValue === 'exported-log'
    )
    expect(record).toBeDefined()
  })

  it('falls back to the SDK default endpoint without a dev server URL', () => {
    globalThis.devServerUrl = undefined
    try {
      expect(() => new DevToolsOTLPLogExporter()).not.toThrow()
    } finally {
      // Restored by the afterAll hook.
    }
  })
})
