import { createInitialGameState, type DrawCount } from '../src/domain/deal'
import { play, positionOf, searchForWin } from '../src/domain/solver'

/**
 * Whether this deal has been shown to be winnable: a way was found, and the
 * game itself, playing it, ended in a win. `false` can also mean that the
 * search gave up.
 */
export function isProvenWinnable(seed: number, maxPositions = 10_000, drawCount: DrawCount = 1): boolean {
  const dealt = createInitialGameState(seed, drawCount)
  const search = searchForWin(positionOf(dealt), maxPositions)
  let result = search.next()
  while (!result.done) result = search.next()
  return result.value !== null && play(dealt, result.value).status === 'won'
}
