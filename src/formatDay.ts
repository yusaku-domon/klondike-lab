import type { Day } from './domain/dailyDeal'

/** A day is a date without a time: read and written in UTC, it can't slip
 * into the day before. */
export function formatDay(day: Day, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
}
