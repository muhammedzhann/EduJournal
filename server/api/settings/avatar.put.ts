import { getRequestWebStream } from 'h3'
import { requireUser } from '../../utils/auth'
import { query } from '../../utils/db'

const limit = 512 * 1024
const unsupported = 'PNG немесе JPEG суретін таңдаңыз.'
const tooLarge = 'Сурет көлемі 512 КБ-тан аспауы керек.'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const mime = getRequestHeader(event, 'content-type')
  if (mime !== 'image/png' && mime !== 'image/jpeg') {
    throw createError({ statusCode: 415, message: unsupported })
  }
  if (Number(getRequestHeader(event, 'content-length')) > limit) {
    throw createError({ statusCode: 413, message: tooLarge })
  }
  const reader = getRequestWebStream(event)?.getReader()
  if (!reader) throw createError({ statusCode: 400, message: unsupported })
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        void reader.cancel().catch(() => {})
        throw createError({ statusCode: 413, message: tooLarge })
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const data = Buffer.concat(chunks, size)
  const imageMatchesType = mime === 'image/png'
    ? data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) && data.subarray(-8, -4).toString() === 'IEND'
    : data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')) && data.subarray(-2).equals(Buffer.from('ffd9', 'hex'))
  if (!imageMatchesType) throw createError({ statusCode: 415, message: unsupported })

  await query(
    `INSERT INTO public.account_settings (user_id, avatar_data, avatar_mime, avatar_updated_at)
     VALUES ($1, $2, $3, clock_timestamp())
     ON CONFLICT (user_id) DO UPDATE SET avatar_data = EXCLUDED.avatar_data,
       avatar_mime = EXCLUDED.avatar_mime, avatar_updated_at = EXCLUDED.avatar_updated_at`,
    [user.id, data, mime]
  )
  return { success: true }
})
