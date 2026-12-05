import { SpanStatusCode } from '@opentelemetry/api'
import { defineEventHandler, getQuery } from 'nuxt/server'

export default defineEventHandler(async (event) => {
  const { trace, logger, operations } = usePlaygroundTelemetry('todos')
  const query = getQuery(event)
  const limit = Math.min(Math.max(Number(query.limit ?? 10) || 10, 1), 50)
  const skip = Math.max(Number(query.skip ?? 0) || 0, 0)

  return await trace('list', async (span) => {
    span.setAttributes({
      'todos.limit': limit,
      'todos.skip': skip,
    })

    try {
      const result = await listTodos(limit, skip)

      span.setAttributes({
        'todos.count': result.todos.length,
        'todos.total': result.total,
      })
      span.setStatus({ code: SpanStatusCode.OK })
      operations.add(1, { resource: 'todo', operation: 'list', outcome: 'success' })
      logger.emit({
        severityNumber: 9,
        body: 'Listed todos',
        attributes: {
          count: result.todos.length,
          total: result.total,
          limit,
          skip,
        },
      })

      return result
    } catch (error) {
      operations.add(1, { resource: 'todo', operation: 'list', outcome: 'error' })
      logger.emit({
        severityNumber: 17,
        body: 'Failed to list todos',
        attributes: { error: String(error) },
      })
      throw serverError(span, error, 'Failed to list todos')
    }
  })
})
