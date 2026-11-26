import { calendarDate, calendarKey, offsetDays } from './calendar-dates'

export function academicCalendar(academicYear: string, term: string) {
  if (!/^\d{4}-\d{4}$/.test(academicYear) || !['1', '2'].includes(term)) return null
  const firstYear = Number(academicYear.slice(0, 4))
  const secondYear = Number(academicYear.slice(5))
  if (firstYear < 1000 || secondYear !== firstYear + 1) return null
  const start = term === '1' ? `${firstYear}-09-01` : `${secondYear}-03-01`
  return {
    start,
    end: calendarKey(offsetDays(calendarDate(start), 104)),
    sessionEnd: calendarKey(offsetDays(calendarDate(start), 149))
  }
}

export function academicDay(date: string, start: string, end: string) {
  if (!date || !start || !end || date < start) return null
  if (date > end) return { label: 'Сессия', category: 'session', slot: '1' } as const
  const week = Math.floor((calendarDate(date).getTime() - calendarDate(start).getTime()) / 604800000) + 1
  if (week === 7) return { label: '7-апта · Рубежка 1', category: 'midterm', slot: '1' } as const
  if (week === 15) return { label: '15-апта · Рубежка 2', category: 'midterm', slot: '2' } as const
  return null
}
