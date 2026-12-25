import type { NotFoundHandler } from 'hono'
import type { AppEnv } from '#app'
import { HTTP, HttpPhrase, HttpStatus } from '#lib/http'

export const notFoundHandler: NotFoundHandler<AppEnv> = c =>
  c.json(HTTP.Response(HttpPhrase.NOT_FOUND, null, false), HttpStatus.NOT_FOUND)
