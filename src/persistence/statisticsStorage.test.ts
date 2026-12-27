// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_STATISTICS, type Statistics } from '../domain/statistics'
import { loadStatistics, saveStatistics, STATISTICS_STORAGE_KEY } from './statisticsStorage'

const some: Statistics = {
  wins: 3,
  losses: 2,
  currentStreak: 1,
  bestStreak: 2,
  bestSeconds: 245,
  highScore: 610,
  fewestMoves: 118,
}

beforeEach(() => {
  localStorage.clear()
})

describe('loadStatistics', () => {
  it('returns what was saved', () => {
    expect(saveStatistics(some)).toBe(true)
    expect(loadStatistics()).toEqual(some)
  })

  it('returns empty statistics when nothing has been saved', () => {
    expect(loadStatistics()).toEqual(EMPTY_STATISTICS)
  })

  it.each(['{not valid json', 'null', '7', '[]'])('returns empty statistics for %s', (raw) => {
    localStorage.setItem(STATISTICS_STORAGE_KEY, raw)
    expect(loadStatistics()).toEqual(EMPTY_STATISTICS)
  })

  // Years of results must not go because of one bad or missing number.
  it.each([
    ['wins', 'many', 0],
    ['losses', -1, 0],
    ['currentStreak', 1.5, 0],
    ['bestSeconds', 'fast', null],
    ['highScore', undefined, null],
    // Not there yet in what earlier versions saved.
    ['fewestMoves', undefined, null],
  ])('replaces only %s when it is %s', (key, value, expected) => {
    localStorage.setItem(STATISTICS_STORAGE_KEY, JSON.stringify({ ...some, [key]: value }))
    expect(loadStatistics()).toEqual({ ...some, [key]: expected })
  })
})

describe('saveStatistics', () => {
  it('returns false without throwing when storage is full', () => {
    const broken = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    expect(saveStatistics(some)).toBe(false)
    broken.mockRestore()
  })
})
