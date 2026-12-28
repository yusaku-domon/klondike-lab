import { describe, expect, it } from 'vitest'
import { emptyState } from '../testFixtures'
import { createCard, RANKS, type Rank } from './cards'
import type { GameState } from './deal'
import { clickStock } from './moves'
import { autoCompleteSteps, canFinish, createFinishCheck } from './autoComplete'

// King-to-Ace order so index0 (bottom) is King and the last index (top) is
// Ace — exposing exactly the next rank each suit's foundation needs.
const descendingRanks: Rank[] = [...RANKS].reverse()

function finalState(state: GameState): GameState {
  return autoCompleteSteps(state).at(-1) ?? state
}

describe('canFinish', () => {
  it('is false while any tableau card is face down', () => {
    const state = emptyState({
      tableau: [[createCard('clubs', 5, false), createCard('clubs', 4, true)], [], [], [], [], [], []],
    })
    expect(canFinish(state)).toBe(false)
  })

  it('is true once every tableau card is face up', () => {
    const state = emptyState({
      tableau: [[createCard('clubs', 5, true), createCard('hearts', 4, true)], [], [], [], [], [], []],
    })
    expect(canFinish(state)).toBe(true)
  })

  it('is true with every tableau card face up even while the stock still has cards', () => {
    const state = emptyState({
      stock: [createCard('spades', 1, false), createCard('spades', 2, false)],
      tableau: [[createCard('clubs', 5, true)], [], [], [], [], [], []],
    })
    expect(canFinish(state)).toBe(true)
  })

  it('is true with every tableau card face up even while the waste still has cards', () => {
    const state = emptyState({
      waste: [createCard('spades', 1, true)],
      tableau: [[createCard('clubs', 5, true)], [], [], [], [], [], []],
    })
    expect(canFinish(state)).toBe(true)
  })

  it('is true with every tableau card face up regardless of stock and waste contents combined', () => {
    const state = emptyState({
      stock: [createCard('spades', 3, false)],
      waste: [createCard('spades', 1, true), createCard('spades', 2, true)],
      tableau: [[createCard('clubs', 5, true)], [], [], [], [], [], []],
    })
    expect(canFinish(state)).toBe(true)
  })

  it('is true for a fully empty tableau (vacuously no face-down card), regardless of stock/waste', () => {
    const state = emptyState({ stock: [createCard('clubs', 1, false)] })
    expect(canFinish(state)).toBe(true)
  })
})

describe('with three cards at a time', () => {
  const complete = (suit: 'clubs' | 'diamonds' | 'hearts') => RANKS.map((rank) => createCard(suit, rank, true))
  /** Spades are left, in the order in which they come up. */
  function left(order: Rank[], overrides: Partial<GameState> = {}): GameState {
    const isOut = (rank: Rank) => order.includes(rank) || overrides.tableau?.flat().some((card) => card.rank === rank)
    return emptyState({
      drawCount: 3,
      stock: [...order].reverse().map((rank) => createCard('spades', rank, false)),
      foundations: {
        clubs: complete('clubs'),
        diamonds: complete('diamonds'),
        hearts: complete('hearts'),
        spades: RANKS.filter((rank) => !isOut(rank)).map((rank) => createCard('spades', rank, true)),
      },
      ...overrides,
    })
  }

  it('is not offered when the next card never comes up on top', () => {
    const state = left([11, 12, 13])
    expect(canFinish(state)).toBe(false)
    expect(canFinish({ ...state, drawCount: undefined })).toBe(true)
  })

  it('is offered, and wins, when it does', () => {
    const state = left([13, 12, 11])
    expect(canFinish(state)).toBe(true)
    const steps = autoCompleteSteps(state)
    expect(steps).toHaveLength(4) // one draw, three cards
    expect(steps.at(-1)!.status).toBe('won')
  })

  it('finds a way that takes a stop in a column', () => {
    // The king has an empty column to go to.
    const state = left([11, 12, 13], { tableau: [[], [], [], [], [], [], []] })
    expect(canFinish(state)).toBe(false) // jack and queen are the same color
    const withRed = {
      ...left([11, 13]),
      foundations: { ...left([11, 13]).foundations, spades: left([11, 12, 13]).foundations.spades },
      tableau: [[createCard('spades', 12, true)], [], [], [], [], [], []] as GameState['tableau'],
    }
    expect(canFinish(withRed)).toBe(true)
    expect(finalState(withRed).status).toBe('won')
  })

  it('needs every card face up all the same', () => {
    const tableau: GameState['tableau'] = [[createCard('spades', 13, false), createCard('spades', 12, true)], [], [], [], [], [], []]
    expect(canFinish(left([11], { tableau }))).toBe(false)
  })

  it('is certain of a board that is won already', () => {
    expect(canFinish(left([], { status: 'won' }))).toBe(true)
  })

  it('takes the penalty of this game when the waste goes back', () => {
    const state = { ...left([12, 13, 11]), score: 500 }
    // jack up, then king into a column, queen up, king up: no lap needed.
    expect(finalState(state)).toMatchObject({ status: 'won', score: 500 + 10 + 5 + 10 + 10 })
  })

  describe('createFinishCheck', () => {
    it('gives the same answers, move after move', () => {
      const check = createFinishCheck()
      let state = left([11, 12, 13])
      expect(check(state)).toBe(false)
      for (let i = 0; i < 4; i++) {
        state = clickStock(state)
        expect(check(state)).toBe(canFinish(state))
      }
      const other = left([13, 12, 11])
      expect(check(other)).toBe(true)
      expect(check({ ...other, elapsedSeconds: 9 })).toBe(true)
      expect(check(state)).toBe(false)
    })

    it('notices when a draw buries the card that was needed', () => {
      const check = createFinishCheck()
      const complete = left([11, 13, 12])
      const state: GameState = { ...complete, stock: complete.stock.slice(0, 2), waste: [createCard('spades', 11, true)] }
      expect(check(state)).toBe(true)
      expect(check(clickStock(state))).toBe(false)
    })
  })
})

