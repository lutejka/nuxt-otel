import { describe, expect, it } from 'vitest'
import { getUndiciUrlAttributes } from './undici'

const origin = 'https://api.example.com'

describe('getUndiciUrlAttributes', () => {
  it('redacts the configured params', () => {
    expect(getUndiciUrlAttributes({ origin, path: '/x?token=SECRET&page=2' }, ['token'])).toEqual({
      'url.full': 'https://api.example.com/x?token=[REDACTED]&page=2',
      'url.query': '?token=[REDACTED]&page=2',
    })
  })

  it('uses the given list instead of the defaults', () => {
    expect(getUndiciUrlAttributes({ origin, path: '/x?token=SECRET&sig=abc' }, ['token'])).toEqual({
      'url.full': 'https://api.example.com/x?token=[REDACTED]&sig=abc',
      'url.query': '?token=[REDACTED]&sig=abc',
    })
  })

  it('does not redact anything for an empty list', () => {
    expect(getUndiciUrlAttributes({ origin, path: '/x?token=SECRET&sig=abc' }, [])).toEqual({
      'url.full': 'https://api.example.com/x?token=SECRET&sig=abc',
      'url.query': '?token=SECRET&sig=abc',
    })
  })

  it('keeps credentials redacted', () => {
    expect(
      getUndiciUrlAttributes({ origin: 'https://user:pass@api.example.com', path: '/x?token=SECRET' }, ['token']),
    ).toEqual({
      'url.full': 'https://REDACTED:REDACTED@api.example.com/x?token=[REDACTED]',
      'url.query': '?token=[REDACTED]',
    })
  })

  it('leaves URLs without a query to the instrumentation', () => {
    expect(getUndiciUrlAttributes({ origin, path: '/x' }, ['token'])).toEqual({})
  })

  it('leaves unparsable URLs to the instrumentation', () => {
    expect(getUndiciUrlAttributes({ origin: 'not a url', path: '/x?token=SECRET' }, ['token'])).toEqual({})
  })
})
