import { writeFileSync } from 'node:fs'
import type { DrawCount } from '../src/domain/deal'
import { FIRST_SEED, MAX_POSITIONS, SEED_COUNT, SEEDS_PER_CHARACTER } from '../src/domain/winnableDeals'
import { isProvenWinnable } from './solver'

// Writes src/domain/winnableDealsList.ts: run it with `npm run winnable-deals`,
// about 40 minutes. `npm run winnable-deals -- 3` writes winnableDealsDraw3.ts,
// for turning over three cards at a time. Only needed again if the shuffle or
// the rules change.

const drawCount: DrawCount = process.argv[2] === '3' ? 3 : 1

function characterFor(firstSeed: number): string {
  let bits = 0
  for (let i = 0; i < SEEDS_PER_CHARACTER; i++) {
    if (isProvenWinnable(firstSeed + i, MAX_POSITIONS, drawCount)) bits |= 1 << i
  }
  return bits.toString(16)
}

const list = Array.from({ length: SEED_COUNT / SEEDS_PER_CHARACTER }, (_, index) =>
  characterFor(FIRST_SEED[drawCount] + index * SEEDS_PER_CHARACTER),
).join('')

const description =
  drawCount === 1
    ? `/** A bit for each seed from FIRST_SEED on, four to a character with the first
 * one lowest: whether the deal has been shown to be winnable. */`
    : '/** Like WINNABLE_DEALS, for turning over three cards at a time. */'

const file = drawCount === 1 ? 'winnableDealsList' : 'winnableDealsDraw3'
writeFileSync(
  `src/domain/${file}.ts`,
  `// Made by scripts/findWinnableDeals.ts. Don't edit: it would offer deals that
// may be impossible to win.

${description}
export const WINNABLE_DEALS${drawCount === 1 ? '' : '_DRAW_3'} =
${list.match(/.{1,100}/g)!.map((line) => `  '${line}'`).join(' +\n')}
`,
)
