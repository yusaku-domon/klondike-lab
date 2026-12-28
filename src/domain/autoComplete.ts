import { planAutoComplete } from './autoCompletePlan'
import { drawCountOf, type GameState } from './deal'
import { applyMove, clickStock, type MoveCommand } from './moves'
import { canPlaceOnFoundation } from './rules'
import { hasWon } from './scoring'

/**
 * True once every tableau card is face up — deliberately independent of
 * the stock/waste, which may still hold cards (auto-complete cycles
 * through them via clickStock just like a player would). Independent of
 * `status` too, so callers (e.g. a UI prompt) can tell "the board just got
 * fully revealed" apart from "the game is currently pausable/playable".
 */
export function isFullyRevealed(state: GameState): boolean {
  return state.tableau.every((column) => column.every((card) => card.faceUp))
}

/**
 * Whether auto-complete can take this board to a win. Drawing one card at a
 * time, that is every fully revealed one: the lowest card left is always
 * either on top of its column or somewhere in the stock/waste, which can be
 * cycled through without limit. Of three cards at a time only the last can be
 * played, so there it takes a try: about one board in eight has no way to
 * win, or none that is found soon enough.
 */
export function canFinish(state: GameState): boolean {
  if (!isFullyRevealed(state)) return false
  if (drawCountOf(state) === 1) return true
  return hasWon((simpleSteps(state).at(-1) ?? state).foundations) || plannedSteps(state) !== null
}

/**
 * canFinish for a board that is asked about again after every change. The
 * clock changes the state each second without moving a card, and a board
 * that can't be finished stays that way however often the player clicks
 * through the stock: neither is worth another search.
 */
export function createFinishCheck(): (state: GameState) => boolean {
  let last: { state: GameState; result: boolean } | null = null
  return (state) => {
    if (last) {
      const { stock, waste, tableau, foundations, seed } = last.state
      const isSameBoard = state.seed === seed && state.tableau === tableau && state.foundations === foundations
      const isSameDeck = state.stock === stock && state.waste === waste
      const hasSameCards = state.stock.length + state.waste.length === stock.length + waste.length
      if (isSameBoard && (isSameDeck || (!last.result && hasSameCards))) return last.result
    }
    last = { state, result: canFinish(state) }
    return last.result
  }
}

function findNextFoundationMove(state: GameState): MoveCommand | null {
  if (state.waste.length > 0) {
    const card = state.waste[state.waste.length - 1]!
    if (canPlaceOnFoundation(state.foundations[card.suit], card)) {
      return { from: { type: 'waste' }, to: { type: 'foundation', suit: card.suit } }
    }
  }

  for (let column = 0; column < state.tableau.length; column++) {
    const pile = state.tableau[column]!
    if (pile.length === 0) continue
    const card = pile[pile.length - 1]!
    if (canPlaceOnFoundation(state.foundations[card.suit], card)) {
      return {
        from: { type: 'tableau', column, cardIndex: pile.length - 1 },
        to: { type: 'foundation', suit: card.suit },
      }
    }
  }

  return null
}

/** The planned shortest finish as states, or null without a usable plan. */
function plannedSteps(state: GameState): GameState[] | null {
  if (!isFullyRevealed(state)) return null
  const plan = planAutoComplete(state)
  if (!plan) return null

  const steps: GameState[] = []
  let current = state
  for (const action of plan) {
    const next = action.type === 'stock' ? clickStock(current) : applyMove(current, action.command)
    // The plan is made on a simplified board; the real rules have the
    // final say on every move.
    if (next === current) return null
    current = next
    steps.push(current)
  }
  return steps
}

/**
 * The fallback for the few boards where finding the shortest finish takes
 * too long. Repeatedly sends any waste/tableau top card that is immediately
 * eligible for its foundation, and nothing else. The stock/waste can still
 * be hiding a needed card beneath its current top
 * (or behind other undrawn stock cards). clickStock (draw, or recycle-then-
 * redraw once the stock runs out) is the only way to bring each of those
 * cards to the top in turn, so this interleaves that cycling with
 * foundation checks until nothing is left to draw. It also stops after
 * a full lap without progress, which can only happen with three cards at a
 * time. (Such a lap can take the rest of this one first: turning the waste
 * back over changes which cards come up last of three.)
 */
function simpleSteps(state: GameState): GameState[] {
  const steps: GameState[] = []
  let current = state
  let drawsSinceProgress = 0

  for (;;) {
    const command = findNextFoundationMove(current)
    if (command) {
      const next = applyMove(current, command)
      if (next !== current) {
        current = next
        steps.push(current)
        drawsSinceProgress = 0
        continue
      }
    }

    const cycleLength = current.stock.length + current.waste.length
    if (cycleLength === 0 || drawsSinceProgress > cycleLength) {
      return steps
    }

    const drawn = clickStock(current)
    if (drawn === current) return steps
    current = drawn
    steps.push(current)
    drawsSinceProgress += 1
  }
}

/**
 * Finishes the game in the fewest moves, scored by the normal rules like
 * any other moves. Only for a board that canFinish.
 *
 * Returns every intermediate state along the way (one entry per atomic
 * foundation move or stock click), not just the final result, so a caller
 * can play them back one at a time — e.g. to animate each card's move
 * individually instead of jumping straight to the end state. Purely a
 * state-transition sequence: doesn't know or care whether/how a caller
 * paces or displays it.
 */
export function autoCompleteSteps(state: GameState): GameState[] {
  return plannedSteps(state) ?? simpleSteps(state)
}
