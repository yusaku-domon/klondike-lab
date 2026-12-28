import { describe, expect, it } from 'vitest'
import { playHurriedly } from '../testFixtures'
import { createInitialGameState, DRAW_COUNTS, type DrawCount, type GameState } from './deal'
import { createHintFinder, type Hint } from './hint'
import { applyMove, clickStock } from './moves'
import { FIRST_SEED, isListedAsWinnable } from './winnableDeals'

/** `pauses`: how often it let the game go on in between, so how far it had to
 * look. */
function ask(find: ReturnType<typeof createHintFinder>, state: GameState, history: readonly GameState[] = []) {
  const search = find(state, history)
  let pauses = 0
  let result = search.next()
  for (; !result.done; result = search.next()) pauses++
  return { hint: result.value, pauses }
}

function follow(state: GameState, hint: Hint): GameState {
  if (hint.type === 'stock') return clickStock(state)
  if (hint.type === 'move') return applyMove(state, hint.command)
  throw new Error(`Nothing to follow: ${hint.type}`)
}

function winnableSeeds(drawCount: DrawCount, count: number): number[] {
  const seeds: number[] = []
  for (let seed = FIRST_SEED[drawCount]; seeds.length < count; seed++) {
    if (isListedAsWinnable(seed, drawCount)) seeds.push(seed)
  }
  return seeds
}

describe.each(DRAW_COUNTS)('createHintFinder, drawing %i', (drawCount) => {
  it('leads to a win from the start, without looking again on the way', () => {
    for (const seed of winnableSeeds(drawCount, 12)) {
      const find = createHintFinder()
      let state = createInitialGameState(seed, drawCount)
      ask(find, state)
      let steps = 0
      for (; state.status !== 'won'; steps++) {
        const { hint, pauses } = ask(find, state)
        expect(pauses).toBe(0)
        const next = follow(state, hint)
        expect(next, `${seed}: ${JSON.stringify(hint)}`).not.toBe(state)
        expect(steps).toBeLessThan(700)
        state = next
      }
    }
  })

  it('does not send the player around the deck more than needed', () => {
    const seeds = winnableSeeds(drawCount, 12)
    let clicks = 0
    for (const seed of seeds) {
      const find = createHintFinder()
      let state = createInitialGameState(seed, drawCount)
      while (state.status !== 'won') {
        const { hint } = ask(find, state)
        if (hint.type === 'stock') clicks++
        state = follow(state, hint)
      }
    }
    // As the search finds them: about 160, and 80 of three cards.
    expect(clicks / seeds.length).toBeLessThan(drawCount === 1 ? 95 : 72)
  })

  it('goes on from wherever the player has got to', () => {
    let won = 0
    for (const seed of winnableSeeds(drawCount, 12)) {
      const find = createHintFinder()
      // Three cards of the waste may be fanned out here, or some of them gone.
      let state = playHurriedly(createInitialGameState(seed, drawCount), 13).at(-1)!
      if (!['stock', 'move'].includes(ask(find, state).hint.type)) continue
      for (let steps = 0; state.status !== 'won'; steps++) {
        state = follow(state, ask(find, state).hint)
        expect(steps).toBeLessThan(700)
      }
      won++
    }
    expect(won).toBeGreaterThan(3)
  })

  it('stays on its way when a move is undone, or the deck is clicked meanwhile', () => {
    const find = createHintFinder()
    const states = [createInitialGameState(winnableSeeds(drawCount, 1)[0]!, drawCount)]
    const hints: Hint[] = []
    for (let i = 0; i < 30; i++) {
      hints.push(ask(find, states[i]!).hint)
      states.push(follow(states[i]!, hints[i]!))
    }
    for (const [i, hint] of hints.entries()) expect(ask(find, states[i]!)).toEqual({ hint, pauses: 0 })
  })
})

// The same cards, but others of them can be reached: it depends on where in
// the deck the turns of three begin.
it('looks again when the deck was turned over, drawing 3', () => {
  let won = 0
  for (const seed of winnableSeeds(3, 14)) {
    const states = playHurriedly(createInitialGameState(seed, 3), 25)
    const state = states.find(({ stock, waste }) => stock.length > 0 && waste.length % 3 !== 0)
    if (!state) continue
    const find = createHintFinder(3000)
    ask(find, state)
    let turnedOver = state
    while (turnedOver.waste.length > 0) turnedOver = clickStock(turnedOver)
    if (ask(find, turnedOver).hint.type === 'none') continue
    for (let steps = 0; turnedOver.status !== 'won'; steps++) {
      turnedOver = follow(turnedOver, ask(find, turnedOver).hint)
      expect(steps, String(seed)).toBeLessThan(700)
    }
    won++
  }
  expect(won).toBeGreaterThan(2)
})

describe('a game that is lost', () => {
  // Someone in a hurry has lost them. That none of the moves after the count
  // can be won from was shown by trying everything there is.
  it.each<[DrawCount, number, number, number]>([
    [1, 2_000_011, 20, 9],
    [1, 2_000_086, 30, 4],
    [3, 2_100_005, 30, 8],
    [3, 2_100_033, 20, 4],
  ])('drawing %i, seed %i after %i moves: undo %i', (drawCount, seed, moves, count) => {
    const states = playHurriedly(createInitialGameState(seed, drawCount), moves)
    const state = states.at(-1)!
    const history = states.slice(0, -1)
    const find = createHintFinder()

    expect(ask(find, state, history).hint).toEqual({ type: 'undo', count })
    // Remembered, both that it is lost and the way to win from back there.
    expect(ask(find, state, history)).toEqual({ hint: { type: 'undo', count }, pauses: 0 })
    const back = ask(find, history.at(-count)!)
    expect(back.pauses).toBe(0)
    expect(['stock', 'move']).toContain(back.hint.type)
    expect(ask(find, history.at(-count + 1)!, history.slice(0, -count + 1)).hint).toEqual({ type: 'undo', count: 1 })
  })

  it('finds nothing where undoing goes back too few moves, or not at all', () => {
    const states = playHurriedly(createInitialGameState(2_000_086), 30)
    expect(ask(createHintFinder(), states.at(-1)!, states.slice(-4, -1)).hint).toEqual({ type: 'none' })
    expect(ask(createHintFinder(), states.at(-1)!).hint).toEqual({ type: 'none' })
    expect(ask(createHintFinder(), states.at(-1)!, states.slice(-5, -1)).hint).toEqual({ type: 'undo', count: 4 })
  })

  it('gives up after so many positions', () => {
    const start = createInitialGameState(2_000_011)
    expect(ask(createHintFinder(3), start).hint).toEqual({ type: 'none' })
  })
})
