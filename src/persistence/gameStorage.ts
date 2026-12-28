import { SUITS, type Card, type Rank, type Suit } from '../domain/cards'
import { isDay } from '../domain/dailyDeal'
import type { GameState, GameStatus } from '../domain/deal'
import { hasValidPiles, isCompleteUniqueDeck } from '../domain/invariants'
import { SCORING_VERSION } from '../domain/scoring'
import { SHUFFLE_VERSION } from '../domain/shuffle'
import { migrateToCurrentSchema } from './migrations'
import { writeItem } from './storage'

export const STORAGE_KEY = 'klondike-lab.game'

export interface PersistedGame {
  state: GameState
  savedAt: number
}

/** 'none' (nothing saved, or storage can't be read at all) and 'invalid'
 * (something was saved but is unusable) both mean starting fresh, but only
 * the latter is worth telling the player about. */
export type LoadResult =
  | { status: 'none' }
  | { status: 'invalid' }
  | { status: 'restored'; state: GameState }

function isRank(value: unknown): value is Rank {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 13
}

function isSuit(value: unknown): value is Suit {
  return typeof value === 'string' && (SUITS as readonly string[]).includes(value)
}

function isSeed(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffffff
}

function isCard(value: unknown): value is Card {
  if (typeof value !== 'object' || value === null) return false
  const card = value as Record<string, unknown>
  return (
    typeof card.id === 'string' &&
    isSuit(card.suit) &&
    isRank(card.rank) &&
    typeof card.faceUp === 'boolean' &&
    card.id === `${card.suit}-${card.rank}`
  )
}

function isCardArray(value: unknown): value is Card[] {
  return Array.isArray(value) && value.every(isCard)
}

function isGameStatus(value: unknown): value is GameStatus {
  return value === 'playing' || value === 'paused' || value === 'won'
}

export function isValidGameState(value: unknown): value is GameState {
  if (typeof value !== 'object' || value === null) return false
  const state = value as Record<string, unknown>

  if (state.schemaVersion !== 1) return false
  if (state.rulesVersion !== 1) return false
  if (state.shuffleVersion !== SHUFFLE_VERSION) return false
  if (state.scoringVersion !== SCORING_VERSION) return false
  if (!isSeed(state.seed)) return false
  if (!isCardArray(state.stock)) return false
  if (!isCardArray(state.waste)) return false
  if (!Array.isArray(state.tableau) || state.tableau.length !== 7 || !state.tableau.every(isCardArray)) {
    return false
  }
  if (typeof state.foundations !== 'object' || state.foundations === null) return false
  const foundations = state.foundations as Record<string, unknown>
  if (!SUITS.every((suit) => isCardArray(foundations[suit]))) return false
  if (typeof state.score !== 'number' || state.score < 0) return false
  if (typeof state.elapsedSeconds !== 'number' || state.elapsedSeconds < 0) return false
  if (!isGameStatus(state.status)) return false
  if (typeof state.moveCount !== 'number' || state.moveCount < 0) return false
  if (state.replayed !== undefined && typeof state.replayed !== 'boolean') return false
  if (state.drawCount !== undefined && state.drawCount !== 3) return false
  if (state.daily !== undefined && !isDay(state.daily)) return false
  if (state.dailyLate !== undefined && state.dailyLate !== true) return false

  const allCards: Card[] = [
    ...(state.stock as Card[]),
    ...(state.waste as Card[]),
    ...(state.tableau as Card[][]).flat(),
    ...SUITS.flatMap((suit) => foundations[suit] as Card[]),
  ]

  return isCompleteUniqueDeck(allCards) && hasValidPiles(value as GameState)
}

export function saveGame(state: GameState): boolean {
  try {
    const serialize = (savedAt: number) => JSON.stringify({ state, savedAt } satisfies PersistedGame)
    // Other tabs only hear about a save that differs from the one before.
    // Switching tabs can save the same state twice within a millisecond.
    const now = Date.now()
    const payload = serialize(now)
    writeItem(STORAGE_KEY, payload === readRawSave() ? serialize(now + 1) : payload)
    return true
  } catch {
    return false
  }
}

/** The save exactly as stored — enough to tell whether another tab has
 * replaced it since. null if there is none, or storage can't be read. */
export function readRawSave(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export function loadGame(): LoadResult {
  const raw = readRawSave()
  if (raw === null) return { status: 'none' }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return { status: 'invalid' }

    const migrated = migrateToCurrentSchema((parsed as Record<string, unknown>).state)
    if (migrated === null || !isValidGameState(migrated)) return { status: 'invalid' }

    return { status: 'restored', state: migrated }
  } catch {
    return { status: 'invalid' }
  }
}
