import type { User } from '#shared/types/todo'
import { SpanStatusCode } from '@opentelemetry/api'
import { createError, defineEventHandler, getRouterParam } from 'nuxt/server'

export default defineEventHandler(async (event) => {
  const { trace, logger, operations } = usePlaygroundTelemetry('users')
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'User id must be a positive integer' })
  }

  return await trace('get', async (span) => {
    span.setAttribute('user.id', id)

    let user: User | null
    try {
      user = await getUserById(id)
    } catch (error) {
      operations.add(1, { resource: 'user', operation: 'get', outcome: 'error' })
      logger.emit({
        severityNumber: 17,
        body: `Failed to fetch user ${id}`,
        attributes: { userId: id, error: String(error) },
      })
      throw serverError(span, error, `Failed to fetch user ${id}`)
    }

    if (!user) {
      operations.add(1, { resource: 'user', operation: 'get', outcome: 'not_found' })
      logger.emit({
        severityNumber: 13,
        body: `User ${id} not found`,
        attributes: { userId: id },
      })
      throw resourceNotFound(span, `User ${id} not found`)
    }

    span.setAttributes({
      'user.username': user.username,
      'user.role': user.role,
    })
    span.setStatus({ code: SpanStatusCode.OK })
    operations.add(1, { resource: 'user', operation: 'get', outcome: 'success' })
    logger.emit({
      severityNumber: 9,
      body: `Fetched user ${user.id}`,
      attributes: {
        userId: user.id,
        name: `${user.firstName} ${user.lastName}`,
        role: user.role,
      },
    })

    return user
  })
})
