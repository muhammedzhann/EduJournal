import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg'

let pool: Pool | undefined

function toDatabaseError(error: unknown) {
  if (!error || typeof error !== 'object' || !('code' in error)) return null
  const code = String(error.code)
  if (code === '23505') {
    return createError({ statusCode: 409, message: 'Бұл мән бұрыннан тіркелген.' })
  }
  if (code === '23503') {
    return createError({ statusCode: 409, message: 'Бұл жазба басқа деректермен байланысқан.' })
  }
  if (code === '23502' || code === '23514') {
    return createError({ statusCode: 400, message: 'Мәліметтер дерекқор талабына сай емес.' })
  }
  return null
}

function getPool() {
  if (!pool) {
    const config = useRuntimeConfig()
    if (!config.databaseUrl) {
      throw createError({
        statusCode: 503,
        message: 'Database is not configured. Set DATABASE_URL in .env.'
      })
    }

    pool = new Pool({
      connectionString: config.databaseUrl,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000
    })
    pool.on('error', (error) => {
      console.error('Unexpected PostgreSQL pool error:', error)
    })
  }

  return pool
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = []
): Promise<QueryResult<T>> {
  try {
    return await getPool().query<T>(text, values)
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error
    }
    const databaseError = toDatabaseError(error)
    if (databaseError) throw databaseError
    console.error('PostgreSQL query failed:', error)
    throw createError({
      statusCode: 503,
      message: 'Database request failed. Check the PostgreSQL connection.'
    })
  }
}

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>) {
  let client: PoolClient
  try {
    client = await getPool().connect()
  } catch (error) {
    console.error('Could not connect to PostgreSQL:', error)
    throw createError({ statusCode: 503, message: 'PostgreSQL дерекқорына қосылу мүмкін болмады.' })
  }
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      console.error('PostgreSQL transaction rollback failed:', rollbackError)
    }
    if (error && typeof error === 'object' && 'statusCode' in error) throw error
    const databaseError = toDatabaseError(error)
    if (databaseError) throw databaseError
    throw error
  } finally {
    client.release()
  }
}
