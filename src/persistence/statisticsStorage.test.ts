// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_STATISTICS, type Statistics } from '../domain/statistics'
import { loadStatistics, saveStatistics, STATISTICS_STORAGE_KEYS } from './statisticsStorage'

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
    expect(saveStatistics(1, some)).toBe(true)
    expect(loadStatistics(1)).toEqual(some)
  })

  it('returns empty statistics when nothing has been saved', () => {
    expect(loadStatistics(1)).toEqual(EMPTY_STATISTICS)
  })

  it.each(['{not valid json', 'null', '7', '[]'])('returns empty statistics for %s', (raw) => {
    localStorage.setItem(STATISTICS_STORAGE_KEYS[1], raw)
    expect(loadStatistics(1)).toEqual(EMPTY_STATISTICS)
  })

  it('keeps the games with three cards at a time apart', () => {
    saveStatistics(1, some)
    expect(loadStatistics(3)).toEqual(EMPTY_STATISTICS)
    saveStatistics(3, { ...EMPTY_STATISTICS, wins: 1 })
    expect(loadStatistics(3).wins).toBe(1)
    expect(loadStatistics(1)).toEqual(some)
  })

  it('still finds what was saved before there was a choice', () => {
    localStorage.setItem('klondike-lab.statistics', JSON.stringify(some))
    expect(loadStatistics(1)).toEqual(some)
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
    localStorage.setItem(STATISTICS_STORAGE_KEYS[1], JSON.stringify({ ...some, [key]: value }))
    expect(loadStatistics(1)).toEqual({ ...some, [key]: expected })
  })
})

describe('saveStatistics', () => {
  it('returns false without throwing when storage is full', () => {
    const broken = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    expect(saveStatistics(1, some)).toBe(false)
    broken.mockRestore()
  })
})
