import { drizzle } from 'drizzle-orm/postgres/neon-http'
import { factory } from '#app'
import { HTTP, HttpStatus } from '#lib/http'
import { relations } from '../db/relations'

export const db = (databaseUrl: string) => {
  return drizzle(databaseUrl, { relations })
}

export type Database = ReturnType<typeof db>

export const dbMiddleware = factory.defineMiddleware(async (c, next) => {
  if (!c.env.DATABASE_URL) {
    throw HTTP.Error(
      HttpStatus.INTERNAL_SERVER_ERROR,
      'DATABASE_URL is not configured'
    )
  }

  c.set('db', db(c.env.DATABASE_URL))
  await next()
})
