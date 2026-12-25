import { getCookie } from 'hono/cookie'
import { factory } from '#app'
import { verifyAccessToken } from '#lib/helper'
import { HTTP, HttpStatus } from '#lib/http'

export const authMiddleware = factory.defineMiddleware(async (c, next) => {
  const authHeader = c.req.header('authorization')
  const bearerToken = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]
  const token = bearerToken || getCookie(c, 'access_token')

  if (!token) {
    throw HTTP.Error(HttpStatus.UNAUTHORIZED, 'Please login first')
  }

  const payload = await verifyAccessToken(token, c.env.ACCESS_TOKEN_SECRET)

  if (!payload || typeof payload.userId !== 'string') {
    throw HTTP.Error(HttpStatus.UNAUTHORIZED, 'Invalid or expired token')
  }

  c.set('user', payload.userId)

  await next()
})
