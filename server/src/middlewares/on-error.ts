import { DrizzleError } from 'drizzle-orm'
import type { ErrorHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { AppEnv } from '#app'
import { HTTP, HttpStatus } from '#lib/http'

export const onErrorHandler: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof HTTPException) {
    return c.json(
      HTTP.Response(err.message, null, false),
      err.status as ContentfulStatusCode
    )
  }

  if (err instanceof DrizzleError) {
    return c.json(
      HTTP.Response('DATABASE ERROR', null, false),
      HttpStatus.BAD_REQUEST
    )
  }

  console.error(err)

  return c.json(
    HTTP.Response('INTERNAL SERVER ERROR', null, false),
    HttpStatus.INTERNAL_SERVER_ERROR
  )
}
