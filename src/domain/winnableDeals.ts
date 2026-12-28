import type { ShuffleSeed } from './shuffle'
import { WINNABLE_DEALS } from './winnableDealsList'

/** Away from the daily deals, so that none of them turns up before its day. */
export const FIRST_SEED = 2_000_000
/** How many seeds from there on scripts/findWinnableDeals.ts has tried. */
export const SEED_COUNT = 20_000
/** Each character of the list tells about this many seeds. */
export const SEEDS_PER_CHARACTER = 4
/** How hard the script looks for a way to win. The deals that only a longer
 * search can solve are missing from the list, so a short one would leave
 * mostly easy deals. */
export const MAX_POSITIONS = 100_000

/** Whether the seed is in the list: a way to win it has been found. */
export function isListedAsWinnable(seed: ShuffleSeed): boolean {
  const index = seed - FIRST_SEED
  const character = WINNABLE_DEALS[Math.floor(index / SEEDS_PER_CHARACTER)]
  if (character === undefined) return false
  return ((parseInt(character, 16) >> (index % SEEDS_PER_CHARACTER)) & 1) === 1
}

/** One of about 16,000 deals, each as likely as the others. */
export function randomWinnableSeed(): ShuffleSeed {
  for (;;) {
    const seed = FIRST_SEED + Math.floor(Math.random() * SEED_COUNT)
    if (isListedAsWinnable(seed)) return seed
  }
}
