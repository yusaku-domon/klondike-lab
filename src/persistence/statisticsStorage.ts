import type { DrawCount } from '../domain/deal'
import type { Statistics } from '../domain/statistics'
import { writeItem } from './storage'

/** Drawing three cards is a much harder game, so its results are kept apart. */
export const STATISTICS_STORAGE_KEYS: Record<DrawCount, string> = {
  1: 'klondike-lab.statistics',
  3: 'klondike-lab.statisticsDraw3',
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

export function saveStatistics(drawCount: DrawCount, statistics: Statistics): boolean {
  try {
    writeItem(STATISTICS_STORAGE_KEYS[drawCount], JSON.stringify(statistics))
    return true
  } catch {
    return false
  }
}

function readObject(key: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Checks each number on its own: a bad one, or one added in a later
 * version, must not cost the player all the others. */
export function loadStatistics(drawCount: DrawCount): Statistics {
  const saved = readObject(STATISTICS_STORAGE_KEYS[drawCount])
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
