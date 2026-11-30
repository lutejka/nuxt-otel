import { type Span, SpanStatusCode } from '@opentelemetry/api'
import { createError } from 'nuxt/server'

/** Record an unexpected server failure, end the span, and return an H3 error. */
export function serverError(span: Span, error: unknown, message: string) {
  span.recordException(error instanceof Error ? error : new Error(String(error)))
  span.setStatus({ code: SpanStatusCode.ERROR, message })
  span.end()

  return createError({
    statusCode: 500,
    statusMessage: message,
    cause: error,
  })
}

/** End a span for a missing resource and return an H3 404. */
export function resourceNotFound(span: Span, message: string) {
  span.setStatus({ code: SpanStatusCode.ERROR, message })
  span.end()

  return createError({ statusCode: 404, statusMessage: message })
}
