import { describe, expect, it, vi } from 'vitest'

vi.mock('@nuxt/kit', () => ({
  defineNuxtModule: vi.fn(() => vi.fn()),
  createResolver: vi.fn(() => ({ resolve: (...p: string[]) => p.join('/') })),
  addServerPlugin: vi.fn(),
  addServerTemplate: vi.fn(),
  useLogger: vi.fn(() => ({ warn: vi.fn(), success: vi.fn(), info: vi.fn() })),
}))

// eslint-disable-next-line import/first
import { normalizeTracingChannel, serializeStartOptions } from './module'

describe('serializeStartOptions', () => {
  // The result is inlined into the generated bootstrap as JS source.
  const evaluate = (source: string) => new Function(`return ${source}`)()

  it('serializes options without ignore paths as JSON', () => {
    const source = serializeStartOptions({ instrument: true, devtools: false, serviceName: 'my-service' })
    expect(JSON.parse(source)).toEqual({ instrument: true, devtools: false, serviceName: 'my-service' })
  })

  it('keeps regular expressions in ignoreRequestPaths', () => {
    const options = evaluate(
      serializeStartOptions({
        instrument: true,
        redactedQueryParams: ['token'],
        ignoreRequestPaths: ['/health', /^\/__internal\//i],
      }),
    )
    expect(options.instrument).toBe(true)
    expect(options.redactedQueryParams).toEqual(['token'])
    expect(options.ignoreRequestPaths[0]).toBe('/health')
    expect(options.ignoreRequestPaths[1]).toBeInstanceOf(RegExp)
    expect(options.ignoreRequestPaths[1].source).toBe('^\\/__internal\\/')
    expect(options.ignoreRequestPaths[1].flags).toBe('i')
  })
})

describe('normalizeTracingChannel', () => {
  it('returns all true when val is true', () => {
    expect(normalizeTracingChannel(true)).toEqual({
      nuxt: true,
      h3: true,
      srvx: true,
      unstorage: true,
    })
  })

  it('returns all false when val is false', () => {
    expect(normalizeTracingChannel(false)).toEqual({
      nuxt: false,
      h3: false,
      srvx: false,
      unstorage: false,
    })
  })

  it('returns all false when val is undefined', () => {
    expect(normalizeTracingChannel(undefined)).toEqual({
      nuxt: false,
      h3: false,
      srvx: false,
      unstorage: false,
    })
  })

  it('merges partial options with defaults to true', () => {
    expect(normalizeTracingChannel({ nuxt: false })).toEqual({
      nuxt: false,
      h3: true,
      srvx: true,
      unstorage: true,
    })
  })

  it('merges multiple false values', () => {
    expect(normalizeTracingChannel({ nuxt: false, h3: false })).toEqual({
      nuxt: false,
      h3: false,
      srvx: true,
      unstorage: true,
    })
  })

  it('accepts empty object and returns all true', () => {
    expect(normalizeTracingChannel({})).toEqual({
      nuxt: true,
      h3: true,
      srvx: true,
      unstorage: true,
    })
  })
})
