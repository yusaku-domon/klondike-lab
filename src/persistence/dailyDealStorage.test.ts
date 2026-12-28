// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DAILY_DEAL_STORAGE_KEY, LATE_DAILY_DEAL_STORAGE_KEY, loadWonDays, saveWonDays } from './dailyDealStorage'

beforeEach(() => localStorage.clear())

describe('the won days', () => {
  it('come back as they were saved', () => {
    expect(saveWonDays(['2026-12-28', '2026-12-29'])).toBe(true)
    expect(loadWonDays()).toEqual(['2026-12-28', '2026-12-29'])
  })

  it.each([null, '{not json', 'null', '7', '{}', '{"wonDays":"2026-12-28"}'])('are none for %s', (raw) => {
    if (raw !== null) localStorage.setItem(DAILY_DEAL_STORAGE_KEY, raw)
    expect(loadWonDays()).toEqual([])
  })

  it('lose only the entries that are broken', () => {
    const wonDays = ['2026-12-29', 'yesterday', '2026-12-28', 5, '2026-02-30', '2026-12-28']
    localStorage.setItem(DAILY_DEAL_STORAGE_KEY, JSON.stringify({ wonDays }))
    expect(loadWonDays()).toEqual(['2026-12-28', '2026-12-29'])
  })

  // A tab that still runs an older version writes the first key as a whole.
  it('are kept apart from those won later', () => {
    saveWonDays(['2026-12-28'])
    saveWonDays(['2026-12-05'], LATE_DAILY_DEAL_STORAGE_KEY)
    expect(loadWonDays()).toEqual(['2026-12-28'])
    expect(loadWonDays(LATE_DAILY_DEAL_STORAGE_KEY)).toEqual(['2026-12-05'])
    expect(localStorage.getItem(DAILY_DEAL_STORAGE_KEY)).toBe('{"wonDays":["2026-12-28"]}')
  })

  it('reports a failed save instead of throwing', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    expect(saveWonDays(['2026-12-28'])).toBe(false)
    setItem.mockRestore()
  })
})
