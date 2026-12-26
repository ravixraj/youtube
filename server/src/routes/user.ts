import { and, eq, not, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { factory } from '#app'
import { subscriptions, users } from '#db/schema'
import {
  clearAuthCookies,
  generateAccessAndRefreshTokens,
  hashPassword,
  passwordMatch,
  setAuthCookies,
  verifyAccessToken,
  verifyRefreshToken,
} from '#lib/helper'
import { HTTP, HttpPhrase, HttpStatus } from '#lib/http'
import { uploadToR2 } from '#lib/r2'
import { zValidator } from '#lib/zValidator'
import { authMiddleware } from '#middlewares/auth'

const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const ACCEPTED_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const

const strongPassword = z
  .string()
  .min(6, { error: 'Password must be at least 6 characters long' })
  .max(16, { error: 'Password must be at most 16 characters long' })
  .regex(/^(?=.*?[A-Z])(?=.*?[a-z])(?=.*?[0-9])(?=.*?[#?!@$%^&*-]).{6,}$/, {
    error:
      'Password must contain at least one uppercase letter, one lowercase letter, number and one special character.',
  })

const imageFile = z
  .file()
  .min(1, { error: 'File required' })
  .max(MAX_IMAGE_BYTES, { error: `Max size ${MAX_IMAGE_BYTES} bytes` })
  .mime([...ACCEPTED_MIMES], {
    error: `Allowed types: ${ACCEPTED_MIMES.join(', ')}`,
  })
  .transform(value => value as File)

const registerSchema = z.object({
  username: z
    .string()
    .min(1, { error: 'Username is required' })
    .max(12, { error: 'Username must be at most 12 characters long' }),
  fullname: z
    .string()
    .min(6, { error: 'Fullname must be at least 6 characters long' })
    .max(15, { error: 'Fullname must be at most 15 characters long' }),
  email: z.email({ error: 'Invalid email address' }),
  password: strongPassword,
})

const loginSchema = registerSchema.pick({ username: true, password: true })

const changePasswordSchema = z.object({
  currentPassword: strongPassword,
  newPassword: strongPassword,
})

const updateAccountDetailsSchema = z.object({
  fullname: z
    .string()
    .min(6, { error: 'Fullname must be at least 6 characters long' })
    .max(15, { error: 'Fullname must be at most 15 characters long' })
    .optional(),
  email: z.email({ error: 'Invalid email address' }).optional(),
  username: z
    .string()
    .max(12, { error: 'Username must be at most 12 characters long' })
    .optional(),
})

const usernameParam = z.object({
  username: z.string().min(1, 'Username is required').max(12).trim(),
})

const user = factory
  .createApp()
  .basePath('/users')
  .post('/register', zValidator('json', registerSchema), async c => {
    const { username, fullname, email, password } = c.req.valid('json')
    const db = c.get('db')
    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(or(eq(users.email, email), eq(users.username, username)))
      .limit(1)
    if (existingUser) {
      throw HTTP.Error(
        HttpStatus.CONFLICT,
        'User with same email or username already exists'
      )
    }
    const hashedPassword = await hashPassword(password)
    const [newUser] = await db
      .insert(users)
      .values({
        username,
        fullname,
        email,
        password: hashedPassword,
      })
      .returning({
        id: users.id,
        username: users.username,
        fullname: users.fullname,
        email: users.email,
        avatar: users.avatar,
        coverImage: users.coverImage,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
    if (!newUser) {
      throw HTTP.Error(HttpStatus.BAD_REQUEST, 'Failed to create user')
    }
    const tokens = await generateAccessAndRefreshTokens(
      { userId: newUser.id },
      {
        accessSecret: c.env.ACCESS_TOKEN_SECRET,
        accessExpiry: c.env.ACCESS_TOKEN_EXPIRY,
        refreshSecret: c.env.REFRESH_TOKEN_SECRET,
        refreshExpiry: c.env.REFRESH_TOKEN_EXPIRY,
      }
    )
    await db
      .update(users)
      .set({
        refreshToken: tokens.refreshToken,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(users.id, newUser.id))
    setAuthCookies(c, tokens.accessToken, tokens.refreshToken)
    return c.json(
      HTTP.Response(HttpPhrase.CREATED, {
        user: newUser,
        accessToken: tokens.accessToken,
      }),
      HttpStatus.CREATED
    )
  })
  .post('/login', zValidator('json', loginSchema), async c => {
    const { username, password } = c.req.valid('json')
    const db = c.get('db')
    const userRecord = await db.query.users.findFirst({
      where: {
        username: username,
      },
    })
    if (!userRecord) {
      throw HTTP.Error(HttpStatus.UNAUTHORIZED, 'Invalid username or password')
    }
    const isMatch = await passwordMatch(password, userRecord.password)
    if (!isMatch) {
      throw HTTP.Error(HttpStatus.UNAUTHORIZED, 'Invalid username or password')
    }
    const tokens = await generateAccessAndRefreshTokens(
      { userId: userRecord.id },
      {
        accessSecret: c.env.ACCESS_TOKEN_SECRET,
        accessExpiry: c.env.ACCESS_TOKEN_EXPIRY,
        refreshSecret: c.env.REFRESH_TOKEN_SECRET,
        refreshExpiry: c.env.REFRESH_TOKEN_EXPIRY,
      }
    )
    await db
      .update(users)
      .set({
        refreshToken: tokens.refreshToken,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(users.id, userRecord.id))
    setAuthCookies(c, tokens.accessToken, tokens.refreshToken)
    const { password: _, refreshToken: __, ...safeUser } = userRecord
    return c.json(
      HTTP.Response(HttpPhrase.OK, {
        user: safeUser,
        accessToken: tokens.accessToken,
      }),
      HttpStatus.OK
    )
  })
  .post('/refresh-token', async c => {
    let refreshToken: string | undefined
    try {
      const body = (await c.req.json()) as { refreshToken?: unknown }
      refreshToken =
        typeof body.refreshToken === 'string' ? body.refreshToken : undefined
    } catch {}
    if (!refreshToken) {
      throw HTTP.Error(HttpStatus.UNAUTHORIZED, 'Refresh token required')
    }
    const userPayload = await verifyRefreshToken(
      refreshToken,
      c.env.REFRESH_TOKEN_SECRET
    )
    if (!userPayload?.userId || typeof userPayload.userId !== 'string') {
      throw HTTP.Error(HttpStatus.UNAUTHORIZED, 'Invalid refresh token')
    }
    const userId = userPayload.userId
    const db = c.get('db')
    const userRecord = await db.query.users.findFirst({
      columns: {
        id: true,
        refreshToken: true,
      },
      where: {
        id: userId,
      },
    })
    if (!userRecord || userRecord.refreshToken !== refreshToken) {
      throw HTTP.Error(HttpStatus.UNAUTHORIZED, 'Refresh token not recognized')
    }
    const tokens = await generateAccessAndRefreshTokens(
      { userId: userRecord.id },
      {
        accessSecret: c.env.ACCESS_TOKEN_SECRET,
        accessExpiry: c.env.ACCESS_TOKEN_EXPIRY,
        refreshSecret: c.env.REFRESH_TOKEN_SECRET,
        refreshExpiry: c.env.REFRESH_TOKEN_EXPIRY,
      }
    )
    await db
      .update(users)
      .set({
        refreshToken: tokens.refreshToken,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(users.id, userRecord.id))
    setAuthCookies(c, tokens.accessToken, tokens.refreshToken)
    return c.json(HTTP.Response(HttpPhrase.OK, null), HttpStatus.OK)
  })
  .post('/logout', authMiddleware, async c => {
    const userId = c.get('user')
    const db = c.get('db')
    await db
      .update(users)
      .set({ refreshToken: null })
      .where(eq(users.id, userId))
    clearAuthCookies(c)
    return c.json(HTTP.Response(HttpPhrase.OK, null), HttpStatus.OK)
  })
  .post(
    '/change-password',
    authMiddleware,
    zValidator('json', changePasswordSchema),
    async c => {
      const userId = c.get('user')
      const { currentPassword, newPassword } = c.req.valid('json')
      const db = c.get('db')
      const userRecord = await db.query.users.findFirst({
        columns: {
          id: true,
          password: true,
        },
        where: {
          id: userId,
        },
      })
      if (!userRecord) {
        throw HTTP.Error(HttpStatus.NOT_FOUND, 'User not found')
      }
      const isMatch = await passwordMatch(currentPassword, userRecord.password)
      if (!isMatch) {
        throw HTTP.Error(
          HttpStatus.UNAUTHORIZED,
          'Current password is incorrect'
        )
      }
      const hashedPassword = await hashPassword(newPassword)
      await db
        .update(users)
        .set({
          password: hashedPassword,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, userId))
      return c.json(HTTP.Response(HttpPhrase.OK, null), HttpStatus.OK)
    }
  )
  .get('/current-user', authMiddleware, async c => {
    const userId = c.get('user')
    const db = c.get('db')
    const userRecord = await db.query.users.findFirst({
      columns: {
        id: true,
        username: true,
        fullname: true,
        email: true,
        avatar: true,
        coverImage: true,
        createdAt: true,
        updatedAt: true,
      },
      where: {
        id: userId,
      },
    })
    if (!userRecord) {
      throw HTTP.Error(HttpStatus.NOT_FOUND, 'User not found')
    }
    return c.json(
      HTTP.Response(HttpPhrase.OK, { user: userRecord }),
      HttpStatus.OK
    )
  })
  .patch(
    '/update-account',
    authMiddleware,
    zValidator('json', updateAccountDetailsSchema),
    async c => {
      const userId = c.get('user')
      const { fullname, username, email } = c.req.valid('json')
      const db = c.get('db')
      if (email || username) {
        const conditions: ReturnType<typeof eq>[] = []
        if (email) conditions.push(eq(users.email, email))
        if (username) conditions.push(eq(users.username, username))
        const [existingUser] = await db
          .select()
          .from(users)
          .where(and(or(...conditions), not(eq(users.id, userId))))
          .limit(1)
        if (existingUser) {
          throw HTTP.Error(
            HttpStatus.CONFLICT,
            'Email or username already exists'
          )
        }
      }
      const [updatedUser] = await db
        .update(users)
        .set({
          fullname: fullname ?? undefined,
          username: username ?? undefined,
          email: email ?? undefined,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, userId))
        .returning({
          id: users.id,
          fullname: users.fullname,
          username: users.username,
          email: users.email,
          avatar: users.avatar,
          coverImage: users.coverImage,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
      return c.json(
        HTTP.Response(HttpPhrase.OK, { user: updatedUser }),
        HttpStatus.OK
      )
    }
  )
  .patch(
    '/avatar',
    authMiddleware,
    zValidator('form', z.object({ avatar: imageFile })),
    async c => {
      const userId = c.get('user')
      const { avatar } = c.req.valid('form')
      if (!(avatar instanceof File)) {
        throw HTTP.Error(
          HttpStatus.BAD_REQUEST,
          'Valid avatar file is required'
        )
      }
      const origin = new URL(c.req.url).origin
      const { url } = await uploadToR2(
        avatar,
        c.env.MEDIA_BUCKET,
        origin,
        'avatars'
      )
      const db = c.get('db')
      const [updatedUser] = await db
        .update(users)
        .set({
          avatar: url,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, userId))
        .returning({
          id: users.id,
          fullname: users.fullname,
          username: users.username,
          email: users.email,
          avatar: users.avatar,
          coverImage: users.coverImage,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
      return c.json(
        HTTP.Response(HttpPhrase.OK, { user: updatedUser }),
        HttpStatus.OK
      )
    }
  )
  .patch(
    '/cover-image',
    authMiddleware,
    zValidator('form', z.object({ coverImage: imageFile })),
    async c => {
      const userId = c.get('user')
      const { coverImage } = c.req.valid('form')
      if (!(coverImage instanceof File)) {
        throw HTTP.Error(
          HttpStatus.BAD_REQUEST,
          'Valid cover image file is required'
        )
      }
      const origin = new URL(c.req.url).origin
      const { url } = await uploadToR2(
        coverImage,
        c.env.MEDIA_BUCKET,
        origin,
        'covers'
      )
      const db = c.get('db')
      const [updatedUser] = await db
        .update(users)
        .set({
          coverImage: url,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(users.id, userId))
        .returning({
          id: users.id,
          fullname: users.fullname,
          username: users.username,
          email: users.email,
          avatar: users.avatar,
          coverImage: users.coverImage,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
      return c.json(
        HTTP.Response(HttpPhrase.OK, { user: updatedUser }),
        HttpStatus.OK
      )
    }
  )
  .get('/c/:username', zValidator('param', usernameParam), async c => {
    const { username } = c.req.valid('param')
    const db = c.get('db')
    const [channelUser] = await db
      .select({
        id: users.id,
        fullname: users.fullname,
        username: users.username,
        email: users.email,
        avatar: users.avatar,
        coverImage: users.coverImage,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.username, username.toLowerCase()))
      .limit(1)
    if (!channelUser) {
      throw HTTP.Error(HttpStatus.NOT_FOUND, 'Channel does not exist')
    }
    const [[subscriberCount], [subscribedToCount]] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(subscriptions)
        .where(eq(subscriptions.channelId, channelUser.id)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(subscriptions)
        .where(eq(subscriptions.subscriberId, channelUser.id)),
    ])
    let isSubscribed = false
    const authHeader = c.req.header('authorization')
    if (authHeader) {
      const [type, token] = authHeader.split(' ')
      if (type?.toLowerCase() === 'bearer' && token) {
        const payload = await verifyAccessToken(
          token,
          c.env.ACCESS_TOKEN_SECRET
        )
        const currentUserId = payload?.userId as string | undefined
        if (currentUserId) {
          const [existingSub] = await db
            .select({ id: subscriptions.id })
            .from(subscriptions)
            .where(
              and(
                eq(subscriptions.subscriberId, currentUserId),
                eq(subscriptions.channelId, channelUser.id)
              )
            )
            .limit(1)
          isSubscribed = !!existingSub
        }
      }
    }
    return c.json(
      HTTP.Response(HttpPhrase.OK, {
        user: {
          ...channelUser,
          subscribersCount: subscriberCount?.count ?? 0,
          channelsSubscribedToCount: subscribedToCount?.count ?? 0,
          isSubscribed,
        },
      }),
      HttpStatus.OK
    )
  })

export default user
export type UserType = typeof user
