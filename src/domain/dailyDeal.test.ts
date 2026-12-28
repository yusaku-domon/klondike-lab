import { afterEach, describe, expect, it, vi } from 'vitest'
import { isProvenWinnable } from '../../scripts/solver'
import {
  addDays,
  addMonths,
  addWonDay,
  bestStreak,
  currentStreak,
  dailySeed,
  dayOf,
  daysOfMonth,
  FIRST_DAILY_DAY,
  isDay,
  isMonthComplete,
  streakEndingOn,
  weekdayOf,
} from './dailyDeal'
import { DAILY_DEAL_OFFSETS } from './dailyDealOffsets'

afterEach(() => vi.unstubAllEnvs())

describe('dayOf', () => {
  it.each(['Asia/Tokyo', 'America/Los_Angeles', 'Pacific/Kiritimati'])(
    'changes at midnight where the player is (%s)',
    (timeZone) => {
      vi.stubEnv('TZ', timeZone)
      expect(dayOf(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31')
      expect(dayOf(new Date(2027, 0, 1, 0, 0, 0))).toBe('2027-01-01')
    },
  )
})

describe('isDay', () => {
  it.each(['2026-12-28', '2028-02-29'])('accepts %s', (day) => expect(isDay(day)).toBe(true))
  it.each(['2027-02-29', '2026-13-01', '2026-1-1', '', 'today', 20261228, null, undefined])(
    'refuses %s',
    (value) => expect(isDay(value)).toBe(false),
  )
})

describe('dailySeed', () => {
  it('is the same for everyone, wherever they are', () => {
    // Fixed: players who compare notes, or return to an older version, must
    // find the same deal.
    const seeds = ['2026-12-28', '2026-12-29', '2027-01-01'].map(dailySeed)
    vi.stubEnv('TZ', 'America/Los_Angeles')
    expect(['2026-12-28', '2026-12-29', '2027-01-01'].map(dailySeed)).toEqual(seeds)
    expect(seeds).toMatchInlineSnapshot(`
      [
        1041040,
        1041056,
        1041104,
      ]
    `)
  })

  it('differs every day for ten years, and never runs out', () => {
    const start = Date.UTC(2026, 11, 28)
    const day = (after: number) => new Date(start + after * 86_400_000).toISOString().slice(0, 10)
    const seeds = Array.from({ length: 3650 }, (_, after) => dailySeed(day(after)))
    expect(DAILY_DEAL_OFFSETS).toMatch(/^[0-9a-f]{3650}$/)
    expect(new Set(seeds).size).toBe(3650)
    expect(dailySeed(day(3650))).toBe(seeds[0])
    expect(Number.isInteger(dailySeed('1969-12-31'))).toBe(true) // a clock that was never set
  })

  // findDailyDeals.ts has checked them all; this notices a change of the
  // rules or the shuffle, which would need new ones.
  it('can be won', () => {
    for (let after = 0; after < 3650; after += 73) {
      const day = new Date(Date.UTC(2026, 11, 28) + after * 86_400_000).toISOString().slice(0, 10)
      expect(isProvenWinnable(dailySeed(day)), day).toBe(true)
    }
  })
})

describe('streaks', () => {
  it('keeps the won days sorted, each once', () => {
    expect(addWonDay(['2026-12-28', '2026-12-30'], '2026-12-29')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30'])
    expect(addWonDay(['2026-12-28'], '2026-12-28')).toEqual(['2026-12-28'])
  })

  it('counts days in a row, across months and years', () => {
    const won = ['2026-12-25', '2026-12-30', '2026-12-31', '2027-01-01']
    expect(streakEndingOn(won, '2027-01-01')).toBe(3)
    expect(streakEndingOn(won, '2026-12-31')).toBe(2)
    expect(streakEndingOn(won, '2026-12-26')).toBe(0)
  })

  it('is not affected by the days that daylight saving time shortens', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    expect(streakEndingOn(['2027-03-13', '2027-03-14', '2027-03-15'], '2027-03-15')).toBe(3)
  })

  it('goes on until a whole day has passed without a win', () => {
    const won = ['2026-12-27', '2026-12-28']
    expect(currentStreak(won, '2026-12-28')).toBe(2)
    expect(currentStreak(won, '2026-12-29')).toBe(2)
    expect(currentStreak(won, '2026-12-30')).toBe(0)
    expect(currentStreak([], '2026-12-30')).toBe(0)
  })

  it('remembers the best', () => {
    expect(bestStreak([])).toBe(0)
    expect(bestStreak(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-10', '2026-12-11'])).toBe(3)
  })
})

describe('the calendar', () => {
  it('starts with a whole month, so that the first one can be completed', () => {
    expect(isDay(FIRST_DAILY_DAY)).toBe(true)
    expect(FIRST_DAILY_DAY.slice(8)).toBe('01')
  })

  it.each([
    ['2026-12', 31],
    ['2027-02', 28],
    ['2028-02', 29],
    ['2027-04', 30],
  ])('knows the days of %s', (month, length) => {
    const days = daysOfMonth(month)
    expect(days).toHaveLength(length)
    expect(days[0]).toBe(`${month}-01`)
    expect(days.at(-1)).toBe(`${month}-${length}`)
    expect(days.every(isDay)).toBe(true)
  })

  it('knows the weekday, wherever the player is', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    expect(['2026-12-27', '2026-12-28', '2027-01-02'].map(weekdayOf)).toEqual([0, 1, 6])
  })

  it('goes from day to day and from month to month', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -7)).toBe('2027-02-22')
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(addMonths('2027-10', -1)).toBe('2027-09')
  })

  it('calls a month complete once every day of it was won, on the day or later', () => {
    const days = daysOfMonth('2026-12')
    expect(isMonthComplete('2026-12', days, [])).toBe(true)
    expect(isMonthComplete('2026-12', days.slice(10), days.slice(0, 10))).toBe(true)
    expect(isMonthComplete('2026-12', days.slice(1), [])).toBe(false)
    expect(isMonthComplete('2026-12', days.slice(0, -1), ['2027-01-31'])).toBe(false)
    expect(isMonthComplete('2027-01', days, [])).toBe(false)
  })
})
