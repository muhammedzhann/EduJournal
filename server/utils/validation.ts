import type { H3Event } from 'h3'
import type { ZodType, ZodTypeDef } from 'zod'

export async function readBodySchema<T>(event: H3Event, schema: ZodType<T, ZodTypeDef, unknown>): Promise<T> {
  return validateBody(await readBody(event), schema)
}

export function validateBody<T>(body: unknown, schema: ZodType<T, ZodTypeDef, unknown>): T {
  const result = schema.safeParse(body)
  if (!result.success) {
    throw createError({
      statusCode: 400,
      message: 'Мәліметтерді тексеріңіз.',
      data: { issues: result.error.flatten() }
    })
  }
  return result.data
}

export function positiveId(value: string) {
  if (!/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n) {
    throw createError({ statusCode: 400, message: 'ID форматы қате.' })
  }
  return value
}
