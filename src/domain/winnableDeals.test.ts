import { afterEach, describe, expect, it, vi } from 'vitest'
import { isProvenWinnable } from '../../scripts/solver'
import { dailySeed } from './dailyDeal'
import { DRAW_COUNTS, type DrawCount } from './deal'
import {
  FIRST_SEED,
  isListedAsWinnable,
  MAX_POSITIONS,
  randomWinnableSeed,
  SEED_COUNT,
  SEEDS_PER_CHARACTER,
} from './winnableDeals'
import { WINNABLE_DEALS_DRAW_3 } from './winnableDealsDraw3'
import { WINNABLE_DEALS } from './winnableDealsList'

afterEach(() => vi.restoreAllMocks())

const triedFor = (drawCount: DrawCount) => Array.from({ length: SEED_COUNT }, (_, index) => FIRST_SEED[drawCount] + index)
const listedFor = (drawCount: DrawCount) => triedFor(drawCount).filter((seed) => isListedAsWinnable(seed, drawCount))

describe.each(DRAW_COUNTS)('the list of winnable deals, drawing %i', (drawCount) => {
  const firstSeed = FIRST_SEED[drawCount]

  it('covers every seed that was tried, and most of them', () => {
    const list = drawCount === 1 ? WINNABLE_DEALS : WINNABLE_DEALS_DRAW_3
    expect(list).toMatch(/^[0-9a-f]+$/)
    expect(list).toHaveLength(SEED_COUNT / SEEDS_PER_CHARACTER)
    // So many of the deals can be shown to be winnable; a list of nearly all
    // or few of them would have gone wrong.
    expect(listedFor(drawCount).length / SEED_COUNT).toBeCloseTo(drawCount === 1 ? 0.8 : 0.73, 1.7)
  })

  it('has nothing outside of the seeds that were tried', () => {
    for (const seed of [0, firstSeed - 1, firstSeed + SEED_COUNT, 0xffffffff]) {
      expect(isListedAsWinnable(seed, drawCount), String(seed)).toBe(false)
    }
  })

  it('has no daily deal, which would turn up before its day', () => {
    const start = Date.UTC(2026, 11, 28)
    for (let after = 0; after < 3650; after++) {
      const seed = dailySeed(new Date(start + after * 86_400_000).toISOString().slice(0, 10))
      expect(isListedAsWinnable(seed, drawCount), String(seed)).toBe(false)
    }
  })

  // findWinnableDeals.ts has tried them all; this notices a change of the
  // rules or the shuffle, which would need a new list.
  it('tells the deals that can be won from those that no way was found for', () => {
    for (let seed = firstSeed; seed < firstSeed + SEED_COUNT; seed += 401) {
      expect(isListedAsWinnable(seed, drawCount), String(seed)).toBe(isProvenWinnable(seed, MAX_POSITIONS, drawCount))
    }
  }, 60_000)
})

describe.each(DRAW_COUNTS)('randomWinnableSeed, drawing %i', (drawCount) => {
  const firstSeed = FIRST_SEED[drawCount]

  it('only picks from the list, from its first seeds to its last', () => {
    const picked = Array.from({ length: 5000 }, () => randomWinnableSeed(drawCount))

    expect(picked.every((seed) => isListedAsWinnable(seed, drawCount))).toBe(true)
    expect(new Set(picked).size).toBeGreaterThan(3500)
    expect(Math.min(...picked)).toBeLessThan(firstSeed + SEED_COUNT * 0.02)
    expect(Math.max(...picked)).toBeGreaterThan(firstSeed + SEED_COUNT * 0.98)
  })

  it('goes on to another seed when one is not in the list', () => {
    const missing = triedFor(drawCount).find((seed) => !isListedAsWinnable(seed, drawCount))!
    const listed = listedFor(drawCount)[7]!
    const chance = (seed: number) => (seed - firstSeed + 0.5) / SEED_COUNT
    vi.spyOn(Math, 'random').mockReturnValueOnce(chance(missing)).mockReturnValueOnce(chance(listed))

    expect(randomWinnableSeed(drawCount)).toBe(listed)
  })
})
