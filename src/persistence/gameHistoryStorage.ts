import {
  EMPTY_GAME_HISTORY,
  GAME_HISTORY_LENGTH,
  withKnownBests,
  type BestResult,
  type GameHistory,
  type PlayedGame,
} from '../domain/gameHistory'
import type { Statistics } from '../domain/statistics'
import { writeItem } from './storage'

export const GAME_HISTORY_STORAGE_KEY = 'klondike-lab.gameHistory'

/** The latest moment that a Date can hold; showing a later one would throw. */
const MAX_TIMESTAMP = 8.64e15

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isPlayedGame(value: unknown): value is PlayedGame {
  return (
    isObject(value) &&
    (value.result === 'win' || value.result === 'lose') &&
    isCount(value.endedAt) &&
    value.endedAt <= MAX_TIMESTAMP &&
    [value.seed, value.score, value.seconds, value.moves].every(isCount)
  )
}

function isBestResult(value: unknown): value is BestResult {
  if (!isObject(value) || !isCount(value.value)) return false
  return value.game === null || (isPlayedGame(value.game) && value.game.result === 'win')
}

/** Whatever is still good of a stored list. */
function listOf<T>(value: unknown, isEntry: (entry: unknown) => entry is T): T[] {
  return Array.isArray(value) ? value.filter(isEntry).slice(0, GAME_HISTORY_LENGTH) : []
}

function read(): GameHistory {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(GAME_HISTORY_STORAGE_KEY) ?? 'null')
    if (!isObject(saved)) return EMPTY_GAME_HISTORY
    const best = isObject(saved.best) ? saved.best : {}
    return {
      wins: listOf(saved.wins, isPlayedGame).filter((game) => game.result === 'win'),
      losses: listOf(saved.losses, isPlayedGame).filter((game) => game.result === 'lose'),
      best: {
        score: listOf(best.score, isBestResult),
        time: listOf(best.time, isBestResult),
        moves: listOf(best.moves, isBestResult),
      },
    }
  } catch {
    return EMPTY_GAME_HISTORY
  }
}

/** `statistics` supplies the records that no list has: those set before
 * there was a history, or lost from it. */
export function loadGameHistory(statistics: Statistics): GameHistory {
  return withKnownBests(read(), statistics)
}

export function saveGameHistory(history: GameHistory): boolean {
  try {
    writeItem(GAME_HISTORY_STORAGE_KEY, JSON.stringify(history))
    return true
  } catch {
    return false
  }
}
