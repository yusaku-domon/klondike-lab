import { SUITS } from './domain/cards'
import type { GameState } from './domain/deal'

export type GameSound = 'move' | 'draw' | 'foundation' | 'recycle' | 'win'

const cardsOnFoundations = ({ foundations }: GameState) =>
  SUITS.reduce((sum, suit) => sum + foundations[suit].length, 0)

/**
 * What the step from one state to the next sounds like, read off the cards
 * themselves, so that clicks, drags, redo and auto-complete need no wiring
 * of their own. Both states must belong to the same game: a new deal would
 * otherwise look like an undo.
 */
export function soundCues(previous: GameState, next: GameState): GameSound[] {
  if (next.moveCount === previous.moveCount) return []
  if (next.moveCount < previous.moveCount) return ['move'] // undo

  if (cardsOnFoundations(next) > cardsOnFoundations(previous)) {
    return next.status === 'won' ? ['foundation', 'win'] : ['foundation']
  }
  if (next.stock.length < previous.stock.length) return ['draw']
  if (next.stock.length > previous.stock.length) return ['recycle']
  return ['move']
}
