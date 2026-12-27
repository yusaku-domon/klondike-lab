import { candidateSeed, SEEDS_PER_DAY } from '../src/domain/dailyDeal'
import { isProvenWinnable } from './solver'

// Prints src/domain/dailyDealOffsets.ts: run it with `npm run daily-deals`,
// about a minute. Only needed again if the shuffle or the rules change, and
// then every daily deal changes with them.

const DAYS = 3650

function firstWinnable(index: number): string {
  for (let offset = 0; offset < SEEDS_PER_DAY; offset++) {
    if (isProvenWinnable(candidateSeed(index, offset))) return offset.toString(SEEDS_PER_DAY)
  }
  throw new Error(`No winnable deal found for number ${index}`)
}

const offsets = Array.from({ length: DAYS }, (_, index) => firstWinnable(index)).join('')

console.log(`// Made by scripts/findDailyDeals.ts. Don't edit: another character is another
// deal, which may be impossible to win.

/** Ten years of daily deals, a character for each: which of its seeds is the
 * first that has been shown to be winnable. */
export const DAILY_DEAL_OFFSETS =
${offsets.match(/.{1,100}/g)!.map((line) => `  '${line}'`).join(' +\n')}`)
