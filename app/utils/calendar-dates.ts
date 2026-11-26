export function calendarDate(value: string) {
  return new Date(`${value}T00:00:00Z`)
}

export function calendarKey(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function localCalendarKey(date: Date) {
  return calendarKey(new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())))
}

export function offsetDays(date: Date, amount: number) {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + amount)
  return next
}

export function weekday(date: Date) {
  return (date.getUTCDay() + 6) % 7 + 1
}

export function monday(date: Date) {
  return offsetDays(date, 1 - weekday(date))
}
