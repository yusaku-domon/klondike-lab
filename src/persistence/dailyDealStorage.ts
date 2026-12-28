import { addWonDay, isDay, type Day } from '../domain/dailyDeal'
import { writeItem } from './storage'

export const DAILY_DEAL_STORAGE_KEY = 'klondike-lab.dailyDeal'
/** The deals of earlier days. A key of their own, as a tab that still runs a
 * version without them would drop them from the other one. */
export const LATE_DAILY_DEAL_STORAGE_KEY = 'klondike-lab.lateDailyDeal'

export function saveWonDays(wonDays: readonly Day[], key = DAILY_DEAL_STORAGE_KEY): boolean {
  try {
    writeItem(key, JSON.stringify({ wonDays }))
    return true
  } catch {
    return false
  }
}

/** Checks each day on its own: a bad one must not cost the player the
 * streak. */
export function loadWonDays(key = DAILY_DEAL_STORAGE_KEY): Day[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    const wonDays = (saved as { wonDays?: unknown } | null)?.wonDays
    return Array.isArray(wonDays) ? wonDays.filter(isDay).reduce<Day[]>(addWonDay, []) : []
  } catch {
    return []
  }
}
