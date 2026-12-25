import bcrypt from 'bcryptjs'
import type { Context } from 'hono'
import { setCookie } from 'hono/cookie'
import { sign, verify } from 'hono/jwt'
import type { AppEnv } from '#app'

export type JWTPayload = {
  [key: string]: unknown
  exp?: number
  nbf?: number
  iat?: number
  iss?: string
  aud?: string | string[]
}

const JWT_ALG = 'HS256' as const

const EXPIRY_UNITS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 60 * 60,
  d: 60 * 60 * 24,
  w: 60 * 60 * 24 * 7,
}

export const parseExpirySeconds = (expiry: string | number): number => {
  if (typeof expiry === 'number') {
    if (!Number.isFinite(expiry) || expiry <= 0) {
      throw new Error(`Invalid token expiry: ${expiry}`)
    }
    return Math.floor(expiry)
  }

  const match = /^(\d+(?:\.\d+)?)\s*([smhdw])?$/i.exec(expiry.trim())
  if (!match) {
    throw new Error(`Invalid token expiry: ${expiry}`)
  }

  const seconds = Math.floor(
    Number(match[1]) * (EXPIRY_UNITS[match[2]?.toLowerCase() ?? 's'] ?? 1)
  )

  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error(`Invalid token expiry: ${expiry}`)
  }

  return seconds
}

export const hashPassword = async (password: string) =>
  await bcrypt.hash(password, 10)

export const passwordMatch = async (
  enteredPassword: string,
  storedPassword: string
) => await bcrypt.compare(enteredPassword, storedPassword)

/** JWT signing */
export const signToken = (
  payload: JWTPayload,
  secret: string,
  expiry: string | number
) => {
  const seconds = parseExpirySeconds(expiry)
  const now = Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)

  return sign(
    { ...payload, jti: crypto.randomUUID(), iat: now, exp: now + seconds },
    secret,
    JWT_ALG
  )
}

/** JWT verification */
export const verifyToken = async (token: string, secret: string) => {
  try {
    return await verify(token, secret, { alg: JWT_ALG })
  } catch {
    return null
  }
}

export const generateAccessAndRefreshTokens = async (
  payload: JWTPayload,
  secrets: {
    accessSecret: string
    accessExpiry: string | number
    refreshSecret: string
    refreshExpiry: string | number
  }
) => {
  const [accessToken, refreshToken] = await Promise.all([
    signToken(payload, secrets.accessSecret, secrets.accessExpiry),
    signToken(payload, secrets.refreshSecret, secrets.refreshExpiry),
  ])

  return { accessToken, refreshToken }
}

export const verifyAccessToken = async (token: string, secret: string) =>
  verifyToken(token, secret)

export const verifyRefreshToken = async (token: string, secret: string) =>
  verifyToken(token, secret)

/** Set & clear auth cookies */
export const setAuthCookies = (
  c: Context<AppEnv>,
  accessToken: string,
  refreshToken: string
) => {
  const cookieOptions = {
    httpOnly: true,
    secure: true,
    sameSite: 'lax' as const,
    path: '/',
  }

  setCookie(c, 'access_token', accessToken, {
    ...cookieOptions,
    maxAge: parseExpirySeconds(c.env.ACCESS_TOKEN_EXPIRY),
  })

  setCookie(c, 'refresh_token', refreshToken, {
    ...cookieOptions,
    maxAge: parseExpirySeconds(c.env.REFRESH_TOKEN_EXPIRY),
  })
}

export const clearAuthCookies = (c: Context<AppEnv>) => {
  const cookieOptions = { path: '/', maxAge: 0 }
  setCookie(c, 'access_token', '', cookieOptions)
  setCookie(c, 'refresh_token', '', cookieOptions)
}
