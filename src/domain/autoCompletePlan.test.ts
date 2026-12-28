import { describe, expect, it } from 'vitest'
import { emptyState } from '../testFixtures'
import { autoCompleteSteps, canFinish } from './autoComplete'
import { planAutoComplete } from './autoCompletePlan'
import { createCard, RANKS, type Card, type Rank, type Suit } from './cards'
import type { GameState } from './deal'

const NAMES: Record<string, Suit> = { c: 'clubs', d: 'diamonds', h: 'hearts', s: 'spades' }
/** 'h13 c12' → face-up king of hearts, queen of clubs. */
function cards(text: string, faceUp = true): Card[] {
  return text
    .split(' ')
    .filter(Boolean)
    .map((id) => createCard(NAMES[id[0]!]!, Number(id.slice(1)) as Rank, faceUp))
}

/** A fully revealed board: whatever isn't listed is already up. */
function board(columns: string[], waste = '', stock = ''): GameState {
  const tableau = Array.from({ length: 7 }, (_, i) => cards(columns[i] ?? '')) as GameState['tableau']
  const inPlay = new Set([...tableau.flat(), ...cards(waste), ...cards(stock)].map((card) => card.id))
  const up = (suit: Suit) =>
    RANKS.map((rank) => createCard(suit, rank, true)).filter((card) => !inPlay.has(card.id))
  return emptyState({
    tableau,
    waste: cards(waste),
    stock: cards(stock, false),
    foundations: { clubs: up('clubs'), diamonds: up('diamonds'), hearts: up('hearts'), spades: up('spades') },
    score: 500,
  })
}

// Dealt by seed 14808. The 4 of hearts is needed next, but the jack of
// spades lies on it; the queen of diamonds can take the jack.
const buriedFour = () =>
  board(
    [
      'h13 c12 h11 c10 d9 s8 h7',
      's10 h9 c8 d7 s6 h5',
      'c13',
      'd10 s9 h8 s7 h6',
      's13 h12 c11 h10 c9 d8',
      'd13 s12 d11',
      'd12',
    ],
    'h4 s11',
  )

const recycles = (start: GameState, steps: GameState[]) =>
  steps.filter((step, i) => step.stock.length > (steps[i - 1] ?? start).stock.length).length

describe('auto-complete takes the shortest way to finish', () => {
  it('parks a waste card in the tableau instead of paying to recycle', () => {
    const start = buriedFour()
    const steps = autoCompleteSteps(start)

    expect(steps.at(-1)?.status).toBe('won')
    // 31 cards to send up, plus the one detour.
    expect(steps).toHaveLength(32)
    expect(recycles(start, steps)).toBe(0)
    expect(steps.at(-1)!.score).toBeGreaterThan(start.score)
  })

  it('uses an empty column for a king that is in the way', () => {
    const start = board([], 's12 s13')
    const steps = autoCompleteSteps(start)

    expect(steps.at(-1)?.status).toBe('won')
    expect(steps).toHaveLength(3)
    expect(recycles(start, steps)).toBe(0)
  })

  it('still recycles, and pays the normal penalty, when there is no way around it', () => {
    // The queen has nowhere to go: no red king is left to take her.
    const start = board(['s13'], 's11 s12')
    const steps = autoCompleteSteps(start)

    expect(steps.at(-1)?.status).toBe('won')
    expect(recycles(start, steps)).toBe(1)
    expect(steps.at(-1)!.score).toBe(start.score - 100 + 3 * 10)
  })

  it('draws through the stock when that is all there is to do', () => {
    const start = board([], '', 'h13 h12 h11')
    const steps = autoCompleteSteps(start)

    expect(steps.at(-1)?.status).toBe('won')
    expect(steps).toHaveLength(6)
  })

  it('draws three cards at a time in a game that does', () => {
    // hearts 11 comes up on top, then the 12 and the 13 under it.
    const start: GameState = { ...board([], '', 'h11 h12 h13'), drawCount: 3 }
    expect(planAutoComplete(start)).toHaveLength(4)
    expect(autoCompleteSteps(start).at(-1)?.status).toBe('won')
  })

  it('always gives the same plan for the same board', () => {
    expect(planAutoComplete(buriedFour())).toEqual(planAutoComplete(buriedFour()))
  })
})

describe('when no plan is found', () => {
  it('gives up at the effort limit', () => {
    expect(planAutoComplete(buriedFour(), 1)).toBeNull()
  })

  it('sends up what it can instead, if that is enough', () => {
    const start: GameState = {
      ...board(
        [
          'c13 d12 c11 h10 c9 h8 c7 d6 s5 d4',
          's10 h9 c8 h7 s6 d5 s4',
          'h13 c12 d11 c10 d9',
          'd13 s12',
          'h5',
          's13 h12 s11 d10 s9',
          'h11',
        ],
        'c5 h6 d2 s8 s3 d7 c4 d8 c3 c6 s7 d3',
      ),
      drawCount: 3,
    }
    expect(planAutoComplete(start)).toBeNull()
    expect(canFinish(start)).toBe(true)
    expect(autoCompleteSteps(start).at(-1)!.status).toBe('won')
  })

  it('returns null for a board that cannot be finished', () => {
    // The ace of hearts is missing altogether.
    expect(planAutoComplete(emptyState({ waste: cards('h2') }))).toBeNull()
  })
})
