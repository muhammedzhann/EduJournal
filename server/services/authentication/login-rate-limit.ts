import { createHash } from 'node:crypto'
import type { H3Event } from 'h3'
import { query } from '../../utils/db'

export async function consumeLoginAttempt(event: H3Event) {
  // Use the immediate connection address. Trusting arbitrary forwarded headers
  // would let clients select a new bucket on every request.
  const address = getRequestIP(event) ?? 'unknown'
  const sourceDigest = createHash('sha256').update(address).digest('hex')
  const result = await query(
    `INSERT INTO public.login_rate_limits AS limit_bucket (source_digest, window_started_at, attempts)
     VALUES ($1, statement_timestamp(), 1)
     ON CONFLICT (source_digest) DO UPDATE
     SET window_started_at = CASE
           WHEN limit_bucket.window_started_at <= EXCLUDED.window_started_at - INTERVAL '1 minute'
           THEN EXCLUDED.window_started_at ELSE limit_bucket.window_started_at END,
         attempts = CASE
           WHEN limit_bucket.window_started_at <= EXCLUDED.window_started_at - INTERVAL '1 minute'
           THEN 1 ELSE limit_bucket.attempts + 1 END
     WHERE limit_bucket.window_started_at <= EXCLUDED.window_started_at - INTERVAL '1 minute'
        OR limit_bucket.attempts < 10
     RETURNING attempts`,
    [sourceDigest]
  )

  if (!result.rows[0]) {
    setResponseHeader(event, 'Retry-After', 60)
    throw createError({ statusCode: 429, message: 'Тым көп сұрау жіберілді. Бір минуттан кейін қайталаңыз.' })
  }
}
