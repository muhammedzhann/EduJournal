import type { H3Event } from 'h3'
import { getRequestWebStream } from 'h3'
import type { ZodType, ZodTypeDef } from 'zod'
import { readBodySchema, validateBody } from '../../utils/validation'

const maximumFileBytes = 8 * 1024 * 1024
const maximumRequestBytes = maximumFileBytes + 64 * 1024
const wordStreamName = Buffer.from('WordDocument\0', 'utf16le')
const compoundSignature = Buffer.from('d0cf11e0a1b11ae1', 'hex')

function isWordDocument(buffer: Buffer) {
  if (!buffer.subarray(0, 8).equals(compoundSignature)) return false
  for (let offset = 512; offset + 128 <= buffer.length; offset += 128) {
    if (buffer[offset + 66] === 2 && buffer.readUInt16LE(offset + 64) === wordStreamName.length &&
        buffer.subarray(offset, offset + wordStreamName.length).equals(wordStreamName)) return true
  }
  return false
}

function isWordPackage(buffer: Buffer) {
  if (buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50) return false
  const firstPossibleEnd = Math.max(0, buffer.length - 65557)
  for (let end = buffer.length - 22; end >= firstPossibleEnd; end--) {
    if (buffer.readUInt32LE(end) !== 0x06054b50 || end + 22 + buffer.readUInt16LE(end + 20) !== buffer.length) continue
    let offset = buffer.readUInt32LE(end + 16)
    const directoryEnd = offset + buffer.readUInt32LE(end + 12)
    if (directoryEnd !== end) return false
    const names = new Set<string>()
    while (offset + 46 <= directoryEnd && buffer.readUInt32LE(offset) === 0x02014b50) {
      const filenameLength = buffer.readUInt16LE(offset + 28)
      const filenameEnd = offset + 46 + filenameLength
      if (filenameEnd > directoryEnd) return false
      names.add(buffer.toString('utf8', offset + 46, filenameEnd))
      offset = filenameEnd + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32)
    }
    return offset === directoryEnd && names.has('[Content_Types].xml') && names.has('word/document.xml')
  }
  return false
}

function validateDocument(file: File, data: Buffer) {
  const name = file.name.normalize('NFC')
  const extension = name.split('.').at(-1)?.toLowerCase()
  const allowed = name.length <= 200 && !/[\x00-\x1f\x7f/\\]/.test(name) && (
    (extension === 'pdf' && data.subarray(0, 5).toString() === '%PDF-' && data.subarray(-1024).includes('%%EOF')) ||
    (extension === 'doc' && isWordDocument(data)) ||
    (extension === 'docx' && isWordPackage(data))
  )
  if (!allowed) throw createError({ statusCode: 415, message: 'Тек DOC, DOCX немесе PDF файлын жүктеңіз.' })
  return { name, data }
}

function sizeError() {
  return createError({ statusCode: 413, message: 'Файл көлемі 8 МБ-тан аспауы керек.' })
}

async function boundedMultipart(event: H3Event, contentType: string) {
  if (Number(getRequestHeader(event, 'content-length')) > maximumRequestBytes) throw sizeError()
  const reader = getRequestWebStream(event)?.getReader()
  if (!reader) throw createError({ statusCode: 400, message: 'Мәліметтерді тексеріңіз.' })
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maximumRequestBytes) {
      void reader.cancel().catch(() => {})
      throw sizeError()
    }
    chunks.push(value)
  }
  const body = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  try {
    return await new Response(body, { headers: { 'Content-Type': contentType } }).formData()
  } catch {
    throw createError({ statusCode: 400, message: 'Мәліметтерді тексеріңіз.' })
  }
}

export async function readAssessmentBody<T>(event: H3Event, schema: ZodType<T, ZodTypeDef, unknown>) {
  const contentType = getRequestHeader(event, 'content-type') ?? ''
  if (!contentType.toLowerCase().startsWith('multipart/form-data;')) {
    return { body: await readBodySchema(event, schema), document: null }
  }

  return readMultipartDocument(event, schema, 'assessment')
}

export async function readMultipartDocument<T>(event: H3Event, schema: ZodType<T, ZodTypeDef, unknown>, field: string) {
  const contentType = getRequestHeader(event, 'content-type') ?? ''
  if (!contentType.toLowerCase().startsWith('multipart/form-data;')) {
    throw createError({ statusCode: 415, message: 'Файлды таңдаңыз.' })
  }

  const parts = await boundedMultipart(event, contentType)
  const metadata = parts.get(field)
  const file = parts.get('document')
  if (typeof metadata !== 'string' || typeof file === 'string' ||
      parts.getAll(field).length !== 1 || parts.getAll('document').length > 1) {
    throw createError({ statusCode: 400, message: 'Мәліметтерді тексеріңіз.' })
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(metadata)
  } catch {
    throw createError({ statusCode: 400, message: 'Мәліметтерді тексеріңіз.' })
  }
  const body = validateBody(parsed, schema)
  if (!file) return { body, document: null }
  if (file.size > maximumFileBytes) throw sizeError()
  return { body, document: validateDocument(file, Buffer.from(await file.arrayBuffer())) }
}

export function sendDocumentDownload(event: H3Event, name: string, data: Buffer) {
  const encodedName = encodeURIComponent(name).replace(/['()*]/g, (character) =>
    '%' + character.charCodeAt(0).toString(16).toUpperCase())
  setResponseHeaders(event, {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodedName}`,
    'Content-Length': data.length
  })
  return data
}
