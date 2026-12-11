import { SpanKind, SpanStatusCode } from '@opentelemetry/api'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHarness } from '../../../test/harness'
import { registerUnstorageChannels } from './unstorage'

const harness = createHarness()
beforeAll(() => registerUnstorageChannels(harness.tracer))
beforeEach(() => harness.exporter.reset())

describe('unstorage channels', () => {
  it('creates a CLIENT span named after the operation and base', async () => {
    await harness.publish('unstorage.setItem', {
      keys: ['user:1', 'user:2'],
      base: 'cache',
      driver: { name: 'fs', options: {} },
    })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('setItem cache')
    expect(span!.kind).toBe(SpanKind.CLIENT)
    expect(span!.attributes).toMatchObject({
      'db.operation.name': 'setItem',
      'db.system.name': 'fs',
      'unstorage.keys_count': 2,
      'unstorage.base': 'cache',
    })
    expect(span!.status.code).toBe(SpanStatusCode.OK)
  })

  it('omits the base from the name and attributes when not set', async () => {
    await harness.publish('unstorage.getKeys', { keys: [], driver: { name: 'memory', options: {} } })

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('getKeys')
    expect(span!.attributes).toMatchObject({
      'db.operation.name': 'getKeys',
      'db.system.name': 'memory',
      'unstorage.keys_count': 0,
    })
    expect(span!.attributes).not.toHaveProperty('unstorage.base')
  })

  it('tolerates messages without driver or keys', async () => {
    await harness.publish('unstorage.clear', undefined)

    const [span] = harness.exporter.getFinishedSpans()
    expect(span!.name).toBe('clear')
    expect(span!.attributes).not.toHaveProperty('db.system.name')
    expect(span!.attributes).not.toHaveProperty('unstorage.keys_count')
  })

  it('skips spans when tracing is suppressed', async () => {
    await harness.publishSuppressed('unstorage.getItem', { keys: ['a'] })

    expect(harness.exporter.getFinishedSpans()).toHaveLength(0)
  })
})
