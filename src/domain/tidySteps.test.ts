import { describe, expect, it } from 'vitest'
import { playHurriedly } from '../testFixtures'
import { createInitialGameState, DRAW_COUNTS, type GameState } from './deal'
import { play, positionOf, searchForWin, type Step } from './solver'
import { tidySteps } from './tidySteps'
import { FIRST_SEED, isListedAsWinnable } from './winnableDeals'

function finish<T>(work: Generator<undefined, T>): T {
  let result = work.next()
  while (!result.done) result = work.next()
  return result.value
}

const tidy = (state: GameState, steps: readonly Step[]) =>
  finish(tidySteps(positionOf(state), state.waste.length, steps))

/** Clicks on the deck, when the game itself plays the steps. */
function clicks(state: GameState, steps: readonly Step[]): number {
  let count = -steps.length
  play(state, steps, () => count++)
  return count
}

describe.each(DRAW_COUNTS)('tidySteps, drawing %i', (drawCount) => {
  it('still wins, with far fewer clicks on the deck', () => {
    let before = 0
    let after = 0
    let games = 0
    for (let seed = FIRST_SEED[drawCount]; games < 40; seed++) {
      if (!isListedAsWinnable(seed, drawCount)) continue
      // From the start, and with the deck in the middle of a turn.
      const state = playHurriedly(createInitialGameState(seed, drawCount), games % 2 === 0 ? 0 : 7).at(-1)!
      const steps = finish(searchForWin(positionOf(state), 5000))
      if (!steps) continue
      games++

      const tidied = tidy(state, steps)
      expect(play(state, tidied).status, String(seed)).toBe('won')
      expect(tidied.length).toBeLessThanOrEqual(steps.length)
      before += clicks(state, steps)
      after += clicks(state, tidied)
    }
    expect(after / before).toBeLessThan(drawCount === 1 ? 0.55 : 0.85)
  })
})

it('leaves out a move that is not needed', () => {
  const seed = Array.from({ length: 99 }, (_, i) => FIRST_SEED[1] + i).find((it) => isListedAsWinnable(it, 1))!
  const start = createInitialGameState(seed)
  const steps = finish(searchForWin(positionOf(start), 10_000))!
  // Up to the last King, there and back again.
  const nearEnd = steps.slice(0, -1).reduce((state, step) => play(state, [step]), start)
  const [last] = steps.slice(-1)
  const empty = nearEnd.tableau.flatMap((column, index) => (column.length === 0 ? [index] : []))
  const from = nearEnd.tableau.findIndex((column) => column.length > 0)
  expect(from).toBeGreaterThanOrEqual(0)
  const detour: Step[] = [
    { ...last!, from, to: empty[0]! },
    { ...last!, from: empty[0]!, to: from },
    last!,
  ]
  expect(play(nearEnd, detour).status).toBe('won')
  expect(tidy(nearEnd, detour)).toEqual([last])
})
