import type { Todo } from '#shared/types/todo'
import { SpanStatusCode } from '@opentelemetry/api'
import { createError, defineEventHandler, getRouterParam } from 'nuxt/server'

export default defineEventHandler(async (event) => {
  const { trace, logger, operations } = usePlaygroundTelemetry('todos')
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Todo id must be a positive integer' })
  }

  return await trace('get', async (span) => {
    span.setAttribute('todo.id', id)

    let todo: Todo | null
    try {
      todo = await getTodoById(id)
    } catch (error) {
      operations.add(1, { resource: 'todo', operation: 'get', outcome: 'error' })
      logger.emit({
        severityNumber: 17,
        body: `Failed to fetch todo ${id}`,
        attributes: { todoId: id, error: String(error) },
      })
      throw serverError(span, error, `Failed to fetch todo ${id}`)
    }

    if (!todo) {
      operations.add(1, { resource: 'todo', operation: 'get', outcome: 'not_found' })
      logger.emit({
        severityNumber: 13,
        body: `Todo ${id} not found`,
        attributes: { todoId: id },
      })
      throw resourceNotFound(span, `Todo ${id} not found`)
    }

    span.setAttributes({
      'todo.completed': todo.completed,
      'todo.user_id': todo.userId,
    })
    span.setStatus({ code: SpanStatusCode.OK })
    operations.add(1, { resource: 'todo', operation: 'get', outcome: 'success' })
    logger.emit({
      severityNumber: 9,
      body: `Fetched todo ${todo.id}`,
      attributes: { todoId: todo.id, completed: todo.completed },
    })

    return todo
  })
})
