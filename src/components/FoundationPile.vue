<script setup lang="ts">
import { computed } from 'vue'
import { SUIT_NAMES, type Card, type Suit } from '../domain/cards'
import type { CardDesign } from '../persistence/settingsStorage'
import type { HighlightLevel } from './boardLayout'
import PlayingCard from './PlayingCard.vue'
import SuitIcon from './SuitIcon.vue'

const props = withDefaults(
  defineProps<{
    suit: Suit
    pile: Card[]
    selected: boolean
    /** Move-navigation hint level for this foundation's empty-slot frame —
     * the caller only ever passes non-'none' here while the pile is empty;
     * once it holds a card, the receiving (top) card is highlighted
     * directly on CardAnimationLayer instead (the ghost card here is
     * invisible, so highlighting it wouldn't be seen). */
    highlight?: HighlightLevel
    /** Its cards aren't there yet, or not any more: see isVacant in GameBoard. */
    vacant?: boolean
    cardDesign?: CardDesign
  }>(),
  { highlight: 'none', cardDesign: 'classic' },
)
defineEmits<{ click: []; dragstart: [event: PointerEvent] }>()

const topCard = computed<Card | null>(() => props.pile[props.pile.length - 1] ?? null)
const highlightClass = computed(() => (props.highlight !== 'none' ? `nav-${props.highlight}` : undefined))
</script>

<template>
  <template v-if="topCard">
    <div v-if="vacant" class="empty-slot occupied" aria-hidden="true">
      <SuitIcon class="suit" :suit="suit" />
    </div>
    <PlayingCard
      :card="topCard"
      :selected="selected"
      :card-design="cardDesign"
      interactive
      ghost
      @select="$emit('click')"
      @pointerdown="$emit('dragstart', $event)"
    />
  </template>
  <button
    v-else
    type="button"
    class="empty-slot"
    :class="highlightClass"
    :data-testid="`foundation-empty-${suit}`"
    :aria-label="`${SUIT_NAMES[suit]} foundation is empty`"
    @click="$emit('click')"
  >
    <SuitIcon class="suit" :suit="suit" />
  </button>
</template>

<style scoped>
.suit {
  width: calc(var(--card-width) * 0.36);
  height: calc(var(--card-width) * 0.36);
}
</style>
