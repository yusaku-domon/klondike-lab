import { addWonDay, isDay, type Day } from '../domain/dailyDeal'
import { writeItem } from './storage'

export const DAILY_DEAL_STORAGE_KEY = 'klondike-lab.dailyDeal'

export function saveWonDays(wonDays: readonly Day[]): boolean {
  try {
    writeItem(DAILY_DEAL_STORAGE_KEY, JSON.stringify({ wonDays }))
    return true
  } catch {
    return false
  }
}

/** Checks each day on its own: a bad one must not cost the player the
 * streak. */
export function loadWonDays(): Day[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DAILY_DEAL_STORAGE_KEY) ?? 'null')
    const wonDays = (saved as { wonDays?: unknown } | null)?.wonDays
    return Array.isArray(wonDays) ? wonDays.filter(isDay).reduce<Day[]>(addWonDay, []) : []
  } catch {
    return []
  }
}
