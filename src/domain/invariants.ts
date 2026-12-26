import { RANKS, SUITS, createCardId, type Card } from './cards'
import type { GameState } from './deal'
import { isValidTableauRun } from './rules'

const FULL_DECK_ID_SET: ReadonlySet<string> = new Set(
  SUITS.flatMap((suit) => RANKS.map((rank) => createCardId(suit, rank))),
)

export function isCompleteUniqueDeck(cards: readonly Card[]): boolean {
  if (cards.length !== FULL_DECK_ID_SET.size) {
    return false
  }

  const seenIds = new Set<string>()
  for (const card of cards) {
    if (!FULL_DECK_ID_SET.has(card.id) || seenIds.has(card.id)) {
      return false
    }
    seenIds.add(card.id)
  }

  return true
}

/** Face-down cards, if any, then a valid face-up run — a non-empty column
 * always ends face up, since exposing a face-down card flips it. */
function isValidColumn(column: readonly Card[]): boolean {
  if (column.length === 0) return true
  const firstFaceUp = column.findIndex((card) => card.faceUp)
  return firstFaceUp !== -1 && isValidTableauRun(column.slice(firstFaceUp))
}

/**
 * Whether every pile is one that real play could have produced: order and
 * face-up state only, independent of isCompleteUniqueDeck's check that all
 * 52 cards are there. Must never reject a reachable state — a save that
 * fails this is treated as broken and discarded.
 */
export function hasValidPiles(state: GameState): boolean {
  return (
    state.stock.every((card) => !card.faceUp) &&
    state.waste.every((card) => card.faceUp) &&
    SUITS.every((suit) =>
      state.foundations[suit].every(
        (card, index) => card.faceUp && card.suit === suit && card.rank === index + 1,
      ),
    ) &&
    state.tableau.every(isValidColumn)
  )
}
