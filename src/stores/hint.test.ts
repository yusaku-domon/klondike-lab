// @vitest-environment jsdom
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyMove, clickStock } from '../domain/moves'
import { createInitialGameState } from '../domain/deal'
import { loadGame, saveGame, STORAGE_KEY } from '../persistence/gameStorage'
import { hurriedMove, QUICK_HINT_SEED } from '../testFixtures'
import { HINT_MESSAGE_MS, useGameStore } from './game'
import { useSettingsStore } from './settings'

/** Playing hurriedly, this one is lost for lack of care 4 moves ago. */
const LOST = { seed: 2_000_086, moves: 30, undo: 4 }

let pinia: Pinia
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  pinia = createPinia()
  setActivePinia(pinia)
})
afterEach(() => {
  disposePinia(pinia)
  vi.restoreAllMocks()
  vi.clearAllTimers()
  vi.useRealTimers()
})

function start(seed = QUICK_HINT_SEED) {
  const store = useGameStore()
  store.newGame(seed)
  return store
}

function lose() {
  const store = start(LOST.seed)
  for (let i = 0; i < LOST.moves; i++) {
    const move = hurriedMove(store.state)
    if (move) store.move(move)
    else store.clickStock()
  }
  return store
}

/** Every look at the time is after the end of a slice. */
function slowDown() {
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => (now += 1000))
}

describe('showHint', () => {
  it('shows a move that works, and does not make it', async () => {
    const store = start()
    const before = store.state
    await store.showHint()

    const { hint } = store
    expect(['stock', 'move']).toContain(hint?.type)
    expect(store.isFindingHint).toBe(false)
    expect(store.state).toBe(before)
    expect(hint!.type === 'move' ? applyMove(before, hint!.command) : clickStock(before)).not.toBe(before)
  })

  it('leads to a win, which counts like any other', async () => {
    const store = start()
    for (let i = 0; !store.isWon && i < 700; i++) {
      await store.showHint()
      if (store.hint?.type === 'move') store.move(store.hint.command)
      else store.clickStock()
      expect(store.hint).toBeNull()
    }
    expect(store.isWon).toBe(true)
    expect(store.statistics[1].wins).toBe(1)
    expect(store.seedHistory[0]).toMatchObject({ seed: QUICK_HINT_SEED, result: 'win' })
  })

  it('costs neither points nor moves, and leaves Undo and the save as they are', async () => {
    const store = start()
    store.clickStock()
    const { score, moveCount } = store.state
    const saved = localStorage.getItem(STORAGE_KEY)
    await store.showHint()

    expect(store.state).toMatchObject({ score, moveCount })
    expect(localStorage.getItem(STORAGE_KEY)).toBe(saved)
    store.undo()
    expect(store.canUndo).toBe(false)
  })

  it('takes the hint away for a moment when asked again, so that it is shown again', async () => {
    const store = start()
    await store.showHint()
    const first = store.hint
    const again = store.showHint()
    expect(store.hint).toBeNull()
    await again
    expect(store.hint).toEqual(first)
  })

  it('stays while the clock ticks', async () => {
    const store = start()
    store.clickStock()
    await store.showHint()
    const { hint } = store
    vi.advanceTimersByTime(30_000)

    expect(store.state.elapsedSeconds).toBe(30)
    expect(store.hint).toBe(hint)
  })

  it.each<[string, (store: ReturnType<typeof useGameStore>) => void]>([
    ['a click on the deck', (store) => store.clickStock()],
    ['Undo', (store) => store.undo()],
    ['Pause', (store) => store.pause()],
    ['a restart', (store) => store.restart()],
    ['a new game', (store) => store.newGame()],
    ['clearHint', (store) => store.clearHint()],
    ['turning hints off', () => useSettingsStore().setHints(false)],
  ])('is over with %s', async (_, act) => {
    const store = start()
    store.clickStock()
    await store.showHint()
    expect(store.hint).not.toBeNull()
    act(store)
    expect(store.hint).toBeNull()
  })

  it.each<[string, (store: ReturnType<typeof useGameStore>) => void]>([
    ['is paused', (store) => store.pause()],
    ['has hints turned off', () => useSettingsStore().setHints(false)],
    ['is won', (store) => (store.state = { ...store.state, status: 'won' })],
  ])('does nothing in a game that %s', async (_, act) => {
    const store = start()
    store.clickStock()
    act(store)
    await store.showHint()
    expect(store.hint).toBeNull()
    expect(store.isFindingHint).toBe(false)
  })
})

describe('a game that is lost', () => {
  it('tells how many moves to undo, and after that how to go on', async () => {
    const store = lose()
    await store.showHint()
    expect(store.hint).toEqual({ type: 'undo', count: LOST.undo })

    for (let i = 0; i < LOST.undo; i++) store.undo()
    await store.showHint()
    expect(['stock', 'move']).toContain(store.hint?.type)
  })

  it('has nothing to undo once it was loaded again', async () => {
    const { state } = lose()
    saveGame(state)
    disposePinia(pinia)
    pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    store.resume()
    expect(store.state.tableau).toEqual(state.tableau)
    await store.showHint()
    expect(store.hint).toEqual({ type: 'none' })
  })

  it('leaves the message for a while only, but a move until something is done', async () => {
    const store = lose()
    await store.showHint()
    vi.advanceTimersByTime(HINT_MESSAGE_MS - 1)
    expect(store.hint).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(store.hint).toBeNull()
  })

  it("doesn't let the time of an old message end a newer hint", async () => {
    const store = lose()
    await store.showHint()
    vi.advanceTimersByTime(HINT_MESSAGE_MS - 1000)
    await store.showHint()
    vi.advanceTimersByTime(HINT_MESSAGE_MS - 1)
    expect(store.hint).not.toBeNull()
  })
})

describe('while it is still looking', () => {
  it('lets the player go on, and then has nothing to say', async () => {
    slowDown()
    const store = lose()
    const asked = store.showHint()
    await nextTick()
    await vi.advanceTimersByTimeAsync(1)
    expect(store.isFindingHint).toBe(true)

    store.undo()
    expect(store.isFindingHint).toBe(false)
    await vi.advanceTimersByTimeAsync(5000)
    await asked
    expect(store.hint).toBeNull()
  })

  it("doesn't start over when asked again", async () => {
    slowDown()
    const store = lose()
    const asked = store.showHint()
    await vi.advanceTimersByTimeAsync(1)
    await store.showHint()
    expect(store.isFindingHint).toBe(true)
    await vi.advanceTimersByTimeAsync(5000)
    await asked
    expect(store.hint).toEqual({ type: 'undo', count: LOST.undo })
  })

  it('answers for the board as it is when asked after a change', async () => {
    slowDown()
    const store = lose()
    void store.showHint()
    await vi.advanceTimersByTimeAsync(1)
    store.undo()
    void store.showHint()
    await vi.advanceTimersByTimeAsync(5000)
    expect(store.hint).toEqual({ type: 'undo', count: LOST.undo - 1 })
  })
})

it("forgets a hint when another tab's game takes over", async () => {
  const store = start()
  store.clickStock()
  await store.showHint()
  saveGame({ ...createInitialGameState(5), moveCount: 1 })
  window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))

  expect(store.state.seed).toBe(5)
  expect(loadGame().status).toBe('restored')
  expect(store.hint).toBeNull()
})
