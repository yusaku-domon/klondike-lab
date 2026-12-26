import type { GameState } from './domain/deal'
import { recycledCardCount } from './domain/moves'

// Single source of truth for the card-move animation duration, shared by
// CardAnimationLayer's CSS transition and the store's input-lock timeout.
// Keeping these in one place avoids the two drifting out of sync.
export const CARD_MOVE_ANIMATION_MS = 280

// Same idea, but only for "Auto Complete" cascade steps: 1.5x the normal
// pace. Kept as its own constant (not a derived multiplier applied at the
// call sites) so CardAnimationLayer's CSS transition and the store's
// per-step cascade timeout can share this one value the same way the pair
// above does — a manual move never reads this constant.
export const AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS = Math.round(CARD_MOVE_ANIMATION_MS / 1.5)

// Putting the waste back sends the cards off one after another, this far
// apart, so that a small pile is back sooner than a big one: 0.28s for one
// card, just under 0.56s for all 24.
export const RECYCLE_STAGGER_MS = 12

/** From the start of a step until its last card has landed. Auto-complete
 * keeps its pace, so there the cards of a pile go back together. */
export function stepAnimationMs(
  previous: GameState,
  next: GameState,
  isAutoCompleting: boolean,
): number {
  if (isAutoCompleting) return AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS
  const following = Math.max(0, recycledCardCount(previous, next) - 1)
  return CARD_MOVE_ANIMATION_MS + following * RECYCLE_STAGGER_MS
}
