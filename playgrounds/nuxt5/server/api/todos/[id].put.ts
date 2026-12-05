import type { Todo } from '#shared/types/todo'
import { SpanStatusCode } from '@opentelemetry/api'
import { createError, defineEventHandler, getRouterParam, readBody } from 'nuxt/server'

interface UpdateTodoBody {
  todo?: string
  completed?: boolean
}

export default defineEventHandler(async (event) => {
  const { trace, logger, operations } = usePlaygroundTelemetry('todos')
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Todo id must be a positive integer' })
  }

  const body = await readBody<UpdateTodoBody>(event)
  const update: UpdateTodoBody = {}

  if (typeof body?.completed === 'boolean') {
    update.completed = body.completed
  }
  if (typeof body?.todo === 'string' && body.todo.trim()) {
    update.todo = body.todo.trim()
  }
  if (!Object.keys(update).length) {
    throw createError({ statusCode: 400, statusMessage: 'Nothing to update' })
  }

  return await trace('update', async (span) => {
    span.setAttributes({
      'todo.id': id,
      'todo.fields': Object.keys(update).join(','),
    })

    let todo: Todo | null
    try {
      todo = await updateTodoById(id, update)
    } catch (error) {
      operations.add(1, { resource: 'todo', operation: 'update', outcome: 'error' })
      logger.emit({
        severityNumber: 17,
        body: `Failed to update todo ${id}`,
        attributes: { todoId: id, error: String(error) },
      })
      throw serverError(span, error, `Failed to update todo ${id}`)
    }

    if (!todo) {
      operations.add(1, { resource: 'todo', operation: 'update', outcome: 'not_found' })
      logger.emit({
        severityNumber: 13,
        body: `Todo ${id} not found`,
        attributes: { todoId: id },
      })
      throw resourceNotFound(span, `Todo ${id} not found`)
    }

    span.setAttribute('todo.completed', todo.completed)
    span.setStatus({ code: SpanStatusCode.OK })
    operations.add(1, { resource: 'todo', operation: 'update', outcome: 'success' })
    logger.emit({
      severityNumber: 9,
      body: `Updated todo ${todo.id}`,
      attributes: { todoId: todo.id, completed: todo.completed },
    })

    return todo
  })
})
