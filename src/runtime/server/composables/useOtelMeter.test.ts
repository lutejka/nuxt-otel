import { metrics } from '@opentelemetry/api'
import { MeterProvider } from '@opentelemetry/sdk-metrics'
import { beforeAll, describe, expect, it } from 'vitest'
import { useOtelMeter } from './useOtelMeter'

describe('useOtelMeter', () => {
  beforeAll(() => {
    metrics.setGlobalMeterProvider(new MeterProvider())
  })

  it('defaults to the nuxt-otel namespace', () => {
    expect(useOtelMeter()).toBe(metrics.getMeter('nuxt-otel'))
  })

  it('uses the given namespace', () => {
    expect(useOtelMeter('shop')).toBe(metrics.getMeter('shop'))
  })
})
