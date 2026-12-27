import type { RecordName, Statistics } from './statistics'

/** One finished game, as it ended. */
export interface PlayedGame {
  result: 'win' | 'lose'
  /** Milliseconds since 1970. */
  endedAt: number
  seed: number
  score: number
  seconds: number
  moves: number
}

export interface BestResult {
  value: number
  /** null for a record from before the history was kept: only the number is
   * known. */
  game: PlayedGame | null
}

/** The single games behind the totals of Statistics. */
export interface GameHistory {
  /** Newest first. Wins and losses each have their own ten, so that a losing
   * streak doesn't push out the wins. */
  wins: PlayedGame[]
  losses: PlayedGame[]
  /** Best first. */
  best: Record<RecordName, BestResult[]>
}

export const GAME_HISTORY_LENGTH = 10

export const EMPTY_GAME_HISTORY: Readonly<GameHistory> = {
  wins: [],
  losses: [],
  best: { score: [], time: [], moves: [] },
}

/** Below any equal result: the first to get there keeps its place. */
function insertBest(name: RecordName, results: BestResult[], added: BestResult): BestResult[] {
  const isBetter = (other: BestResult) => (name === 'score' ? added.value > other.value : added.value < other.value)
  const index = results.findIndex(isBetter)
  const at = index === -1 ? results.length : index
  return [...results.slice(0, at), added, ...results.slice(at)].slice(0, GAME_HISTORY_LENGTH)
}

/** `replayed` deals are listed, but not ranked — see addWin. */
export function addGame(before: GameHistory, game: PlayedGame, replayed: boolean): GameHistory {
  const prepend = (games: PlayedGame[]) => [game, ...games].slice(0, GAME_HISTORY_LENGTH)
  if (game.result === 'lose') return { ...before, losses: prepend(before.losses) }

  const { best } = before
  return {
    ...before,
    wins: prepend(before.wins),
    best: replayed
      ? best
      : {
          score: insertBest('score', best.score, { value: game.score, game }),
          time: insertBest('time', best.time, { value: game.seconds, game }),
          moves: insertBest('moves', best.moves, { value: game.moves, game }),
        },
  }
}

/** Puts the records of the totals into lists that don't have them, so that
 * the two never contradict each other. */
export function withKnownBests(history: GameHistory, statistics: Statistics): GameHistory {
  const complete = (name: RecordName, record: number | null) => {
    const results = history.best[name]
    if (record === null) return results
    const added = insertBest(name, results, { value: record, game: null })
    const isMissing = added[0]?.game === null && results[0]?.value !== record
    return isMissing ? added : results
  }
  return {
    ...history,
    best: {
      score: complete('score', statistics.highScore),
      time: complete('time', statistics.bestSeconds),
      moves: complete('moves', statistics.fewestMoves),
    },
  }
}

/** The last games of either kind. */
export function recentGames({ wins, losses }: GameHistory): PlayedGame[] {
  return [...wins, ...losses].sort((a, b) => b.endedAt - a.endedAt).slice(0, GAME_HISTORY_LENGTH)
}

/** Whether the lists give this deal away: its seed can be copied from them. */
export function hasPlayed({ wins, losses, best }: GameHistory, seed: number): boolean {
  const ranked = Object.values(best).flat()
  return [...wins, ...losses, ...ranked.map(({ game }) => game)].some((game) => game?.seed === seed)
}
