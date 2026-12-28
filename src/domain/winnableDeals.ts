import type { DrawCount } from './deal'
import type { ShuffleSeed } from './shuffle'
import { WINNABLE_DEALS_DRAW_3 } from './winnableDealsDraw3'
import { WINNABLE_DEALS } from './winnableDealsList'

/** One list for each number of cards turned over at a time: a deal that can be
 * won one way is often lost the other way. */
const LISTS: Record<DrawCount, string> = { 1: WINNABLE_DEALS, 3: WINNABLE_DEALS_DRAW_3 }

/** Away from the daily deals, so that none of them turns up before its day. */
export const FIRST_SEED: Record<DrawCount, number> = { 1: 2_000_000, 3: 2_100_000 }
/** How many seeds from there on scripts/findWinnableDeals.ts has tried. */
export const SEED_COUNT = 20_000
/** Each character of the list tells about this many seeds. */
export const SEEDS_PER_CHARACTER = 4
/** How hard the script looks for a way to win. The deals that only a longer
 * search can solve are missing from the list, so a short one would leave
 * mostly easy deals. */
export const MAX_POSITIONS = 100_000

/** Whether the seed is in the list: a way to win it has been found. */
export function isListedAsWinnable(seed: ShuffleSeed, drawCount: DrawCount): boolean {
  const index = seed - FIRST_SEED[drawCount]
  const character = LISTS[drawCount][Math.floor(index / SEEDS_PER_CHARACTER)]
  if (character === undefined) return false
  return ((parseInt(character, 16) >> (index % SEEDS_PER_CHARACTER)) & 1) === 1
}

/** One of about 16,000 deals (14,500 for three cards at a time), each as likely
 * as the others. */
export function randomWinnableSeed(drawCount: DrawCount): ShuffleSeed {
  for (;;) {
    const seed = FIRST_SEED[drawCount] + Math.floor(Math.random() * SEED_COUNT)
    if (isListedAsWinnable(seed, drawCount)) return seed
  }
}
