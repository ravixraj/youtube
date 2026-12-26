import { createFactory } from 'hono/factory'
import type { Database } from '#middlewares/db'

export type AppEnv = {
  Bindings: Env
  Variables: {
    user: string
    db: Database
  }
}

export const factory = createFactory<AppEnv>()
