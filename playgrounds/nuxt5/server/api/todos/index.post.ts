import type { Todo } from '#shared/types/todo'
import { SpanStatusCode } from '@opentelemetry/api'
import { createError, defineEventHandler, readBody } from 'nuxt/server'

interface CreateTodoBody {
  todo?: string
  userId?: number
}

export default defineEventHandler(async (event) => {
  const { trace, logger, operations } = usePlaygroundTelemetry('todos')
  const body = await readBody<CreateTodoBody>(event)
  const text = body?.todo?.trim()

  if (!text) {
    throw createError({ statusCode: 400, statusMessage: 'Todo text is required' })
  }

  const requestedUserId = Number(body?.userId)
  const userId = Number.isInteger(requestedUserId) && requestedUserId > 0 ? requestedUserId : 1

  return await trace('create', async (span) => {
    span.setAttributes({
      'todo.text': text,
      'todo.user_id': userId,
    })

    try {
      const todo = await addTodo({ todo: text, userId })

      span.setAttribute('todo.id', todo.id)
      span.setStatus({ code: SpanStatusCode.OK })
      operations.add(1, { resource: 'todo', operation: 'create', outcome: 'success' })
      logger.emit({
        severityNumber: 9,
        body: `Created todo ${todo.id}`,
        attributes: {
          todoId: todo.id,
          todo: todo.todo,
          userId,
        },
      })

      return todo
    } catch (error) {
      operations.add(1, { resource: 'todo', operation: 'create', outcome: 'error' })
      logger.emit({
        severityNumber: 17,
        body: 'Failed to create a todo',
        attributes: { error: String(error) },
      })
      throw serverError(span, error, 'Failed to create the todo')
    }
  })
})