describe('the board auto-complete ends on', () => {
  it('fully clears a board where every column already exposes the next needed rank', () => {
    const state = emptyState({
      tableau: [
        descendingRanks.map((rank) => createCard('clubs', rank, true)),
        descendingRanks.map((rank) => createCard('diamonds', rank, true)),
        descendingRanks.map((rank) => createCard('hearts', rank, true)),
        descendingRanks.map((rank) => createCard('spades', rank, true)),
        [],
        [],
        [],
      ],
    })

    const result = finalState(state)

    expect(result.status).toBe('won')
    expect(result.foundations.clubs).toHaveLength(13)
    expect(result.foundations.diamonds).toHaveLength(13)
    expect(result.foundations.hearts).toHaveLength(13)
    expect(result.foundations.spades).toHaveLength(13)
    expect(result.tableau.every((column) => column.length === 0)).toBe(true)
  })

  it('prefers the waste top card when it is also eligible', () => {
    const state = emptyState({ waste: [createCard('hearts', 1, true)] })
    const result = finalState(state)
    expect(result.foundations.hearts).toEqual([createCard('hearts', 1, true)])
    expect(result.waste).toEqual([])
  })

  it('stops (without throwing) when a pile is stuck behind a card it does not need yet', () => {
    // hearts-2 sits on top of hearts-A in the SAME pile, so hearts-A can
    // never surface via foundation-only moves: this is the documented
    // "auto-complete may stop short" case, not a solver failure.
    const stuckColumn = [createCard('hearts', 1, true), createCard('hearts', 2, true)]
    const state = emptyState({ tableau: [stuckColumn, [], [], [], [], [], []] })

    const result = finalState(state)

    expect(result).toBe(state)
    expect(result.foundations.hearts).toEqual([])
  })

  it('is a no-op when there is nothing eligible to move', () => {
    const state = emptyState()
    expect(finalState(state)).toBe(state)
  })

  it('cycles the stock to reach a card buried under the waste top', () => {
    // Ace of hearts is not directly reachable — the King of spades on top
    // of it is never foundation-eligible on its own. Since the stock is
    // empty (a precondition of auto-complete being offered), the only way
    // to reach it is to recycle the waste back into the stock and redraw.
    const state = emptyState({
      waste: [createCard('hearts', 1, true), createCard('spades', 13, true)],
    })

    const result = finalState(state)

    expect(result.foundations.hearts).toEqual([createCard('hearts', 1, true)])
  })

  it('unlocks a tableau card that was waiting on a card buried in the waste', () => {
    const state = emptyState({
      waste: [createCard('hearts', 1, true), createCard('spades', 13, true)],
      tableau: [[createCard('hearts', 2, true)], [], [], [], [], [], []],
    })

    const result = finalState(state)

    expect(result.foundations.hearts).toEqual([
      createCard('hearts', 1, true),
      createCard('hearts', 2, true),
    ])
    expect(result.tableau[0]).toEqual([])
  })

  it('gives up after a full cycle finds no further progress, without looping forever', () => {
    const state = emptyState({
      waste: [createCard('spades', 13, true), createCard('hearts', 13, true)],
    })

    const result = finalState(state)

    expect(result.foundations.spades).toEqual([])
    expect(result.foundations.hearts).toEqual([])
    expect(result.stock.length + result.waste.length).toBe(2)
  })

  it('gives up safely (no infinite loop) with a larger, genuinely unsolvable stock/waste', () => {
    // 8 face-up Kings/Queens, none of which can ever reach an empty
    // foundation (no aces present at all) — a full lap through a bigger
    // pile than the other give-up tests exercise, still terminating.
    const stuckCards = [13, 13, 13, 13, 12, 12, 12, 12] as const
    const suits = ['spades', 'hearts', 'clubs', 'diamonds', 'spades', 'hearts', 'clubs', 'diamonds'] as const
    const state = emptyState({
      waste: stuckCards.map((rank, i) => createCard(suits[i]!, rank, true)),
    })

    const result = finalState(state)

    expect(Object.values(result.foundations).every((pile) => pile.length === 0)).toBe(true)
    expect(result.stock.length + result.waste.length).toBe(8)
  })

  it('draws face-down stock cards (flipping them face up) to continue a run already in progress', () => {
    // Previously unreachable via auto-complete: the stock always started
    // empty (the old activation condition required it). Now the stock can
    // hold face-down cards from the very start.
    const state = emptyState({
      foundations: { hearts: ([1, 2, 3, 4, 5] as const).map((r) => createCard('hearts', r, true)), clubs: [], diamonds: [], spades: [] },
      tableau: [[createCard('hearts', 6, true)], [], [], [], [], [], []],
      // hearts-7 is drawn first (stock.pop() takes the last element).
      stock: [createCard('hearts', 8, false), createCard('hearts', 7, false)],
    })

    const result = finalState(state)

    expect(result.foundations.hearts).toEqual(([1, 2, 3, 4, 5, 6, 7, 8] as const).map((r) => createCard('hearts', r, true)))
    expect(result.stock).toEqual([])
    expect(result.waste).toEqual([])
  })

  it('draws through both a non-empty stock and a non-empty waste together to keep a run going', () => {
    const state = emptyState({
      foundations: { spades: ([1, 2, 3] as const).map((r) => createCard('spades', r, true)), clubs: [], diamonds: [], hearts: [] },
      tableau: [[createCard('spades', 4, true)], [], [], [], [], [], []],
      waste: [createCard('spades', 6, true)], // not yet eligible — spades-5 is still missing
      stock: [createCard('spades', 5, false)],
    })

    const result = finalState(state)

    expect(result.foundations.spades).toEqual(([1, 2, 3, 4, 5, 6] as const).map((r) => createCard('spades', r, true)))
    expect(result.stock).toEqual([])
    expect(result.waste).toEqual([])
  })

  it('finishes a game with foundations already partway complete, mixing tableau, waste, and stock cards', () => {
    const state = emptyState({
      foundations: {
        clubs: ([1, 2, 3] as const).map((r) => createCard('clubs', r, true)),
        diamonds: [createCard('diamonds', 1, true)],
        hearts: [],
        spades: ([1, 2, 3, 4, 5] as const).map((r) => createCard('spades', r, true)),
      },
      tableau: [[createCard('clubs', 4, true)], [createCard('diamonds', 2, true)], [], [], [], [], []],
      waste: [createCard('hearts', 1, true)],
      stock: [createCard('spades', 6, false)],
    })

    const result = finalState(state)

    expect(result.foundations.clubs).toHaveLength(4)
    expect(result.foundations.diamonds).toHaveLength(2)
    expect(result.foundations.hearts).toEqual([createCard('hearts', 1, true)])
    expect(result.foundations.spades).toHaveLength(6)
    expect(result.stock).toEqual([])
    expect(result.waste).toEqual([])
    expect(result.tableau.every((column) => column.length === 0)).toBe(true)
  })
})

