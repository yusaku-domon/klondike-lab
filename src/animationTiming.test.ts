import { describe, expect, it } from 'vitest'
import {
  AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS,
  CARD_MOVE_ANIMATION_MS,
  RECYCLE_STAGGER_MS,
  stepAnimationMs,
} from './animationTiming'
import { createCard, RANKS } from './domain/cards'
import { clickStock } from './domain/moves'
import { emptyState } from './testFixtures'

const wasteOf = (count: number) =>
  emptyState({ waste: RANKS.slice(0, count).map((rank) => createCard('clubs', rank, true)) })

describe('stepAnimationMs', () => {
  it('gives every ordinary step the same time', () => {
    const start = emptyState({ stock: [createCard('clubs', 1, false)] })
    const drawn = clickStock(start)
    expect(stepAnimationMs(start, drawn, false)).toBe(CARD_MOVE_ANIMATION_MS)
    // Undoing the draw also makes the stock longer.
    expect(stepAnimationMs(drawn, start, false)).toBe(CARD_MOVE_ANIMATION_MS)
  })

  it('gives putting the waste back more time the more cards there are', () => {
    const time = (count: number) => stepAnimationMs(wasteOf(count), clickStock(wasteOf(count)), false)
    expect(time(1)).toBe(CARD_MOVE_ANIMATION_MS)
    expect(time(2)).toBe(CARD_MOVE_ANIMATION_MS + RECYCLE_STAGGER_MS)
    expect(time(13)).toBe(CARD_MOVE_ANIMATION_MS + 12 * RECYCLE_STAGGER_MS)
  })

  it('keeps the pace of auto-complete whatever the step', () => {
    expect(stepAnimationMs(wasteOf(13), clickStock(wasteOf(13)), true)).toBe(
      AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS,
    )
  })
})
