<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getCardColor, SUIT_NAMES, SUIT_SYMBOLS, type Card } from '../domain/cards'
import type { CardDesign } from '../persistence/settingsStorage'
import SvgCardFace from './SvgCardFace.vue'

const props = withDefaults(
  defineProps<{
    card: Card
    selected?: boolean
    /** Draws the keyboard focus ring — see CardAnimationLayer.vue. */
    focused?: boolean
    interactive?: boolean
    /**
     * Renders fully transparent while keeping size, hit-testing, and ARIA
     * semantics intact. Used for the real interactive card underneath the
     * decorative CardAnimationLayer, which shows the actual moving visual.
     */
    ghost?: boolean
    /**
     * Purely visual copy (used by CardAnimationLayer): skips data-testid so
     * it never collides with the real interactive element's, on top of
     * living inside an aria-hidden layer.
     */
    decorative?: boolean
    /** Which face artwork to render — passed down from GameBoard (which
     * reads the settings store) rather than read from the store directly
     * here, so this component stays a pure, store-free presentational
     * piece usable from any context (including tests that never set up
     * Pinia at all). */
    cardDesign?: CardDesign
  }>(),
  { selected: false, focused: false, interactive: false, ghost: false, decorative: false, cardDesign: 'classic' },
)

defineEmits<{ select: [] }>()

const RANK_LABELS: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }

const rankLabel = computed(() => RANK_LABELS[props.card.rank] ?? String(props.card.rank))
const suitSymbol = computed(() => SUIT_SYMBOLS[props.card.suit])
const colorClass = computed(() => (getCardColor(props.card.suit) === 'red' ? 'red' : 'black'))

// An image that isn't stored can't load offline. The browser's broken-image
// icon would leave the player guessing which card it is, so draw that card
// the classic way until there is another image to try.
const imageUnavailable = ref(false)
watch(
  () => [props.cardDesign, props.card.id, props.card.faceUp],
  () => {
    imageUnavailable.value = false
  },
)
const imageDeck = computed(() =>
  props.cardDesign === 'classic' || imageUnavailable.value ? null : props.cardDesign,
)

const ariaLabel = computed(() => {
  if (!props.card.faceUp) return 'Face-down card'
  const base = `${rankLabel.value} of ${SUIT_NAMES[props.card.suit]}`
  return props.selected ? `${base}, selected` : base
})
</script>

<template>
  <component
    :is="interactive ? 'button' : 'div'"
    :type="interactive ? 'button' : undefined"
    class="playing-card"
    :class="[
      card.faceUp ? colorClass : 'face-down',
      { selected, focused, interactive, ghost, 'image-backed': imageDeck !== null },
    ]"
    :data-testid="decorative ? undefined : `card-${card.id}`"
    :aria-pressed="interactive ? selected : undefined"
    :aria-label="ariaLabel"
    @click="interactive && $emit('select')"
  >
    <template v-if="imageDeck === null">
      <template v-if="card.faceUp">
        <span class="corner top" aria-hidden="true">{{ rankLabel }}{{ suitSymbol }}</span>
        <span class="suit-symbol-large" aria-hidden="true">{{ suitSymbol }}</span>
        <span class="corner bottom" aria-hidden="true">{{ rankLabel }}{{ suitSymbol }}</span>
      </template>
    </template>

    <SvgCardFace v-else :deck="imageDeck" :card="card" @unavailable="imageUnavailable = true" />
  </component>
</template>

<style scoped>
.playing-card {
  width: var(--card-width);
  height: var(--card-height);
  border-radius: 0.4rem;
  border: 1px solid var(--color-card-border);
  background: var(--color-text-on-dark);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 0.25rem;
  font-family: Georgia, serif;
  box-sizing: border-box;
  position: relative;
  margin: 0;
}

.playing-card.face-down {
  background: var(--card-back-pattern);
}

.playing-card.image-backed {
  border: none;
  background: transparent;
  padding: 0;
}

.playing-card.red {
  color: var(--color-suit-red);
}

.playing-card.black {
  color: var(--color-suit-black);
}

.playing-card.interactive {
  cursor: pointer;
  /* Without these, a touch-drag gesture on a card fights the browser's own
     scroll/text-selection handling instead of reaching our pointermove
     handler cleanly. */
  touch-action: none;
  user-select: none;
}

.playing-card.selected {
  outline: 3px solid var(--color-selected);
  outline-offset: 2px;
  transform: translateY(-6px);
}

/* Inside the card's edge, unlike .selected's outline and the
   move-navigation glow (both outside it): all three can apply to one card
   at once and stay distinguishable, and a neighboring card can't cover it. */
.playing-card.focused::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 3px solid var(--color-focus);
  border-radius: 0.3rem;
}

.playing-card.ghost {
  opacity: 0;
}

.corner {
  /* 1rem at the 4.5rem desktop --card-width (see style.css) — proportional
     so text keeps the same relative size as the card shrinks on narrow
     viewports instead of overflowing a smaller box. */
  font-size: calc(var(--card-width) * 2 / 9);
  line-height: 1;
  font-weight: bold;
}

.corner.bottom {
  align-self: flex-end;
  transform: rotate(180deg);
}

.suit-symbol-large {
  /* 1.8rem at the 4.5rem desktop --card-width — see .corner above. */
  font-size: calc(var(--card-width) * 2 / 5);
  text-align: center;
}
</style>
