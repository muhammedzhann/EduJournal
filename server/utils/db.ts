import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg'

let pool: Pool | undefined

function sqlState(error: unknown) {
  if (!error || typeof error !== 'object' || !('code' in error)) return undefined
  return String(error.code)
}

function logDatabaseError(message: string, error: unknown) {
  console.error(message, sqlState(error) ?? 'unknown')
}

function toDatabaseError(error: unknown) {
  const code = sqlState(error)
  if (code === '23505') {
    return createError({ statusCode: 409, message: 'Бұл мән бұрыннан тіркелген.' })
  }
  if (code === '23503') {
    return createError({ statusCode: 409, message: 'Бұл жазба басқа деректермен байланысқан.' })
  }
  if (code === '23514' && error && typeof error === 'object' && 'constraint' in error &&
      error.constraint === 'examinations_academic_period') {
    return createError({ statusCode: 400, message: 'Емтихан үшін пәнді және оның сессия мерзіміндегі күнді таңдаңыз.' })
  }
  if (code === '23514' && error && typeof error === 'object' && 'constraint' in error &&
      error.constraint === 'assessments_academic_period') {
    return createError({ statusCode: 400, message: 'Күнді оқу аптасына сай таңдаңыз: рубежкалар 7 және 15-аптада, сессия сабақтан кейін.' })
  }
  if (code === '23502' || code === '23514' || code === '22001' || code === '22003') {
    return createError({ statusCode: 400, message: 'Мәліметтер дерекқор талабына сай емес.' })
  }
  if (code === '40001' || code === '40P01') {
    return createError({ statusCode: 409, message: 'Мәліметтер бір уақытта өзгертілді. Әрекетті қайталаңыз.' })
  }
  return null
}

function requestFailed() {
  return createError({ statusCode: 503, message: 'Дерекқор сұрауын орындау мүмкін болмады.' })
}

function getPool() {
  if (!pool) {
    const config = useRuntimeConfig()
    if (!config.databaseUrl) {
      throw requestFailed()
    }

    pool = new Pool({
      connectionString: config.databaseUrl,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000
    })
    pool.on('error', (error) => {
      logDatabaseError('Unexpected PostgreSQL pool error:', error)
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
    logDatabaseError('PostgreSQL query failed:', error)
    throw requestFailed()
  }
}

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>) {
  let client: PoolClient
  try {
    client = await getPool().connect()
  } catch (error) {
    logDatabaseError('Could not connect to PostgreSQL:', error)
    throw requestFailed()
  }
  let discardConnection = false
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      discardConnection = true
      logDatabaseError('PostgreSQL transaction rollback failed:', rollbackError)
    }
    if (error && typeof error === 'object' && 'statusCode' in error) throw error
    const databaseError = toDatabaseError(error)
    if (databaseError) throw databaseError
    logDatabaseError('PostgreSQL transaction failed:', error)
    throw requestFailed()
  } finally {
    client.release(discardConnection)
  }
}
