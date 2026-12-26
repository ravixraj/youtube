import { factory } from '#app'
import { HTTP, HttpStatus } from '#lib/http'

const RANGE_HEADER = /^bytes=(\d*)-(\d*)$/

export const media = factory.createApp().get('/*', async c => {
  const rawKey = c.req.path.slice('/media/'.length)
  let key: string
  try {
    key = decodeURIComponent(rawKey)
  } catch {
    throw HTTP.Error(HttpStatus.BAD_REQUEST, 'Invalid media key')
  }
  if (!key || key.includes('..') || key.startsWith('/')) {
    throw HTTP.Error(HttpStatus.BAD_REQUEST, 'Invalid media key')
  }

  const range = c.req.header('range')
  const match = range?.match(RANGE_HEADER)
  const object = match
    ? await c.env.MEDIA_BUCKET.get(key, {
        range: match[2]
          ? {
              offset: Number(match[1] || 0),
              length: Number(match[2]) - Number(match[1] || 0) + 1,
            }
          : { offset: Number(match[1] || 0) },
      })
    : await c.env.MEDIA_BUCKET.get(key)

  if (!object) {
    throw HTTP.Error(HttpStatus.NOT_FOUND, 'Media not found')
  }

  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  headers.set('cache-control', 'public, max-age=31536000, immutable')
  headers.set('accept-ranges', 'bytes')

  const status = object.range ? HttpStatus.PARTIAL_CONTENT : HttpStatus.OK
  if (object.range && !('suffix' in object.range)) {
    const start = object.range.offset ?? 0
    const length = object.range.length ?? object.size - start
    headers.set(
      'content-range',
      `bytes ${start}-${start + length - 1}/${object.size}`
    )
  }

  return new Response(object.body, { status, headers })
})
