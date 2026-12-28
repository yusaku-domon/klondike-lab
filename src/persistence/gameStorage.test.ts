// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { autoCompleteSteps } from '../domain/autoComplete'
import { createCard, RANKS, SUITS, type Suit } from '../domain/cards'
import { createInitialGameState, type GameState } from '../domain/deal'
import {
  applyMove,
  clickStock,
  getLegalDestinations,
  type MoveCommand,
  type PileRef,
} from '../domain/moves'
import { emptyState } from '../testFixtures'
import { isValidGameState, loadGame, saveGame, STORAGE_KEY } from './gameStorage'

beforeEach(() => {
  localStorage.clear()
})

describe('saveGame / loadGame round trip', () => {
  it('restores an identical GameState after saving', () => {
    const state = createInitialGameState(42)

    expect(saveGame(state)).toBe(true)
    expect(loadGame()).toEqual({ status: 'restored', state })
  })

  it('stores the state alongside a savedAt timestamp', () => {
    const state = createInitialGameState(1)
    saveGame(state)

    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(raw.state).toEqual(state)
    expect(typeof raw.savedAt).toBe('number')
  })
})

describe('loadGame', () => {
  it('reports none when nothing has been saved', () => {
    expect(loadGame()).toEqual({ status: 'none' })
  })

  it('reports invalid for corrupted JSON', () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json')
    expect(loadGame()).toEqual({ status: 'invalid' })
  })

  it('reports invalid for an unknown schemaVersion', () => {
    const state = createInitialGameState(1)
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { ...state, schemaVersion: 999 }, savedAt: 0 }),
    )
    expect(loadGame()).toEqual({ status: 'invalid' })
  })

  it('reports invalid when a card is missing (broken 52-card invariant)', () => {
    const state = createInitialGameState(1)
    const broken = { ...state, stock: state.stock.slice(1) }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: broken, savedAt: 0 }))
    expect(loadGame()).toEqual({ status: 'invalid' })
  })

  it('reports invalid when a required field has the wrong type', () => {
    const state = createInitialGameState(1)
    const broken = { ...state, status: 'not-a-status' }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: broken, savedAt: 0 }))
    expect(loadGame()).toEqual({ status: 'invalid' })
  })

  it('reports invalid when the tableau does not have exactly 7 columns', () => {
    const state = createInitialGameState(1)
    const broken = { ...state, tableau: state.tableau.slice(0, 6) }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: broken, savedAt: 0 }))
    expect(loadGame()).toEqual({ status: 'invalid' })
  })

  it('reports invalid for an empty string, which is not the same as nothing saved', () => {
    localStorage.setItem(STORAGE_KEY, '')
    expect(loadGame()).toEqual({ status: 'invalid' })
  })

  it('reports none when storage itself cannot be read — nothing is known to be broken', () => {
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('access denied')
    })
    expect(loadGame()).toEqual({ status: 'none' })
    getItemSpy.mockRestore()
  })

  it.each([-1, 0x100000000, 1.5])('reports invalid for an out-of-range seed (%s)', (seed) => {
    saveGame({ ...createInitialGameState(1), seed })
    expect(loadGame()).toEqual({ status: 'invalid' })
  })

  it('brings back a game with three cards at a time', () => {
    const state = clickStock(createInitialGameState(1, 3))
    saveGame(state)
    expect(loadGame()).toEqual({ status: 'restored', state })
  })

  it.each([1, 2, 0, '3', null, true])('reports invalid for a drawCount of %j', (drawCount) => {
    saveGame({ ...createInitialGameState(1), drawCount: drawCount as unknown as 3 })
    expect(loadGame()).toEqual({ status: 'invalid' })
  })

  it.each([true, false, undefined])('accepts replayed: %s', (replayed) => {
    saveGame({ ...createInitialGameState(1), replayed })
    expect(loadGame().status).toBe('restored')
  })

  it('reports invalid when replayed is not a boolean', () => {
    saveGame({ ...createInitialGameState(1), replayed: 'yes' as unknown as boolean })
    expect(loadGame()).toEqual({ status: 'invalid' })
  })

  it.each([0, 0xffffffff])('accepts the boundary seed %s', (seed) => {
    saveGame(createInitialGameState(seed))
    expect(loadGame().status).toBe('restored')
  })

  it('reports invalid when a pile is in an impossible order, even with all 52 cards present', () => {
    const state = createInitialGameState(1)
    const faceUpStock = state.stock.map((card) => ({ ...card, faceUp: true }))
    saveGame({ ...state, stock: faceUpStock })
    expect(loadGame()).toEqual({ status: 'invalid' })
  })
})

