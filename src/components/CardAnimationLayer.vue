<script setup lang="ts">
import { computed } from 'vue'
import { createCardId, RANKS, SUITS, type Card } from '../domain/cards'
import type { GameState } from '../domain/deal'
import type { CardBack, CardDesign, SpatzBack } from '../persistence/settingsStorage'
import { wasteFanSize, type CardPosition, type DestinationHighlightLevel } from './boardLayout'
import PlayingCard from './PlayingCard.vue'

const props = withDefaults(
  defineProps<{
    state: GameState
    positions: Map<string, CardPosition>
    selectedCardIds: ReadonlySet<string>
    /** Cards that were asked to move, but have nowhere to go. */
    refusedCardIds?: ReadonlySet<string>
    /** Card whose interactive (invisible) copy has keyboard focus: the ring
     * is drawn here, on the copy the player can actually see. */
    focusedCardId?: string | null
    /** Cards currently mid-move: rendered above the entire rest of the
     * layer so they never dip behind another pile they slide past, while
     * keeping their relative order within the moving group intact. */
    animatingCardIds: ReadonlySet<string>
    /** Move-navigation hint for a card that's a legal drop target — this is
     * the actual visible card the player sees, unlike the invisible ghost
     * copy underneath, so this is where the highlight has to be applied. */
    destinationHighlights: ReadonlyMap<string, DestinationHighlightLevel>
    /** CSS transition duration for every card's transform, in ms. The caller
     * picks CARD_MOVE_ANIMATION_MS or AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS —
     * this layer just renders whatever it's given. */
    animationDurationMs: number
    /** How long after the others a card sets off, in ms, for a pile whose
     * cards leave one after another. */
    animationDelays?: ReadonlyMap<string, number>
    /** Cards currently following a pointer mid-drag: their transform must
     * track the finger 1:1 with no transition lag, unlike every other
     * card's animated move. Positions themselves are still supplied by
     * `positions` — GameBoard.vue overrides those, this only removes the
     * transition for the ones it overrode. */
    draggingCardIds?: ReadonlySet<string>
    cardDesign?: CardDesign
    cardBack?: CardBack
    spatzBack?: SpatzBack
  }>(),
  {
    cardDesign: 'classic',
    cardBack: 'dotted-lattice',
    spatzBack: 'blue-lattice',
    animationDelays: () => new Map(),
    draggingCardIds: () => new Set(),
    refusedCardIds: () => new Set(),
    focusedCardId: null,
  },
)

function destinationHighlightClass(id: string): string | undefined {
  const level = props.destinationHighlights.get(id)
  return level ? `nav-${level}` : undefined
}

// Comfortably above the largest possible in-pile z (a full 52-card
// tableau column tops out at 51), so an animating card/run always wins
// against any stationary pile it might visually cross while sliding.
const ANIMATING_Z_OFFSET = 1000

// Fixed render order (never re-derived from which pile a card is
// currently in) so a card moving piles never reorders its DOM node.
// Reordering nodes and changing `transform` in the same patch is what was
// making the CSS transition silently skip on the 2nd+ move: Vue would
// move the element via insertBefore at the same time its style changed,
// and browsers don't reliably animate a property change that lands in the
// same style recalc as a DOM reinsertion.
const CANONICAL_CARD_ORDER: string[] = SUITS.flatMap((suit) =>
  RANKS.map((rank) => createCardId(suit, rank)),
)

// A pile's cards lie exactly on top of each other, and two dozen shadows on
// the same spot add up to a black smudge. Only the bottom card, which stays
// put, and the top one, which may be about to move, keep theirs, as do the
// cards that lie side by side.
const buriedCardIds = computed<ReadonlySet<string>>(() => {
  const { stock, waste, foundations } = props.state
  const wastePile = waste.slice(0, waste.length - wasteFanSize(props.state) + 1)
  const piles = [stock, wastePile, ...SUITS.map((suit) => foundations[suit])]
  return new Set(piles.flatMap((pile) => pile.slice(1, -1).map((card) => card.id)))
})

/** Those beside the top card of the waste, which covers half of each. */
const halfCoveredIds = computed<ReadonlySet<string>>(
  () => new Set(props.state.waste.slice(-wasteFanSize(props.state), -1).map((card) => card.id)),
)

const cardsById = computed<Map<string, Card>>(() => {
  const map = new Map<string, Card>()
  for (const card of props.state.stock) map.set(card.id, card)
  for (const card of props.state.waste) map.set(card.id, card)
  for (const column of props.state.tableau) {
    for (const card of column) map.set(card.id, card)
  }
  for (const suit of SUITS) {
    for (const card of props.state.foundations[suit]) map.set(card.id, card)
  }
  return map
})
</script>

<template>
  <div class="card-animation-layer" aria-hidden="true">
    <div
      v-for="id in CANONICAL_CARD_ORDER"
      :key="id"
      class="card-wrapper"
      :style="{
        transform: `translate(${positions.get(id)?.x ?? 0}px, ${positions.get(id)?.y ?? 0}px)`,
        zIndex:
          (positions.get(id)?.z ?? 0) + (animatingCardIds.has(id) ? ANIMATING_Z_OFFSET : 0),
        transitionDuration: props.draggingCardIds.has(id) ? '0ms' : `${props.animationDurationMs}ms`,
        transitionDelay: `${props.animationDelays.get(id) ?? 0}ms`,
      }"
    >
      <PlayingCard
        v-if="cardsById.get(id)"
        :card="cardsById.get(id)!"
        :selected="selectedCardIds.has(id)"
        :half-covered="halfCoveredIds.has(id)"
        :focused="focusedCardId === id"
        :class="[destinationHighlightClass(id), { buried: buriedCardIds.has(id), refused: refusedCardIds.has(id) }]"
        :card-design="cardDesign"
        :card-back="cardBack"
        :spatz-back="spatzBack"
        decorative
      />
    </div>
  </div>
</template>

<style scoped>
.card-animation-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  /* A card dragged past the edge mustn't make the board scrollable. */
  overflow: hidden;
  /*
   * Establishes a stacking context so the per-card z-index values below
   * (0..N, based on position within a pile) are contained here and never
   * escape to compete with siblings like .win-banner/.auto-complete-prompt
   * in the parent .game-board — without this, any card past the very
   * bottom of a pile (z-index > 0) would paint above an overlay that only
   * has the default z-index: auto.
   */
  z-index: var(--z-card-layer);
}

.card-wrapper {
  position: absolute;
  top: 0;
  left: 0;
  /* Duration comes from the inline style (animationDurationMs prop) so the
     store's input-lock/cascade timeout can never drift out of sync with it. */
  transition-property: transform;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  will-change: transform;
}

.playing-card.buried {
  --card-shadow: 0 0 #0000;
}

/* `translate` rather than `transform`, which a selected card uses already. */
.playing-card.refused {
  animation: refuse 0.3s;
}

@keyframes refuse {
  25% {
    translate: -4px;
  }
  75% {
    translate: 4px;
  }
}

/* Cards jump straight to their new place. The store's input lock and
   auto-complete pacing still use the same durations, so auto-complete stays
   easy to follow: one card at a time, just without the slide. */
@media (prefers-reduced-motion: reduce) {
  .card-wrapper {
    transition-property: none;
  }

  .playing-card.refused {
    animation: none;
    filter: brightness(0.8);
  }
}
</style>
