import { describe, expect, it } from 'vitest'
import { createInitialGameState } from './deal'
import { applyMove, clickStock } from './moves'
import { play, positionOf } from './solver'

const clicked = (drawCount: 1 | 3, times: number) => {
  let state = createInitialGameState(7, drawCount)
  for (let i = 0; i < times; i++) state = clickStock(state)
  return state
}

describe('positionOf', () => {
  it('lists the deck in the reverse of the order in which it turns up', () => {
    const { deck } = positionOf(clicked(1, 0))
    expect(deck).toHaveLength(24)
    expect(positionOf(clicked(1, 5)).deck).toEqual(deck)
    expect(positionOf(clicked(3, 2)).deck).toEqual(deck)
    expect(positionOf(clicked(3, 8)).deck).toEqual(deck)
  })

  it('tells how far the deck is turned only where that makes a difference', () => {
    const take = (state: ReturnType<typeof clicked>) => ({ ...state, waste: state.waste.slice(0, -1) })
    expect(positionOf(take(clicked(3, 2))).turned).toBe(5)
    expect(positionOf(clicked(3, 2)).turned).toBe(0)
    expect(positionOf(take(clicked(3, 8))).turned).toBe(0) // nothing left to turn up
    expect(positionOf(take(clicked(1, 6))).turned).toBe(0)
  })

  it('knows which cards are face down', () => {
    expect(positionOf(clicked(1, 0)).hidden).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
})

it('play refuses what the game does not allow', () => {
  const state = clicked(1, 0)
  const step = { card: positionOf(state).columns[0]![0]!, from: 0, to: 0 }
  expect(applyMove(state, { from: { type: 'tableau', column: 0, cardIndex: 0 }, to: { type: 'tableau', column: 0 } })).toBe(state)
  expect(() => play(state, [step])).toThrow(/doesn't allow/)
})