// The other half of strict validation: rejecting a real game would cost
// the player their progress, so every state real play can reach must pass.
describe('isValidGameState accepts every state real play can reach', () => {
  function legalNextStates(state: GameState): GameState[] {
    const sources: PileRef[] = [
      { type: 'waste' },
      ...SUITS.map((suit): PileRef => ({ type: 'foundation', suit })),
      ...state.tableau.flatMap((column, index) =>
        column.map((_, cardIndex): PileRef => ({ type: 'tableau', column: index, cardIndex })),
      ),
    ]
    return sources.flatMap((from) =>
      getLegalDestinations(state, from).map((to) =>
        applyMove(state, { from, to: to as MoveCommand['to'] }),
      ),
    )
  }

  it('holds through long pseudo-random games', () => {
    for (let seed = 0; seed < 40; seed++) {
      let state = createInitialGameState(seed)
      let random = seed + 1
      for (let step = 0; step < 200; step++) {
        random = (Math.imul(random, 1103515245) + 12345) >>> 0
        const options = [clickStock(state), ...legalNextStates(state)]
        state = options[(random >>> 8) % options.length]!
        if (!isValidGameState(state)) throw new Error(`rejected seed ${seed} at step ${step}`)
      }
    }
  })

  it('holds for every auto-complete step through to a win', () => {
    // Four full K-to-A runs in alternating colors: fully revealed, so the
    // cascade plays all the way out.
    const suitPairs: [Suit, Suit][] = [
      ['clubs', 'diamonds'],
      ['diamonds', 'clubs'],
      ['hearts', 'spades'],
      ['spades', 'hearts'],
    ]
    const runs = suitPairs.map(([odd, even]) =>
      [...RANKS].reverse().map((rank) => createCard(rank % 2 === 1 ? odd : even, rank, true)),
    )
    const start = emptyState({ tableau: [...runs, [], [], []] as unknown as GameState['tableau'] })
    const steps = autoCompleteSteps(start)

    expect(steps.at(-1)?.status).toBe('won')
    expect([start, ...steps].every(isValidGameState)).toBe(true)
  })
})

describe('saveGame', () => {
  it('never repeats the previous save exactly, or other tabs would not be told', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000)
    const state = createInitialGameState(1)
    saveGame(state)
    const first = localStorage.getItem(STORAGE_KEY)
    saveGame(state)

    expect(localStorage.getItem(STORAGE_KEY)).not.toBe(first)
    expect(loadGame()).toEqual({ status: 'restored', state })
    vi.restoreAllMocks()
  })

  it('returns false without throwing when localStorage.setItem fails', () => {
    const state = createInitialGameState(1)
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })

    expect(() => saveGame(state)).not.toThrow()
    expect(saveGame(state)).toBe(false)

    setItemSpy.mockRestore()
  })
})

// Raising one of these numbers must be enough: new games carry it, and are
// restored; games from before it are not.
describe.each([
  ['SCORING_VERSION', '../domain/scoring', 'scoringVersion'],
  ['SHUFFLE_VERSION', '../domain/shuffle', 'shuffleVersion'],
] as const)('after raising %s', (constant, module, field) => {
  afterEach(() => {
    vi.doUnmock(module)
    vi.resetModules()
  })

  it('restores new games, but not older ones', async () => {
    const older = createInitialGameState(1)
    vi.resetModules()
    vi.doMock(module, async (importOriginal) => ({ ...(await importOriginal<object>()), [constant]: 2 }))
    const deal = await import('../domain/deal')
    const storage = await import('./gameStorage')

    const state = deal.createInitialGameState(1)
    expect(state[field]).toBe(2)
    storage.saveGame(state)
    expect(storage.loadGame()).toEqual({ status: 'restored', state })

    storage.saveGame(older)
    expect(storage.loadGame()).toEqual({ status: 'invalid' })
  })
})
