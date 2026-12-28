import { afterEach, describe, expect, it, vi } from 'vitest'
import { isProvenWinnable } from '../../scripts/solver'
import { dailySeed } from './dailyDeal'
import {
  FIRST_SEED,
  isListedAsWinnable,
  MAX_POSITIONS,
  randomWinnableSeed,
  SEED_COUNT,
  SEEDS_PER_CHARACTER,
} from './winnableDeals'
import { WINNABLE_DEALS } from './winnableDealsList'

afterEach(() => vi.restoreAllMocks())

const listed = Array.from({ length: SEED_COUNT }, (_, index) => FIRST_SEED + index).filter(isListedAsWinnable)

describe('the list of winnable deals', () => {
  it('covers every seed that was tried, and most of them', () => {
    expect(WINNABLE_DEALS).toMatch(/^[0-9a-f]+$/)
    expect(WINNABLE_DEALS).toHaveLength(SEED_COUNT / SEEDS_PER_CHARACTER)
    // About 80 % of the deals can be shown to be winnable; a list of nearly
    // all or few of them would have gone wrong.
    expect(listed.length / SEED_COUNT).toBeGreaterThan(0.78)
    expect(listed.length / SEED_COUNT).toBeLessThan(0.82)
  })

  it('has nothing outside of the seeds that were tried', () => {
    for (const seed of [0, FIRST_SEED - 1, FIRST_SEED + SEED_COUNT, 0xffffffff]) {
      expect(isListedAsWinnable(seed), String(seed)).toBe(false)
    }
  })

  it('has no daily deal, which would turn up before its day', () => {
    const start = Date.UTC(2026, 11, 28)
    for (let after = 0; after < 3650; after++) {
      const seed = dailySeed(new Date(start + after * 86_400_000).toISOString().slice(0, 10))
      expect(isListedAsWinnable(seed), String(seed)).toBe(false)
    }
  })

  // findWinnableDeals.ts has tried them all; this notices a change of the
  // rules or the shuffle, which would need a new list.
  it('tells the deals that can be won from those that no way was found for', () => {
    for (let seed = FIRST_SEED; seed < FIRST_SEED + SEED_COUNT; seed += 401) {
      expect(isListedAsWinnable(seed), String(seed)).toBe(isProvenWinnable(seed, MAX_POSITIONS))
    }
  }, 60_000)
})

describe('randomWinnableSeed', () => {
  it('only picks from the list, from its first seeds to its last', () => {
    const picked = Array.from({ length: 5000 }, randomWinnableSeed)

    expect(picked.every(isListedAsWinnable)).toBe(true)
    expect(new Set(picked).size).toBeGreaterThan(3500)
    expect(Math.min(...picked)).toBeLessThan(FIRST_SEED + SEED_COUNT * 0.02)
    expect(Math.max(...picked)).toBeGreaterThan(FIRST_SEED + SEED_COUNT * 0.98)
  })

  it('goes on to another seed when one is not in the list', () => {
    const missing = Array.from({ length: SEED_COUNT }, (_, index) => FIRST_SEED + index).find(
      (seed) => !isListedAsWinnable(seed),
    )!
    const chance = (seed: number) => (seed - FIRST_SEED + 0.5) / SEED_COUNT
    vi.spyOn(Math, 'random').mockReturnValueOnce(chance(missing)).mockReturnValueOnce(chance(listed[7]))

    expect(randomWinnableSeed()).toBe(listed[7])
  })
})
