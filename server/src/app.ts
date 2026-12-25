import { createFactory } from 'hono/factory'

export type AppEnv = {
  Bindings: Env
  Variables: {
    user: string
  }
}

export const factory = createFactory<AppEnv>()
