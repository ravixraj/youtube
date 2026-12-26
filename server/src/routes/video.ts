import { and, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { factory } from '#app'
import { videos } from '#db/schema'
import { HTTP, HttpPhrase, HttpStatus } from '#lib/http'
import { uploadToR2 } from '#lib/r2'
import { zValidator } from '#lib/zValidator'
import { authMiddleware } from '#middlewares/auth'

const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const ACCEPTED_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const

const videoIdParam = z.object({ videoId: z.uuid('Invalid video ID') })

export const searchVideosSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  query: z.string().trim().optional(),
  username: z.string().trim().optional(),
  sortBy: z.enum(['createdAt', 'viewCount', 'duration']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
})

const createVideoSchema = z.object({
  title: z
    .string()
    .min(1, { error: 'Title is required' })
    .max(60, { error: 'Title too long' }),
  description: z.string().max(160, { error: 'Description too long' }),
  isPublished: z.stringbool().default(true),
  duration: z.coerce.number().min(0).default(0),
  videoFile: z
    .file()
    .min(1, { error: 'Video file is required' })
    .transform(value => value as File),
  thumbnail: z
    .file()
    .min(1, { error: 'File required' })
    .max(MAX_IMAGE_BYTES, { error: `Max size ${MAX_IMAGE_BYTES} bytes` })
    .mime([...ACCEPTED_MIMES], {
      error: `Allowed types: ${ACCEPTED_MIMES.join(', ')}`,
    })
    .transform(value => value as File),
})

const updateVideoSchema = z.object({
  title: z
    .string()
    .min(1, { error: 'Title is required' })
    .max(60, { error: 'Title too long' }),
  description: z.string().max(160, { error: 'Description too long' }),
})

const video = factory
  .createApp()
  .basePath('/videos')
  .get('/', zValidator('query', searchVideosSchema), async c => {
    const { page, limit, query, username, sortBy, sortOrder } =
      c.req.valid('query')
    const db = c.get('db')
    const skip = (page - 1) * limit
    const where = {
      isPublished: true,
      ...(query ? { title: { ilike: `%${query}%` } } : {}),
      ...(username ? { user: { username: { ilike: `%${username}%` } } } : {}),
    }
    const orderBy = {
      [sortBy]: sortOrder,
    }
    const result = await db.query.videos.findMany({
      where,
      orderBy,
      limit,
      offset: skip,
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
    })
    const videoItems = result.map(({ user, ...rest }) =>
      Object.assign(rest, { owner: user })
    )
    return c.json(
      HTTP.Response(HttpPhrase.OK, { videos: videoItems }),
      HttpStatus.OK
    )
  })
  .get('/:videoId', zValidator('param', videoIdParam), async c => {
    const { videoId } = c.req.valid('param')
    const db = c.get('db')
    const foundVideo = await db.query.videos.findFirst({
      where: {
        id: videoId,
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
    })
    if (!foundVideo) {
      throw HTTP.Error(HttpStatus.NOT_FOUND, 'Video does not exist')
    }
    const { user, ...rest } = foundVideo
    return c.json(
      HTTP.Response(HttpPhrase.OK, {
        video: Object.assign(rest, { owner: user }),
      }),
      HttpStatus.OK
    )
  })
  .post('/', authMiddleware, zValidator('form', createVideoSchema), async c => {
    const userId = c.get('user')
    const { title, description, isPublished, duration, videoFile, thumbnail } =
      c.req.valid('form')
    const origin = new URL(c.req.url).origin
    const [videoUpload, thumbnailUpload] = await Promise.all([
      uploadToR2(videoFile, c.env.MEDIA_BUCKET, origin, 'videos'),
      uploadToR2(thumbnail, c.env.MEDIA_BUCKET, origin, 'thumbnails'),
    ])
    const db = c.get('db')
    const [newVideo] = await db
      .insert(videos)
      .values({
        userId,
        title,
        description,
        isPublished,
        videoFile: videoUpload.url,
        thumbnail: thumbnailUpload.url,
        duration: Math.round(duration),
      })
      .returning({
        id: videos.id,
        userId: videos.userId,
        videoFile: videos.videoFile,
        thumbnail: videos.thumbnail,
        title: videos.title,
        description: videos.description,
        duration: videos.duration,
        viewCount: videos.viewCount,
        isPublished: videos.isPublished,
        createdAt: videos.createdAt,
        updatedAt: videos.updatedAt,
      })
    return c.json(
      HTTP.Response(HttpPhrase.CREATED, { video: newVideo }),
      HttpStatus.CREATED
    )
  })
  .patch(
    '/:videoId',
    authMiddleware,
    zValidator('param', videoIdParam),
    zValidator('json', updateVideoSchema),
    async c => {
      const userId = c.get('user')
      const { videoId } = c.req.valid('param')
      const { title, description } = c.req.valid('json')
      const db = c.get('db')
      const [updatedVideo] = await db
        .update(videos)
        .set({
          title,
          description,
          updatedAt: new Date().toISOString(),
        })
        .where(and(eq(videos.id, videoId), eq(videos.userId, userId)))
        .returning({
          id: videos.id,
          userId: videos.userId,
          videoFile: videos.videoFile,
          thumbnail: videos.thumbnail,
          title: videos.title,
          description: videos.description,
          duration: videos.duration,
          viewCount: videos.viewCount,
          isPublished: videos.isPublished,
          createdAt: videos.createdAt,
          updatedAt: videos.updatedAt,
        })
      return c.json(
        HTTP.Response(HttpPhrase.OK, { video: updatedVideo }),
        HttpStatus.OK
      )
    }
  )
  .delete(
    '/:videoId',
    authMiddleware,
    zValidator('param', videoIdParam),
    async c => {
      const userId = c.get('user')
      const { videoId } = c.req.valid('param')
      const db = c.get('db')
      const [deletedVideo] = await db
        .delete(videos)
        .where(and(eq(videos.id, videoId), eq(videos.userId, userId)))
        .returning({
          id: videos.id,
          userId: videos.userId,
          videoFile: videos.videoFile,
          thumbnail: videos.thumbnail,
          title: videos.title,
          description: videos.description,
          duration: videos.duration,
          viewCount: videos.viewCount,
          isPublished: videos.isPublished,
          createdAt: videos.createdAt,
          updatedAt: videos.updatedAt,
        })
      return c.json(
        HTTP.Response(HttpPhrase.OK, { video: deletedVideo }),
        HttpStatus.OK
      )
    }
  )
  .patch(
    '/toggle/publish/:videoId',
    authMiddleware,
    zValidator('param', videoIdParam),
    async c => {
      const userId = c.get('user')
      const { videoId } = c.req.valid('param')
      const db = c.get('db')
      const [updatedVideo] = await db
        .update(videos)
        .set({
          isPublished: sql`NOT ${videos.isPublished}`,
          updatedAt: new Date().toISOString(),
        })
        .where(and(eq(videos.id, videoId), eq(videos.userId, userId)))
        .returning({
          id: videos.id,
          userId: videos.userId,
          videoFile: videos.videoFile,
          thumbnail: videos.thumbnail,
          title: videos.title,
          description: videos.description,
          duration: videos.duration,
          viewCount: videos.viewCount,
          isPublished: videos.isPublished,
          createdAt: videos.createdAt,
          updatedAt: videos.updatedAt,
        })
      return c.json(
        HTTP.Response(HttpPhrase.OK, { video: updatedVideo }),
        HttpStatus.OK
      )
    }
  )

export default video
export type VideoType = typeof video
