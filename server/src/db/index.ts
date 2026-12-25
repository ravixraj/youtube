import { drizzle } from 'drizzle-orm/postgres/neon-http'
import { relations } from './relations'

export const db = (databaseUrl: string) => {
  return drizzle(databaseUrl, { relations })
}
