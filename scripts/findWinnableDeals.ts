import { FIRST_SEED, MAX_POSITIONS, SEED_COUNT, SEEDS_PER_CHARACTER } from '../src/domain/winnableDeals'
import { isProvenWinnable } from './solver'

// Prints src/domain/winnableDealsList.ts: run it with `npm run winnable-deals`,
// about 40 minutes. Only needed again if the shuffle or the rules change.

function characterFor(firstSeed: number): string {
  let bits = 0
  for (let i = 0; i < SEEDS_PER_CHARACTER; i++) {
    if (isProvenWinnable(firstSeed + i, MAX_POSITIONS)) bits |= 1 << i
  }
  return bits.toString(16)
}

const list = Array.from({ length: SEED_COUNT / SEEDS_PER_CHARACTER }, (_, index) =>
  characterFor(FIRST_SEED + index * SEEDS_PER_CHARACTER),
).join('')

console.log(`// Made by scripts/findWinnableDeals.ts. Don't edit: it would offer deals that
// may be impossible to win.

/** A bit for each seed from FIRST_SEED on, four to a character with the first
 * one lowest: whether the deal has been shown to be winnable. */
export const WINNABLE_DEALS =
${list.match(/.{1,100}/g)!.map((line) => `  '${line}'`).join(' +\n')}`)
