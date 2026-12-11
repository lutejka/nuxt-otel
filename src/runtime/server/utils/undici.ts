import type { Attributes } from '@opentelemetry/api'
import { ATTR_URL_FULL, ATTR_URL_QUERY } from '@opentelemetry/semantic-conventions'
import { redactQueryParams } from './traceChannel'

/** Placeholder the undici instrumentation uses for URL credentials. */
const STR_REDACTED = 'REDACTED'

/**
 * URL attributes for an outgoing undici (`fetch`) span, redacted with the
 * configured `redactedQueryParams`.
 *
 * `@opentelemetry/instrumentation-undici` has no `redactedQueryParams` option
 * and always redacts its own fixed list. Attributes returned from its
 * `startSpanHook` replace the ones it computed, so return these from there.
 */
export function getUndiciUrlAttributes(
  request: { origin: string; path: string },
  redactedQueryParams: string[],
): Attributes {
  let url: URL
  try {
    url = new URL(request.path, request.origin)
  } catch {
    return {}
  }
  if (!url.search) {
    return {}
  }

  // These attributes replace the instrumentation's own, so keep hiding credentials too.
  if (url.username || url.password) {
    url.username = STR_REDACTED
    url.password = STR_REDACTED
  }
  const query = redactQueryParams(url.search.slice(1), redactedQueryParams)
  url.search = query

  return {
    [ATTR_URL_FULL]: url.href,
    [ATTR_URL_QUERY]: `?${query}`,
  }
}
