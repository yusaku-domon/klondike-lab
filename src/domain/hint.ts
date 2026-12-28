import type { GameState } from './deal'
import type { MoveCommand } from './moves'
import { keyOf, moveFor, play, positionOf, searchForWin, type Position, type Step } from './solver'
import { tidySteps } from './tidySteps'

export type Hint =
  /** Click the deck. */
  | { type: 'stock' }
  | { type: 'move'; command: MoveCommand }
  /** Nothing leads to a win from here, as far as was found; it does after
   * undoing this many moves. */
  | { type: 'undo'; count: number }
  /** Not even that. The game may still be winnable: the search gives up. */
  | { type: 'none' }

/** How far to look from one board. More takes longer and hardly finds more. */
export const MAX_POSITIONS = 50_000

/** Unlike keyOf(), which takes boards for the same if only their columns have
 * changed places. */
const boardKey = ({ columns, hidden, done, turned }: Position) => JSON.stringify([columns, hidden, done, turned])

/**
 * Finds the next move of a way to win. Meant to be kept for a whole game: it
 * remembers the ways it has found, so that the hints along one all lead to the
 * same win. The search runs in the generator that it returns.
 */
export function createHintFinder(maxPositions = MAX_POSITIONS) {
  const nextSteps = new Map<string, Step>()
  const hopeless = new Set<string>()

  function* findStep(state: GameState): Generator<undefined, Step | null> {
    const position = positionOf(state)
    const known = nextSteps.get(boardKey(position))
    if (known) return known
    if (hopeless.has(keyOf(position))) return null

    const found = yield* searchForWin(position, maxPositions)
    if (!found) {
      hopeless.add(keyOf(position))
      return null
    }
    const steps = yield* tidySteps(position, state.waste.length, found)
    // A way found later replaces what it shares with an earlier one, so
    // following the hints never leads around in a circle.
    play(state, steps, (passed, step) => nextSteps.set(boardKey(positionOf(passed)), step))
    return steps[0] ?? null
  }

  /** How many of the moves in `history` to undo; null if that doesn't help.
   * A game that can't be won anymore stays that way, so there is one point
   * where it was lost. It is probably not far back. */
  function* findWayBack(history: readonly GameState[]): Generator<undefined, number | null> {
    let lost = history.length
    let winnable = -1
    for (let back = 1; winnable < 0; back *= 2) {
      if (lost === 0) return null
      const index = Math.max(0, history.length - back)
      if (yield* findStep(history[index]!)) winnable = index
      else lost = index
    }
    while (lost - winnable > 1) {
      const middle = (lost + winnable) >> 1
      if (yield* findStep(history[middle]!)) winnable = middle
      else lost = middle
    }
    return history.length - winnable
  }

  /** `history`: the states that Undo goes back to, the last one first to
   * come. */
  return function* findHint(state: GameState, history: readonly GameState[]): Generator<undefined, Hint> {
    const step = yield* findStep(state)
    if (step) {
      const command = moveFor(state, step)
      return command ? { type: 'move', command } : { type: 'stock' }
    }
    const count = yield* findWayBack(history)
    return count === null ? { type: 'none' } : { type: 'undo', count }
  }
}
