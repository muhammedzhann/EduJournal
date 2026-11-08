import type { H3Event } from 'h3'
import type { ZodType } from 'zod'

export async function readBodySchema<T>(event: H3Event, schema: ZodType<T>): Promise<T> {
  const body: unknown = await readBody(event)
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
  if (!/^[1-9]\d*$/.test(value)) {
    throw createError({ statusCode: 400, message: 'ID форматы қате.' })
  }
  return value
}
