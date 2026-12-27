import type { GameState } from './deal'

/** Totals over every finished game on this device. */
export interface Statistics {
  wins: number
  losses: number
  currentStreak: number
  bestStreak: number
  /** null until a game that counts toward the records has been won. */
  bestSeconds: number | null
  highScore: number | null
  fewestMoves: number | null
}

type FinishedGame = Pick<GameState, 'elapsedSeconds' | 'score' | 'moveCount' | 'replayed'>

export type RecordName = 'score' | 'time' | 'moves'

export const EMPTY_STATISTICS: Readonly<Statistics> = {
  wins: 0,
  losses: 0,
  currentStreak: 0,
  bestStreak: 0,
  bestSeconds: null,
  highScore: null,
  fewestMoves: null,
}

/** A replayed deal is a win like any other, but it sets no records: the
 * player already knew where some of the cards were. */
export function addWin(before: Statistics, game: FinishedGame): Statistics {
  const currentStreak = before.currentStreak + 1
  const next = {
    ...before,
    wins: before.wins + 1,
    currentStreak,
    bestStreak: Math.max(before.bestStreak, currentStreak),
  }
  if (game.replayed) return next
  return {
    ...next,
    bestSeconds: Math.min(before.bestSeconds ?? Infinity, game.elapsedSeconds),
    highScore: Math.max(before.highScore ?? 0, game.score),
    fewestMoves: Math.min(before.fewestMoves ?? Infinity, game.moveCount),
  }
}

/** Which records a win beats. Equalling one is not beating it, and neither
 * is setting the very first: with nothing to compare, every result would be
 * a record. */
export function newRecords(before: Statistics, game: FinishedGame): RecordName[] {
  if (game.replayed) return []
  const { highScore, bestSeconds, fewestMoves } = before
  const records: RecordName[] = []
  if (highScore !== null && game.score > highScore) records.push('score')
  if (bestSeconds !== null && game.elapsedSeconds < bestSeconds) records.push('time')
  if (fewestMoves !== null && game.moveCount < fewestMoves) records.push('moves')
  return records
}

export function addLoss(before: Statistics): Statistics {
  return { ...before, losses: before.losses + 1, currentStreak: 0 }
}

/** null before the first finished game. */
export function winRatePercent({ wins, losses }: Statistics): number | null {
  const played = wins + losses
  return played === 0 ? null : Math.round((wins / played) * 100)
}
