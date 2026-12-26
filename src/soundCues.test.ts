import { describe, expect, it } from 'vitest'
import { createCard, RANKS, type Rank, type Suit } from './domain/cards'
import { applyMove, clickStock } from './domain/moves'
import { soundCues } from './soundCues'
import { emptyState } from './testFixtures'

const up = (suit: Suit, rank: Rank) => createCard(suit, rank, true)
const down = (suit: Suit, rank: Rank) => createCard(suit, rank, false)

describe('soundCues', () => {
  it('tells a draw from putting the waste back', () => {
    const start = emptyState({ stock: [down('clubs', 5)] })
    const drawn = clickStock(start)
    const recycled = clickStock(drawn)

    expect(soundCues(start, drawn)).toEqual(['draw'])
    expect(soundCues(drawn, recycled)).toEqual(['recycle'])
  })

  it('tells a move between columns from one to a foundation', () => {
    const start = emptyState({
      tableau: [[up('hearts', 2)], [up('spades', 1)], [], [], [], [], []],
    })
    const moved = applyMove(start, {
      from: { type: 'tableau', column: 1, cardIndex: 0 },
      to: { type: 'tableau', column: 0 },
    })
    const placed = applyMove(moved, {
      from: { type: 'tableau', column: 0, cardIndex: 1 },
      to: { type: 'foundation', suit: 'spades' },
    })
    const takenBack = applyMove(placed, {
      from: { type: 'foundation', suit: 'spades' },
      to: { type: 'tableau', column: 0 },
    })

    expect(soundCues(start, moved)).toEqual(['move'])
    expect(soundCues(moved, placed)).toEqual(['foundation'])
    expect(soundCues(placed, takenBack)).toEqual(['move'])
  })

  it('follows the last card with the win', () => {
    const full = (suit: Suit) => RANKS.map((rank) => up(suit, rank))
    const start = emptyState({
      foundations: {
        clubs: full('clubs'),
        diamonds: full('diamonds'),
        hearts: full('hearts'),
        spades: full('spades').slice(0, -1),
      },
      waste: [up('spades', 13)],
    })
    const won = applyMove(start, { from: { type: 'waste' }, to: { type: 'foundation', suit: 'spades' } })

    expect(won.status).toBe('won')
    expect(soundCues(start, won)).toEqual(['foundation', 'win'])
  })

  it('has one sound for taking a move back, whatever it was', () => {
    const start = emptyState({ stock: [down('clubs', 5)] })
    expect(soundCues(clickStock(start), start)).toEqual(['move'])
  })

  it('is silent when no card moved: the clock, a pause, an illegal move', () => {
    const state = emptyState({ moveCount: 3 })
    expect(soundCues(state, { ...state, elapsedSeconds: 1 })).toEqual([])
    expect(soundCues(state, { ...state, status: 'paused' })).toEqual([])
    expect(soundCues(state, state)).toEqual([])
  })
})
