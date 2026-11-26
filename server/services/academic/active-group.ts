import type { PoolClient } from 'pg'

export async function requireActiveGroup(client: PoolClient, groupId: number) {
  const group = await client.query(
    'SELECT 1 FROM public.groups WHERE id = $1 AND archived_at IS NULL FOR SHARE',
    [groupId]
  )
  if (!group.rowCount) {
    throw createError({ statusCode: 409, message: 'Белсенді топты таңдаңыз.' })
  }
}
