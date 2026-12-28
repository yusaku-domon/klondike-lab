import type { Card, Suit } from './cards'
import type { Day } from './dailyDeal'
import { createStandardDeck } from './deck'
import { SCORING_VERSION } from './scoring'
import { SHUFFLE_VERSION, shuffleDeck, type ShuffleSeed } from './shuffle'

export type GameStatus = 'playing' | 'paused' | 'won'

export interface GameState {
  schemaVersion: 1
  rulesVersion: 1
  shuffleVersion: typeof SHUFFLE_VERSION
  scoringVersion: typeof SCORING_VERSION
  seed: number
  stock: Card[]
  waste: Card[]
  tableau: [Card[], Card[], Card[], Card[], Card[], Card[], Card[]]
  foundations: Record<Suit, Card[]>
  score: number
  elapsedSeconds: number
  status: GameStatus
  moveCount: number
  /** Set when the player had already played this deal. Optional, so that
   * games saved before it existed stay valid. */
  replayed?: boolean
  /** Missing when the deck is turned over one card at a time, as in every
   * game saved before it existed. */
  drawCount?: 3
  /** The day whose daily deal this is; missing for every other game. */
  daily?: Day
  /** Set when that day was already over as the game started. */
  dailyLate?: true
}

export const DRAW_COUNTS = [1, 3] as const

/** How many cards a click on the deck turns over. */
export type DrawCount = (typeof DRAW_COUNTS)[number]

export const drawCountOf = (state: GameState): DrawCount => state.drawCount ?? 1

const TABLEAU_COLUMN_COUNT = 7

export function createInitialGameState(seed: ShuffleSeed, drawCount: DrawCount = 1): GameState {
  const shuffled = shuffleDeck(createStandardDeck(), seed)
  let cursor = 0

  const tableau = Array.from({ length: TABLEAU_COLUMN_COUNT }, (_, columnIndex) => {
    const columnSize = columnIndex + 1
    const column = shuffled.slice(cursor, cursor + columnSize).map((card, cardIndex) => ({
      ...card,
      faceUp: cardIndex === columnSize - 1,
    }))
    cursor += columnSize
    return column
  }) as GameState['tableau']

  const stock = shuffled.slice(cursor).map((card) => ({ ...card, faceUp: false }))

  return {
    schemaVersion: 1,
    rulesVersion: 1,
    shuffleVersion: SHUFFLE_VERSION,
    scoringVersion: SCORING_VERSION,
    seed,
    stock,
    waste: [],
    tableau,
    foundations: {
      clubs: [],
      diamonds: [],
      hearts: [],
      spades: [],
    },
    score: 0,
    elapsedSeconds: 0,
    status: 'playing',
    moveCount: 0,
    ...(drawCount === 3 && { drawCount }),
  }
}
