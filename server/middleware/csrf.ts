export default defineEventHandler((event) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(event.method)) return

  const origin = getRequestHeader(event, 'origin')
  const fetchSite = getRequestHeader(event, 'sec-fetch-site')
  if (origin && (!URL.canParse(origin) || new URL(origin).origin !== getRequestURL(event).origin)) {
    throw createError({ statusCode: 403, message: 'Cross-origin сұрауына тыйым салынды.' })
  }
  if (fetchSite === 'cross-site') {
    throw createError({ statusCode: 403, message: 'Cross-origin сұрауына тыйым салынды.' })
  }
})
