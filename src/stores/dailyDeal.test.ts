// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS } from '../animationTiming'
import { createCard, RANKS, type Suit } from '../domain/cards'
import { dailySeed } from '../domain/dailyDeal'
import type { GameState } from '../domain/deal'
import { DAILY_DEAL_STORAGE_KEY, loadWonDays, saveWonDays } from '../persistence/dailyDealStorage'
import { loadGame } from '../persistence/gameStorage'
import { useGameStore } from './game'

const at = (day: number, hour = 12, minute = 0) => vi.setSystemTime(new Date(2026, 11, day, hour, minute))

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.useFakeTimers()
  at(28)
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

/** The game on the board, all but its last card played. */
function almostWon(state: GameState, moveCount = 90): GameState {
  const full = (suit: Suit) => RANKS.map((rank) => createCard(suit, rank, true))
  return {
    ...state,
    stock: [],
    waste: [],
    tableau: [[createCard('spades', 13, true)], [], [], [], [], [], []],
    foundations: {
      clubs: full('clubs'),
      diamonds: full('diamonds'),
      hearts: full('hearts'),
      spades: full('spades').slice(0, -1),
    },
    moveCount,
  }
}

function win(store: ReturnType<typeof useGameStore>) {
  store.state = almostWon(store.state)
  store.move({ from: { type: 'tableau', column: 0, cardIndex: 0 }, to: { type: 'foundation', suit: 'spades' } })
  expect(store.isWon).toBe(true)
}

describe('the daily deal', () => {
  it("deals today's cards and remembers the day", () => {
    const store = useGameStore()
    store.playDailyDeal()
    expect(store.state.seed).toBe(dailySeed('2026-12-28'))
    expect(store.state.daily).toBe('2026-12-28')
    expect(store.isPlayingDaily).toBe(true)
    const saved = loadGame()
    expect(saved.status === 'restored' && saved.state.daily).toBe('2026-12-28')
  })

  it('is over once another game starts, even with the same seed', () => {
    const store = useGameStore()
    store.playDailyDeal()
    store.newGame(dailySeed('2026-12-28'))
    expect(store.state.daily).toBeUndefined()
    win(store)
    expect(store.wonDays).toEqual([])
  })

  it('ends the game before it like any new game does', () => {
    const store = useGameStore()
    store.newGame(111)
    store.clickStock()
    store.playDailyDeal()
    expect(store.seedHistory).toEqual([{ seed: 111, result: 'lose' }])
    expect(store.canUndo).toBe(false)
  })

  it("goes on with today's game rather than dealing it again", () => {
    const store = useGameStore()
    store.playDailyDeal()
    store.clickStock()
    store.pause()
    store.playDailyDeal()
    expect(store.state.moveCount).toBe(1)
    expect(store.state.status).toBe('playing')
    expect(store.statistics[1].losses).toBe(0)
  })

  it('counts a win for its day, and in Statistics like any other', () => {
    const store = useGameStore()
    store.playDailyDeal()
    expect(store.isDailyWon).toBe(false)
    win(store)
    expect(store.wonDays).toEqual(['2026-12-28'])
    expect(loadWonDays()).toEqual(['2026-12-28'])
    expect(store.isDailyWon).toBe(true)
    expect(store.isPlayingDaily).toBe(false)
    expect(store.statistics[1]).toMatchObject({ wins: 1, fewestMoves: 91 })
  })

  it('does not count other wins', () => {
    const store = useGameStore()
    store.newGame(5)
    win(store)
    expect(store.wonDays).toEqual([])
    expect(store.wonDailyStreak).toBe(0)
  })

  it('counts a win by auto-complete', async () => {
    const store = useGameStore()
    store.playDailyDeal()
    store.state = almostWon(store.state)
    void store.autoComplete()
    await vi.advanceTimersByTimeAsync(AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS * 3)
    expect(store.isWon).toBe(true)
    expect(store.wonDays).toEqual(['2026-12-28'])
  })

  it('counts a win after a restart, and after undoing', () => {
    const store = useGameStore()
    store.playDailyDeal()
    store.clickStock()
    store.clickStock()
    store.undo()
    expect(store.state.daily).toBe('2026-12-28')
    store.restart()
    expect(store.state.daily).toBe('2026-12-28')
    win(store)
    expect(store.wonDays).toEqual(['2026-12-28'])
  })

  it('counts for the day it was started on, however late it is won', () => {
    const store = useGameStore()
    at(28, 23, 59)
    store.playDailyDeal()
    store.clickStock()
    at(29, 0, 1)
    store.refreshToday()
    expect(store.isPlayingDaily).toBe(false)
    win(store)
    expect(store.wonDays).toEqual(['2026-12-28'])
    expect(store.isDailyWon).toBe(false)
    expect(store.dailyStreak).toBe(1)
    expect(store.wonDailyStreak).toBe(1)

    store.playDailyDeal()
    expect(store.state.daily).toBe('2026-12-29')
  })

  it('counts days in a row, and a day once however often it is won', () => {
    saveWonDays(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-27'])
    const store = useGameStore()
    expect([store.dailyStreak, store.bestDailyStreak]).toEqual([1, 3])
    store.playDailyDeal()
    win(store)
    expect([store.dailyStreak, store.bestDailyStreak, store.wonDailyStreak]).toEqual([2, 3, 2])
    store.playDailyDeal()
    expect(store.state.moveCount).toBe(0)
    win(store)
    expect(store.dailyStreak).toBe(2)
    expect(store.wonDays).toHaveLength(5)
  })

  it('notices the new day when the player comes back', () => {
    const store = useGameStore()
    expect(store.today).toBe('2026-12-28')
    at(29)
    window.dispatchEvent(new Event('focus'))
    expect(store.today).toBe('2026-12-29')
  })

  it('takes over what another tab has won, and never loses it', () => {
    const store = useGameStore()
    saveWonDays(['2026-12-27'])
    window.dispatchEvent(new StorageEvent('storage', { key: DAILY_DEAL_STORAGE_KEY }))
    expect(store.wonDays).toEqual(['2026-12-27'])

    saveWonDays(['2026-12-26', '2026-12-27']) // this tab was frozen and didn't hear about it
    store.playDailyDeal()
    win(store)
    expect(loadWonDays()).toEqual(['2026-12-26', '2026-12-27', '2026-12-28'])
  })

  it.each(['tomorrow', 20261228])('refuses a saved game with the day %s', (daily) => {
    const store = useGameStore()
    store.playDailyDeal()
    const raw = JSON.parse(localStorage.getItem('klondike-lab.game')!)
    raw.state.daily = daily
    localStorage.setItem('klondike-lab.game', JSON.stringify(raw))
    expect(loadGame().status).toBe('invalid')
  })
})
