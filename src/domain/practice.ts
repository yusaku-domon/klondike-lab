import { createCard, RANKS, SUITS, type Card, type Rank, type Suit } from './cards'
import { createInitialGameState, type GameState } from './deal'
import { applyMove, clickStock, type MoveCommand } from './moves'

/** One thing to learn: turning over a card (no move), or this move. */
export interface PracticeStep {
  move: MoveCommand | null
}

/** Each step leads to the next: the red 5 that is turned over goes on the
 * black 6, both of them on the red 7, which turns up an ace, and moving that
 * empties a column for the king. The only moves that this deal allows, so
 * that nothing else lights up. */
export const PRACTICE_STEPS: readonly PracticeStep[] = [
  { move: null },
  { move: { from: { type: 'waste' }, to: { type: 'tableau', column: 1 } } },
  { move: { from: { type: 'tableau', column: 1, cardIndex: 1 }, to: { type: 'tableau', column: 0 } } },
  { move: { from: { type: 'tableau', column: 1, cardIndex: 0 }, to: { type: 'foundation', suit: 'spades' } } },
  { move: { from: { type: 'tableau', column: 2, cardIndex: 2 }, to: { type: 'tableau', column: 1 } } },
]

type Name = readonly [Suit, Rank]

const TOP_CARDS: readonly Name[] = [
  ['diamonds', 7],
  ['clubs', 6],
  ['hearts', 13],
  ['clubs', 9],
  ['clubs', 3],
  ['spades', 11],
  ['hearts', 9],
]
/** What turns up in the second and the third column. */
const CARDS_BELOW: Readonly<Record<number, Name>> = { 1: ['spades', 1], 2: ['hearts', 10] }
const FIRST_DRAWN: Name = ['hearts', 5]

export function createPracticeState(): GameState {
  const isNamed = (card: Card) =>
    [...TOP_CARDS, ...Object.values(CARDS_BELOW), FIRST_DRAWN].some(
      ([suit, rank]) => card.suit === suit && card.rank === rank,
    )
  // The rest of the deck, in places where nobody gets to see it.
  const rest = SUITS.flatMap((suit) => RANKS.map((rank) => createCard(suit, rank))).filter((card) => !isNamed(card))

  const tableau = TOP_CARDS.map(([suit, rank], column) => {
    const below = CARDS_BELOW[column]
    const hidden = rest.splice(0, below ? column - 1 : column)
    if (below) hidden.push(createCard(...below))
    return [...hidden, createCard(suit, rank, true)]
  }) as GameState['tableau']

  return { ...createInitialGameState(0), tableau, stock: [...rest, createCard(...FIRST_DRAWN)] }
}

export function applyPracticeStep(state: GameState, { move }: PracticeStep): GameState {
  return move ? applyMove(state, move) : clickStock(state)
}

/** Whether the player has made the move that this step is about. */
export function isPracticeMove({ move }: PracticeStep, command: MoveCommand): boolean {
  if (!move) return false
  const { from, to } = command
  const isSameSource =
    from.type === move.from.type &&
    (from.type !== 'tableau' ||
      (move.from.type === 'tableau' && from.column === move.from.column && from.cardIndex === move.from.cardIndex))
  const isSameTarget =
    to.type === 'tableau'
      ? move.to.type === 'tableau' && to.column === move.to.column
      : move.to.type === 'foundation' && to.suit === move.to.suit
  return isSameSource && isSameTarget
}