describe('autoCompleteSteps', () => {
  it('is empty when there is nothing eligible to move', () => {
    const state = emptyState()
    expect(autoCompleteSteps(state)).toEqual([])
  })

  it('moves exactly one card at a time, each state differing from the previous by a single relocated card', () => {
    const state = emptyState({
      foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
      tableau: [
        [createCard('clubs', 5, true)],
        [createCard('hearts', 1, true)],
        [],
        [],
        [],
        [],
        [],
      ],
    })

    const steps = autoCompleteSteps(state)

    expect(steps).toHaveLength(2)
    // Step 1: clubs-5 (column 0) joins the foundation; column 1 untouched.
    expect(steps[0]!.foundations.clubs).toEqual([createCard('clubs', 4, true), createCard('clubs', 5, true)])
    expect(steps[0]!.tableau[0]).toEqual([])
    expect(steps[0]!.tableau[1]).toEqual([createCard('hearts', 1, true)])
    // Step 2: hearts-1 (column 1) joins next, independently of step 1.
    expect(steps[1]!.foundations.hearts).toEqual([createCard('hearts', 1, true)])
    expect(steps[1]!.tableau[1]).toEqual([])
  })

  it('records one step per stock click while cycling to reach a buried card', () => {
    const state = emptyState({
      waste: [createCard('hearts', 1, true), createCard('spades', 13, true)],
    })

    const steps = autoCompleteSteps(state)

    // recycle, redraw hearts-1 (pop order surfaces it before spades-13),
    // move hearts-1 to its foundation, redraw spades-13, recycle again and
    // give up (spades-13 alone can never become eligible) = 5 steps.
    expect(steps).toHaveLength(5)
    expect(steps[steps.length - 1]!.foundations.hearts).toEqual([createCard('hearts', 1, true)])
  })

  it('returns no steps (not a one-element array) when stuck immediately', () => {
    const stuckColumn = [createCard('hearts', 1, true), createCard('hearts', 2, true)]
    const state = emptyState({ tableau: [stuckColumn, [], [], [], [], [], []] })

    expect(autoCompleteSteps(state)).toEqual([])
  })
})
