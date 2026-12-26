import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { factory } from '#app'
import { subscriptions, tweets } from '#db/schema'
import { HTTP, HttpPhrase, HttpStatus } from '#lib/http'
import { zValidator } from '#lib/zValidator'
import { authMiddleware } from '#middlewares/auth'

const tweetIdParam = z.object({ tweetId: z.uuid('Invalid tweet ID') })

const userIdParam = z.object({ userId: z.uuid('Invalid user ID') })

const createTweetSchema = z.object({
  content: z
    .string()
    .min(1, 'Tweet content cannot be empty')
    .max(200, 'Tweet cannot exceed 200 characters'),
})

const updateTweetSchema = z.object({
  content: z
    .string()
    .min(1, 'Tweet content cannot be empty')
    .max(200, 'Tweet cannot exceed 200 characters'),
})

const tweet = factory
  .createApp()
  .basePath('/tweets')
  .get('/user/:userId', zValidator('param', userIdParam), async c => {
    const { userId } = c.req.valid('param')
    const db = c.get('db')
    const tweetList = await db.query.tweets.findMany({
      where: {
        userId,
      },
      with: {
        user: {
          columns: {
            id: true,
            username: true,
            fullname: true,
            avatar: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      limit: 10,
    })
    if (!tweetList) {
      throw HTTP.Error(HttpStatus.NOT_FOUND, 'Tweets not found')
    }
    return c.json(
      HTTP.Response(HttpPhrase.OK, { tweets: tweetList }),
      HttpStatus.OK
    )
  })
  .get('/feed', authMiddleware, async c => {
    const userId = c.get('user')
    const db = c.get('db')
    const subscribedChannels = await db
      .select({ channelId: subscriptions.channelId })
      .from(subscriptions)
      .where(eq(subscriptions.subscriberId, userId))
    const channelIds = [userId, ...subscribedChannels.map(s => s.channelId)]
    const uniqueChannelIds = [...new Set(channelIds)]
    const feed = await db.query.tweets.findMany({
      columns: {
        id: true,
        userId: true,
        content: true,
        createdAt: true,
        updatedAt: true,
      },
      with: {
        user: {
          columns: {
            id: true,
            username: true,
            fullname: true,
            avatar: true,
          },
        },
      },
      where: {
        userId: { in: uniqueChannelIds },
      },
      orderBy: { createdAt: 'desc' },
      limit: 50,
    })
    return c.json(HTTP.Response(HttpPhrase.OK, { tweets: feed }), HttpStatus.OK)
  })
  .post('/', authMiddleware, zValidator('json', createTweetSchema), async c => {
    const userId = c.get('user')
    const { content } = c.req.valid('json')
    const db = c.get('db')
    const [newTweet] = await db
      .insert(tweets)
      .values({
        userId,
        content,
      })
      .returning({
        id: tweets.id,
        userId: tweets.userId,
        content: tweets.content,
        createdAt: tweets.createdAt,
        updatedAt: tweets.updatedAt,
      })
    if (!newTweet) {
      throw HTTP.Error(HttpStatus.NOT_FOUND, 'Failed to create tweet')
    }
    return c.json(
      HTTP.Response(HttpPhrase.CREATED, { tweet: newTweet }),
      HttpStatus.CREATED
    )
  })
  .patch(
    '/:tweetId',
    authMiddleware,
    zValidator('param', tweetIdParam),
    zValidator('json', updateTweetSchema),
    async c => {
      const userId = c.get('user')
      const { tweetId } = c.req.valid('param')
      const { content } = c.req.valid('json')
      const db = c.get('db')
      const [updatedTweet] = await db
        .update(tweets)
        .set({
          content,
          updatedAt: new Date().toISOString(),
        })
        .where(and(eq(tweets.id, tweetId), eq(tweets.userId, userId)))
        .returning({
          id: tweets.id,
          userId: tweets.userId,
          content: tweets.content,
          createdAt: tweets.createdAt,
          updatedAt: tweets.updatedAt,
        })
      if (!updatedTweet) {
        throw HTTP.Error(
          HttpStatus.NOT_FOUND,
          'Tweet not found or you are not authorized to update it'
        )
      }
      return c.json(
        HTTP.Response(HttpPhrase.OK, { tweet: updatedTweet }),
        HttpStatus.OK
      )
    }
  )
  .delete(
    '/:tweetId',
    authMiddleware,
    zValidator('param', tweetIdParam),
    async c => {
      const userId = c.get('user')
      const { tweetId } = c.req.valid('param')
      const db = c.get('db')
      const [deletedTweet] = await db
        .delete(tweets)
        .where(and(eq(tweets.id, tweetId), eq(tweets.userId, userId)))
        .returning({
          id: tweets.id,
          userId: tweets.userId,
          content: tweets.content,
          createdAt: tweets.createdAt,
          updatedAt: tweets.updatedAt,
        })
      if (!deletedTweet) {
        throw HTTP.Error(
          HttpStatus.NOT_FOUND,
          'Tweet not found or you are not authorized to delete it'
        )
      }
      return c.json(
        HTTP.Response(HttpPhrase.OK, { tweet: deletedTweet }),
        HttpStatus.OK
      )
    }
  )

export default tweet
export type TweetType = typeof tweet
