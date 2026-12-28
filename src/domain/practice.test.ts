import { describe, expect, it } from 'vitest'
import type { GameState } from './deal'
import { hasValidPiles, isCompleteUniqueDeck } from './invariants'
import { getLegalDestinations, type MoveCommand, type PileRef } from './moves'
import { applyPracticeStep, createPracticeState, isPracticeMove, PRACTICE_STEPS } from './practice'

const allCards = (state: GameState) => [
  ...state.stock,
  ...state.waste,
  ...state.tableau.flat(),
  ...Object.values(state.foundations).flat(),
]

/** Every move the rules allow on this board, except back from a suit pile. */
function legalMoves(state: GameState): MoveCommand[] {
  const sources: PileRef[] = [
    { type: 'waste' },
    ...state.tableau.flatMap((cards, column) =>
      cards.map((_, cardIndex): PileRef => ({ type: 'tableau', column, cardIndex })),
    ),
  ]
  return sources.flatMap((from) =>
    getLegalDestinations(state, from).map((to) => ({ from, to: to as MoveCommand['to'] })),
  )
}

/** The board before each step. */
const boards = PRACTICE_STEPS.reduce(
  (states, step) => [...states, applyPracticeStep(states.at(-1)!, step)],
  [createPracticeState()],
)

describe('the practice deal', () => {
  it('is a complete deal, laid out like any other', () => {
    const state = createPracticeState()
    expect(isCompleteUniqueDeck(allCards(state))).toBe(true)
    expect(hasValidPiles(state)).toBe(true)
    expect(state.tableau.map((column) => column.length)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(state.stock).toHaveLength(24)
    for (const column of state.tableau) {
      expect(column.map((card) => card.faceUp)).toEqual(column.map((_, index) => index === column.length - 1))
    }
  })

  it('allows every step in turn, by the rules of the game', () => {
    expect(boards.map((state) => state.moveCount)).toEqual([0, 1, 2, 3, 4, 5])
    for (const state of boards) {
      expect(isCompleteUniqueDeck(allCards(state))).toBe(true)
      expect(hasValidPiles(state)).toBe(true)
    }
  })

  it('shows what each step is there to show', () => {
    const tops = (state: GameState) => state.tableau.slice(0, 3).map((column) => column.at(-1)?.id)
    expect(boards[1]!.waste.at(-1)!.id).toBe('hearts-5')
    expect(tops(boards[2]!)).toEqual(['diamonds-7', 'hearts-5', 'hearts-13'])
    expect(boards[3]!.tableau[0].map((card) => card.id)).toEqual(['diamonds-7', 'clubs-6', 'hearts-5'])
    expect(boards[3]!.tableau[1]).toMatchObject([{ id: 'spades-1', faceUp: true }])
    expect(boards[4]!.tableau[1]).toEqual([])
    expect(boards[4]!.foundations.spades).toHaveLength(1)
    expect(tops(boards[5]!)).toEqual(['hearts-5', 'hearts-13', 'hearts-10'])
    expect(boards[5]!.tableau[2]!.at(-1)!.faceUp).toBe(true)
  })

  // Or the place for another move would light up next to the right one.
  it('leaves no other move to a card once the deck was turned over', () => {
    PRACTICE_STEPS.forEach((step, index) => {
      if (!step.move) return
      const others = legalMoves(boards[index]!).filter((move) => !isPracticeMove(step, move))
      // The 6 could go on the 7 before the 5 is on top of it.
      expect(others).toEqual(index === 1 ? [PRACTICE_STEPS[2]!.move] : [])
    })
  })
})

describe('isPracticeMove', () => {
  const [draw, , run, ace] = PRACTICE_STEPS as [(typeof PRACTICE_STEPS)[number], ...(typeof PRACTICE_STEPS)[number][]]

  it('takes only the move of the step', () => {
    expect(isPracticeMove(run!, structuredClone(run!.move!))).toBe(true)
    expect(isPracticeMove(run!, ace!.move!)).toBe(false)
    expect(isPracticeMove(draw, run!.move!)).toBe(false)
  })

  it.each<[string, MoveCommand]>([
    ['another card of the column', { from: { type: 'tableau', column: 1, cardIndex: 2 }, to: { type: 'tableau', column: 0 } }],
    ['another column', { from: { type: 'tableau', column: 3, cardIndex: 1 }, to: { type: 'tableau', column: 0 } }],
    ['the card from the deck', { from: { type: 'waste' }, to: { type: 'tableau', column: 0 } }],
    ['another target column', { from: { type: 'tableau', column: 1, cardIndex: 1 }, to: { type: 'tableau', column: 2 } }],
    ['a suit pile', { from: { type: 'tableau', column: 1, cardIndex: 1 }, to: { type: 'foundation', suit: 'clubs' } }],
  ])('refuses %s', (_, command) => {
    expect(isPracticeMove(run!, command)).toBe(false)
  })
})
