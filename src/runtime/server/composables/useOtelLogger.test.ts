import { logs, SeverityNumber } from '@opentelemetry/api'
import { LoggerProvider } from '@opentelemetry/sdk-logs'
import { beforeAll, describe, expect, it } from 'vitest'
import { SeverityNumber as ReExportedSeverityNumber, useOtelLogger } from './useOtelLogger'

describe('useOtelLogger', () => {
  beforeAll(() => {
    logs.setGlobalLoggerProvider(new LoggerProvider())
  })

  it('returns the logger of the globally registered provider', () => {
    expect(useOtelLogger()).toBe(logs.getLogger('nuxt-otel'))
  })

  it('re-exports SeverityNumber from the OpenTelemetry API', () => {
    // Same import source as `useOtelLogger`, so no direct
    // `@opentelemetry/api` dependency is needed for log severities.
    expect(ReExportedSeverityNumber).toBe(SeverityNumber)
    expect(ReExportedSeverityNumber.INFO).toBe(9)
  })
})
