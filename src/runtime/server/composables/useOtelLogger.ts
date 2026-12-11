import { logs, SeverityNumber } from '@opentelemetry/api'

/**
 * Re-exported so `SeverityNumber` ships with the same auto-import (or explicit
 * import) as `useOtelLogger`, and users do not have to reach for
 * `@opentelemetry/api` directly to emit logs with a severity.
 */
export { SeverityNumber }

export function useOtelLogger() {
  return logs.getLogger('nuxt-otel')
}
