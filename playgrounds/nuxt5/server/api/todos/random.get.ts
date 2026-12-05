import type { Todo } from '#shared/types/todo'
import { SpanStatusCode } from '@opentelemetry/api'
import { defineEventHandler } from 'nuxt/server'

export default defineEventHandler(async () => {
  const { trace, logger, operations } = usePlaygroundTelemetry('todos')

  return await trace('random', async (span) => {
    let todo: Todo | null
    try {
      todo = await getRandomTodo()
    } catch (error) {
      operations.add(1, { resource: 'todo', operation: 'random', outcome: 'error' })
      logger.emit({
        severityNumber: 17,
        body: 'Failed to pick a random todo',
        attributes: { error: String(error) },
      })
      throw serverError(span, error, 'Failed to pick a random todo')
    }

    if (!todo) {
      operations.add(1, { resource: 'todo', operation: 'random', outcome: 'not_found' })
      logger.emit({
        severityNumber: 13,
        body: 'No todos available for the spotlight',
      })
      throw resourceNotFound(span, 'No todos available')
    }

    span.setAttributes({
      'todo.id': todo.id,
      'todo.completed': todo.completed,
      'todo.user_id': todo.userId,
    })
    span.setStatus({ code: SpanStatusCode.OK })
    operations.add(1, { resource: 'todo', operation: 'random', outcome: 'success' })
    logger.emit({
      severityNumber: 9,
      body: `Picked random todo ${todo.id}`,
      attributes: { todoId: todo.id, completed: todo.completed },
    })

    return todo
  })
})
