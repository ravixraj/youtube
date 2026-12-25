import type { ApplyGlobalResponse } from 'hono/client'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { factory } from '#app'
import { HTTP, HttpPhrase, HttpStatus } from '#lib/http'
import { notFoundHandler } from '#middlewares/not-found'
import { onErrorHandler } from '#middlewares/on-error'
import comment from '#routes/comment'
import dashboard from '#routes/dashboard'
import like from '#routes/like'
import playlist from '#routes/playlist'
import subscription from '#routes/subscription'
import tweet from '#routes/tweet'
import user from '#routes/user'
import video from '#routes/video'

const app = factory
  .createApp()
  .basePath('/api/v1')
  .use(secureHeaders())
  .use('*', (c, next) =>
    cors({
      origin: [c.env.CLIENT_URL, 'https://yt.raviraj.xyz'],
      allowHeaders: ['Content-Type', 'Authorization'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      exposeHeaders: ['Content-Length'],
      maxAge: 86400,
      credentials: true,
    })(c, next)
  )
  .route('/', user)
  .route('/', tweet)
  .route('/', subscription)
  .route('/', video)
  .route('/', comment)
  .route('/', like)
  .route('/', playlist)
  .route('/', dashboard)
  .notFound(notFoundHandler)
  .onError(onErrorHandler)

export default app

type ErrorResponse = {
  message: string
  data: null
  success: false
}

export type AppType = ApplyGlobalResponse<
  typeof app,
  {
    404: { json: ErrorResponse }
    500: { json: ErrorResponse }
  }
>
