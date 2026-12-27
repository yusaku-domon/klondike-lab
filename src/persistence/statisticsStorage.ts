import type { Statistics } from '../domain/statistics'
import { writeItem } from './storage'

export const STATISTICS_STORAGE_KEY = 'klondike-lab.statistics'

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

export function saveStatistics(statistics: Statistics): boolean {
  try {
    writeItem(STATISTICS_STORAGE_KEY, JSON.stringify(statistics))
    return true
  } catch {
    return false
  }
}

function readObject(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STATISTICS_STORAGE_KEY) ?? '{}')
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Checks each number on its own: a bad one, or one added in a later
 * version, must not cost the player all the others. */
export function loadStatistics(): Statistics {
  const saved = readObject()
  const count = (value: unknown) => (isCount(value) ? value : 0)
  const record = (value: unknown) => (isCount(value) ? value : null)
  return {
    wins: count(saved.wins),
    losses: count(saved.losses),
    currentStreak: count(saved.currentStreak),
    bestStreak: count(saved.bestStreak),
    bestSeconds: record(saved.bestSeconds),
    highScore: record(saved.highScore),
    fewestMoves: record(saved.fewestMoves),
  }
}
