// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addGame, EMPTY_GAME_HISTORY, type PlayedGame } from '../domain/gameHistory'
import { EMPTY_STATISTICS } from '../domain/statistics'
import { GAME_HISTORY_STORAGE_KEY, loadGameHistory, saveGameHistory } from './gameHistoryStorage'

const won: PlayedGame = { result: 'win', endedAt: 1766800000000, seed: 7, score: 640, seconds: 272, moves: 121 }
const lost: PlayedGame = { ...won, result: 'lose', seed: 8 }
const history = addGame(addGame(EMPTY_GAME_HISTORY, won, false), lost, false)

const store = (value: unknown) => localStorage.setItem(GAME_HISTORY_STORAGE_KEY, JSON.stringify(value))

beforeEach(() => localStorage.clear())

describe('gameHistoryStorage', () => {
  it('restores what was saved', () => {
    expect(saveGameHistory(history)).toBe(true)
    expect(loadGameHistory(EMPTY_STATISTICS)).toEqual(history)
  })

  it('starts empty, apart from the records known already', () => {
    expect(loadGameHistory(EMPTY_STATISTICS)).toEqual(EMPTY_GAME_HISTORY)
    expect(loadGameHistory({ ...EMPTY_STATISTICS, bestSeconds: 200 }).best).toEqual({
      time: [{ value: 200, game: null }],
      score: [],
      moves: [],
    })
  })

  it.each(['null', '[]', '{broken', '"text"'])('starts empty when %s is stored', (raw) => {
    localStorage.setItem(GAME_HISTORY_STORAGE_KEY, raw)
    expect(loadGameHistory(EMPTY_STATISTICS)).toEqual(EMPTY_GAME_HISTORY)
  })

  it('drops only the entries that are broken', () => {
    store({
      wins: [won, { ...won, seconds: -1 }, { ...won, seed: 'x' }, { ...won, endedAt: 9e15 }, null, lost],
      losses: 'none',
      best: { time: [{ value: 272, game: won }, { value: 'fast', game: won }, { value: 300, game: {} }], score: 5 },
    })
    expect(loadGameHistory(EMPTY_STATISTICS)).toEqual({
      wins: [won],
      losses: [],
      best: { time: [{ value: 272, game: won }], score: [], moves: [] },
    })
  })

  it('returns false without throwing when storage is full', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    expect(saveGameHistory(history)).toBe(false)
    setItem.mockRestore()
  })
})
