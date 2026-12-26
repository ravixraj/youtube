import { HTTP, HttpStatus } from './http'

const EXT_BY_MIME: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

type MediaFolder = 'videos' | 'thumbnails' | 'avatars' | 'covers'

const getExtension = (file: File) => {
  const fromName = file.name?.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()
  if (fromName) return fromName
  return EXT_BY_MIME[file.type] ?? 'bin'
}

export const uploadToR2 = async (
  file: File,
  bucket: R2Bucket,
  origin: string,
  folder: MediaFolder
) => {
  try {
    const key = `${folder}/${crypto.randomUUID()}.${getExtension(file)}`
    await bucket.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || 'application/octet-stream' },
    })
    return { url: new URL(`/media/${key}`, origin).toString() }
  } catch (error: any) {
    throw HTTP.Error(
      HttpStatus.BAD_REQUEST,
      error.message ?? 'Failed to upload file to R2'
    )
  }
}
