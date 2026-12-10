import { logs } from '@opentelemetry/api'
import { LoggerProvider } from '@opentelemetry/sdk-logs'
import { beforeAll, describe, expect, it } from 'vitest'
import { useOtelLogger } from './useOtelLogger'

describe('useOtelLogger', () => {
  beforeAll(() => {
    logs.setGlobalLoggerProvider(new LoggerProvider())
  })

  it('returns the logger of the globally registered provider', () => {
    expect(useOtelLogger()).toBe(logs.getLogger('nuxt-otel'))
  })
})
