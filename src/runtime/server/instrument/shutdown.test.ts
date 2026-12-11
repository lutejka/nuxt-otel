import { diag } from '@opentelemetry/api'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerOtelShutdown } from './shutdown'

type Listener = (signal: string) => void

/**
 * `registerOtelShutdown` touches the global `process`; stub it out so tests
 * neither pollute the real signal listeners nor let a drain trigger `process.exit`.
 */
function createFakeProcess() {
  const listeners = new Map<string, Listener[]>()
  return {
    exit: vi.fn(),
    on: vi.fn((signal: string, handler: Listener) => {
      const list = listeners.get(signal) ?? []
      list.push(handler)
      listeners.set(signal, list)
    }),
    off: vi.fn((signal: string, handler: Listener) => {
      const list = listeners.get(signal) ?? []
      const index = list.indexOf(handler)
      if (index >= 0) {
        list.splice(index, 1)
      }
    }),
    listenerCount: vi.fn((signal: string) => listeners.get(signal)?.length ?? 0),
    emit(signal: string) {
      for (const handler of [...(listeners.get(signal) ?? [])]) {
        handler(signal)
      }
    },
  }
}

function stubFakeProcess() {
  const fake = createFakeProcess()
  vi.stubGlobal('process', fake)
  return fake
}

afterEach(() => {
  delete globalThis.__nuxtOtelDrain
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('registerOtelShutdown', () => {
  it('publishes an idempotent drain function on the global', async () => {
    stubFakeProcess()
    const shutdown = vi.fn(async () => {})

    const drain = registerOtelShutdown(shutdown)

    expect(globalThis.__nuxtOtelDrain).toBe(drain)
    await Promise.all([drain(), drain(), globalThis.__nuxtOtelDrain!()])
    expect(shutdown).toHaveBeenCalledTimes(1)
  })

  it('registers SIGINT, SIGTERM and SIGHUP handlers', () => {
    const fake = stubFakeProcess()
    registerOtelShutdown(async () => {})
    expect(fake.on.mock.calls.map(([signal]) => signal)).toEqual(['SIGINT', 'SIGTERM', 'SIGHUP'])
  })

  it('drains on a signal and exits when no other listener is left', async () => {
    const fake = stubFakeProcess()
    const shutdown = vi.fn(async () => {})
    registerOtelShutdown(shutdown)

    fake.emit('SIGINT')

    await vi.waitFor(() => {
      expect(shutdown).toHaveBeenCalledTimes(1)
      expect(fake.exit).toHaveBeenCalledTimes(1)
    })
    // Our own handler is removed so the signal does not re-trigger a drain.
    expect(fake.listenerCount('SIGINT')).toBe(0)
  })

  it('does not exit when another listener still handles the signal', async () => {
    const fake = stubFakeProcess()
    // e.g. the Nuxt CLI registers its own shutdown handler in dev.
    fake.on('SIGINT', () => {})
    const shutdown = vi.fn(async () => {})
    registerOtelShutdown(shutdown)

    fake.emit('SIGINT')

    await vi.waitFor(() => expect(shutdown).toHaveBeenCalledTimes(1))
    expect(fake.exit).not.toHaveBeenCalled()
  })

  it('reports a failing shutdown without throwing', async () => {
    stubFakeProcess()
    const errorSpy = vi.spyOn(diag, 'error').mockImplementation(() => {})
    const drain = registerOtelShutdown(async () => {
      throw new Error('exporter down')
    })

    await expect(drain()).resolves.toBeUndefined()
    expect(errorSpy).toHaveBeenCalled()
  })
})
