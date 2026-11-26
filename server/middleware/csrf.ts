export default defineEventHandler((event) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(event.method)) return

  const origin = getRequestHeader(event, 'origin')
  const fetchSite = getRequestHeader(event, 'sec-fetch-site')
  const mismatchedOrigin = origin && (!URL.canParse(origin) || new URL(origin).origin !== getRequestURL(event).origin)
  if (mismatchedOrigin || fetchSite === 'cross-site' || fetchSite === 'same-site') {
    throw createError({ statusCode: 403, message: 'Cross-origin сұрауына тыйым салынды.' })
  }
})
