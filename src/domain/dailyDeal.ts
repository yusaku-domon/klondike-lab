import { DAILY_DEAL_OFFSETS } from './dailyDealOffsets'
import type { ShuffleSeed } from './shuffle'

/** A calendar day where the player is, such as '2026-12-28'. Sorts by date. */
export type Day = string

const DAY_MS = 24 * 60 * 60 * 1000

export function dayOf(date: Date): Day {
  const pad = (value: number, length: number) => String(value).padStart(length, '0')
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`
}

/** Days since 1970. Counted in UTC, where every day has 24 hours. */
function dayNumber(day: Day): number {
  return Date.parse(`${day}T00:00:00Z`) / DAY_MS
}

function dayFromNumber(number: number): Day {
  return new Date(number * DAY_MS).toISOString().slice(0, 10)
}

export function isDay(value: unknown): value is Day {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false
  const number = dayNumber(value)
  // 30 February parses as nothing in some engines and as 2 March in others.
  return Number.isInteger(number) && dayFromNumber(number) === value
}

/** How many seeds scripts/findDailyDeals.ts may try for one day. */
export const SEEDS_PER_DAY = 16

export function candidateSeed(index: number, offset: number): ShuffleSeed {
  return 1_000_000 + index * SEEDS_PER_DAY + offset
}

/** The same deal for everyone, without asking a server. All of them have
 * been shown to be winnable; after ten years they start over. */
export function dailySeed(day: Day): ShuffleSeed {
  const { length } = DAILY_DEAL_OFFSETS
  const index = ((dayNumber(day) % length) + length) % length
  return candidateSeed(index, parseInt(DAILY_DEAL_OFFSETS[index]!, SEEDS_PER_DAY))
}

/** `wonDays` is sorted and has each day once. */
export function addWonDay(wonDays: readonly Day[], day: Day): Day[] {
  return [...new Set([...wonDays, day])].sort()
}

/** How many days in a row were won, the last of them `day`. */
export function streakEndingOn(wonDays: readonly Day[], day: Day): number {
  const won = new Set(wonDays)
  const last = dayNumber(day)
  let length = 0
  while (won.has(dayFromNumber(last - length))) length++
  return length
}

/** Today's deal doesn't break the streak while there is still time to win it. */
export function currentStreak(wonDays: readonly Day[], today: Day): number {
  return streakEndingOn(wonDays, today) || streakEndingOn(wonDays, dayFromNumber(dayNumber(today) - 1))
}

export function bestStreak(wonDays: readonly Day[]): number {
  let best = 0
  let length = 0
  let previous = -Infinity
  for (const number of wonDays.map(dayNumber)) {
    length = number === previous + 1 ? length + 1 : 1
    best = Math.max(best, length)
    previous = number
  }
  return best
}
