import { defineEventHandler } from 'h3'
// `SeverityNumber` is re-exported from the composable module, so it arrives
// through the same import as `useOtelLogger`.
import { SeverityNumber, useOtelLogger } from '../../../../../runtime/server/composables/useOtelLogger'

export default defineEventHandler(() => {
  const logger = useOtelLogger()
  logger.emit({
    severityNumber: SeverityNumber.INFO,
    body: 'hello from otel logger',
    attributes: { key: 'value' },
  })
  return { logged: true }
})
