// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS } from '../animationTiming'
import { createCard, RANKS, type Suit } from '../domain/cards'
import { dailySeed, daysOfMonth } from '../domain/dailyDeal'
import { createInitialGameState, type GameState } from '../domain/deal'
import {
  DAILY_DEAL_STORAGE_KEY,
  LATE_DAILY_DEAL_STORAGE_KEY,
  loadWonDays,
  saveWonDays,
} from '../persistence/dailyDealStorage'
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
    expect(store.state.dailyLate).toBeUndefined()
    expect(store.playingDaily).toBe('2026-12-28')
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
    expect(store.playingDaily).toBeUndefined()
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

describe('the daily deal of an earlier day', () => {
  const LATE = LATE_DAILY_DEAL_STORAGE_KEY

  it('is the same deal as on its day, always with one card at a time', () => {
    const store = useGameStore()
    store.playDailyDeal('2026-12-14')
    expect(store.state).toMatchObject({ seed: dailySeed('2026-12-14'), daily: '2026-12-14', dailyLate: true })
    expect(store.playingDaily).toBe('2026-12-14')
    const saved = loadGame()
    expect(saved.status === 'restored' && saved.state.dailyLate).toBe(true)
  })

  it('is marked as won later and leaves the streaks alone', () => {
    saveWonDays(['2026-12-25', '2026-12-27'])
    const store = useGameStore()
    store.playDailyDeal('2026-12-26')
    win(store)
    expect(store.lateDays).toEqual(['2026-12-26'])
    expect(loadWonDays(LATE)).toEqual(['2026-12-26'])
    expect(store.wonDays).toEqual(['2026-12-25', '2026-12-27'])
    expect([store.dailyStreak, store.bestDailyStreak, store.wonDailyStreak]).toEqual([1, 1, 0])
    expect(store.wonLateDay).toBe('2026-12-26')
    expect(store.isDailyWon).toBe(false)
    expect(store.statistics[1].wins).toBe(1)
  })

  it('changes nothing if the day was won in time', () => {
    saveWonDays(['2026-12-27'])
    const store = useGameStore()
    store.playDailyDeal('2026-12-27')
    win(store)
    expect(store.wonDays).toEqual(['2026-12-27'])
    expect(store.lateDays).toEqual([])
    expect(loadWonDays(LATE)).toEqual([])
  })

  it('stays late after a restart and after undoing', () => {
    const store = useGameStore()
    store.playDailyDeal('2026-12-14')
    store.clickStock()
    store.undo()
    expect(store.state.dailyLate).toBe(true)
    store.restart()
    expect(store.state).toMatchObject({ daily: '2026-12-14', dailyLate: true })
    win(store)
    expect(store.lateDays).toEqual(['2026-12-14'])
  })

  it("is over once another day's deal starts", () => {
    const store = useGameStore()
    store.playDailyDeal('2026-12-14')
    store.playDailyDeal('2026-12-28')
    expect(store.state.daily).toBe('2026-12-28')
    expect(store.state.dailyLate).toBeUndefined()
    store.playDailyDeal('2026-12-14')
    store.newGame(5)
    expect(store.state.dailyLate).toBeUndefined()
  })

  it('goes on with a game that was started on its day', () => {
    const store = useGameStore()
    store.playDailyDeal()
    store.clickStock()
    at(29)
    store.refreshToday()
    store.playDailyDeal('2026-12-28')
    expect(store.state.moveCount).toBe(1)
    win(store)
    expect(store.wonDays).toEqual(['2026-12-28'])
    expect(store.lateDays).toEqual([])
  })

  // The dialog was open past midnight: the day it shows is the day dealt.
  it('is dealt late if its day ended just before', () => {
    const store = useGameStore()
    at(29, 0, 0)
    store.playDailyDeal('2026-12-28')
    expect(store.state).toMatchObject({ daily: '2026-12-28', dailyLate: true })
    expect(store.today).toBe('2026-12-29')
  })

  it('takes over what another tab has won, and never loses it', () => {
    const store = useGameStore()
    saveWonDays(['2026-12-02'], LATE)
    window.dispatchEvent(new StorageEvent('storage', { key: LATE }))
    expect(store.lateDays).toEqual(['2026-12-02'])

    saveWonDays(['2026-12-02', '2026-12-03'], LATE)
    store.playDailyDeal('2026-12-04')
    win(store)
    expect(loadWonDays(LATE)).toEqual(['2026-12-02', '2026-12-03', '2026-12-04'])
  })

  it.each([false, 'yes', 1])('refuses a saved game that is late: %s', (dailyLate) => {
    const store = useGameStore()
    store.playDailyDeal('2026-12-14')
    const raw = JSON.parse(localStorage.getItem('klondike-lab.game')!)
    raw.state.dailyLate = dailyLate
    localStorage.setItem('klondike-lab.game', JSON.stringify(raw))
    expect(loadGame().status).toBe('invalid')
  })
})

describe('a complete month', () => {
  const december = daysOfMonth('2026-12')

  it('is announced by the win that completes it, on its last day', () => {
    at(31)
    saveWonDays(december.slice(0, -1))
    const store = useGameStore()
    store.playDailyDeal()
    expect(store.completedMonth).toBeUndefined()
    win(store)
    expect(store.completedMonth).toBe('2026-12')
    store.newGame()
    expect(store.completedMonth).toBeUndefined()
  })

  it('counts the days that were won later, and can be completed later', () => {
    vi.setSystemTime(new Date(2027, 1, 10, 12))
    saveWonDays(december.slice(20))
    saveWonDays(december.slice(0, 19), LATE_DAILY_DEAL_STORAGE_KEY)
    const store = useGameStore()
    store.playDailyDeal('2026-12-20')
    win(store)
    expect(store.completedMonth).toBe('2026-12')
  })

  it('is not announced again, nor by any other win', () => {
    at(31)
    saveWonDays(december)
    const store = useGameStore()
    store.playDailyDeal('2026-12-05')
    win(store)
    expect(store.completedMonth).toBeUndefined()
    store.newGame(5)
    win(store)
    expect(store.completedMonth).toBeUndefined()
  })

  it("is forgotten once another tab's game takes the place of the win", () => {
    at(31)
    saveWonDays(december.slice(0, -1))
    const store = useGameStore()
    store.playDailyDeal()
    win(store)
    expect(store.completedMonth).toBe('2026-12')

    const raw = JSON.stringify({ state: createInitialGameState(7), savedAt: Date.now() + 1 })
    localStorage.setItem('klondike-lab.game', raw)
    window.dispatchEvent(new StorageEvent('storage', { key: 'klondike-lab.game', newValue: raw }))
    expect(store.state.seed).toBe(7)
    expect(store.completedMonth).toBeUndefined()
  })
})
