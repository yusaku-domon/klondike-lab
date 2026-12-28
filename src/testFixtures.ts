import type { GameState } from './domain/deal'
import { applyMove, clickStock, getLegalDestinations, type MoveCommand } from './domain/moves'

/** A blank, valid GameState for tests to build specific fixtures on top of
 * via `overrides` — shared so every test file constructs the same baseline
 * shape instead of each redefining it independently. */
export function emptyState(overrides: Partial<GameState> = {}): GameState {
  return {
    schemaVersion: 1,
    rulesVersion: 1,
    shuffleVersion: 1,
    scoringVersion: 1,
    seed: 0,
    stock: [],
    waste: [],
    tableau: [[], [], [], [], [], [], []],
    foundations: { clubs: [], diamonds: [], hearts: [], spades: [] },
    score: 0,
    elapsedSeconds: 0,
    status: 'playing',
    moveCount: 0,
    ...overrides,
  }
}

/** A deal with a way to win that is found at once. Looking for one in a random
 * deal can take longer than a test waits for it on a slow computer. */
export const QUICK_HINT_SEED = 2_000_011

/** What someone in a hurry does next: moves the first card that can go
 * anywhere, from the right. null for a click on the deck. */
export function hurriedMove(state: GameState): MoveCommand | null {
  const sources: MoveCommand['from'][] = state.tableau
    .map((cards, column) => ({ type: 'tableau' as const, column, cardIndex: cards.findIndex((card) => card.faceUp) }))
    .filter(({ cardIndex }) => cardIndex > 0)
    .reverse()
  for (const from of [...sources, { type: 'waste' as const }]) {
    const [to] = getLegalDestinations(state, from)
    if (to) return { from, to: to as MoveCommand['to'] }
  }
  return null
}

/** Every state of such a game, from the start on. */
export function playHurriedly(start: GameState, moves: number): GameState[] {
  const states = [start]
  while (states.length <= moves) {
    const state = states.at(-1)!
    const move = hurriedMove(state)
    states.push(move ? applyMove(state, move) : clickStock(state))
  }
  return states
}
