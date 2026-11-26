export type DashboardRow = Record<string, unknown>


class ApiResponseError extends Error {
  readonly data: { message: string }

  constructor(readonly statusCode: number, message: string) {
    super(message)
    this.data = { message }
  }
}

export function getErrorMessage(error: unknown, fallback: string) {
  if (!error || typeof error !== 'object' || !('data' in error)) return fallback
  const data = error.data
  if (!data || typeof data !== 'object') return fallback
  if ('message' in data && typeof data.message === 'string') return data.message
  if ('statusMessage' in data && typeof data.statusMessage === 'string') return data.statusMessage
  return fallback
}

export async function apiFetch<T>(url: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const multipart = options.body instanceof FormData
  const response = await fetch(url, {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    headers: options.body === undefined || multipart ? undefined : { 'Content-Type': 'application/json' },
    body: multipart ? options.body as FormData : options.body === undefined ? undefined : JSON.stringify(options.body)
  })
  const payload: unknown = await response.json()
  if (!response.ok) {
    const message = payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
      ? payload.message
      : payload && typeof payload === 'object' && 'statusMessage' in payload && typeof payload.statusMessage === 'string'
        ? payload.statusMessage
        : 'Сұранысты орындау мүмкін болмады.'
    throw new ApiResponseError(response.status, message)
  }
  return payload as T
}

export function text(value: unknown) {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}
