import { zValidator as zv } from '@hono/zod-validator'
import type { ValidationTargets } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { z } from 'zod'
import { HTTP, HttpStatus } from './http'

const describeZodError = (error: { issues: readonly z.core.$ZodIssue[] }) => {
  const issue = error.issues[0]
  const path = issue?.path.join('.')
  const isMissing = issue?.code === 'invalid_type' && issue.input === undefined

  const message = isMissing
    ? path
      ? `Missing '${path}' field`
      : 'Missing required fields'
    : (issue?.message ?? z.prettifyError(error))
  const status = (
    isMissing ? HttpStatus.BAD_REQUEST : HttpStatus.UNPROCESSABLE_ENTITY
  ) as ContentfulStatusCode

  return { message, status }
}

export const handleZodError = <T>(
  result:
    | { success: true; data: T }
    | { success: false; error: { issues: readonly z.core.$ZodIssue[] } }
): T => {
  if (result.success) return result.data

  const { message, status } = describeZodError(result.error)
  throw HTTP.Error(status, message)
}

export const zValidator = <
  T extends z.ZodType,
  Target extends keyof ValidationTargets,
>(
  target: Target,
  schema: T
) =>
  zv(target, schema, (result, c) => {
    if (!result.success) {
      const { message, status } = describeZodError(result.error)
      return c.json(HTTP.Response(message, null, false), status)
    }
  })
