import type { ApplyGlobalResponse } from 'hono/client'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { factory } from '#app'
import { dbMiddleware } from '#middlewares/db'
import { notFoundHandler } from '#middlewares/not-found'
import { onErrorHandler } from '#middlewares/on-error'
import comment from '#routes/comment'
import dashboard from '#routes/dashboard'
import like from '#routes/like'
import { media } from '#routes/media'
import playlist from '#routes/playlist'
import subscription from '#routes/subscription'
import tweet from '#routes/tweet'
import user from '#routes/user'
import video from '#routes/video'

const app = factory
  .createApp()
  .use(secureHeaders())
  .route('/media', media)
  .notFound(notFoundHandler)
  .onError(onErrorHandler)

app
  .basePath('/api/v1')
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
  .use('*', dbMiddleware)
  .route('/', user)
  .route('/', tweet)
  .route('/', subscription)
  .route('/', video)
  .route('/', comment)
  .route('/', like)
  .route('/', playlist)
  .route('/', dashboard)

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
