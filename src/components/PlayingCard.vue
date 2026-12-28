<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cardName, getCardColor, rankLabel as labelOf, type Card } from '../domain/cards'
import type { CardBack, CardDesign, SpatzBack } from '../persistence/settingsStorage'
import SimpleCardFace from './SimpleCardFace.vue'
import SuitIcon from './SuitIcon.vue'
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
    /** Another card covers the right half, and with it the suit: shows that
     * below the rank as well. Saul Spatz always has it there. */
    halfCovered?: boolean
    /** Which face artwork to render — passed down from GameBoard (which
     * reads the settings store) rather than read from the store directly
     * here, so this component stays a pure, store-free presentational
     * piece usable from any context (including tests that never set up
     * Pinia at all). */
    cardDesign?: CardDesign
    /** The pattern of the back, passed down for the same reason: the first
     * for Simple and Classic, the second for Saul Spatz. */
    cardBack?: CardBack
    spatzBack?: SpatzBack
  }>(),
  {
    selected: false,
    focused: false,
    interactive: false,
    ghost: false,
    decorative: false,
    halfCovered: false,
    cardDesign: 'classic',
    cardBack: 'dotted-lattice',
    spatzBack: 'blue-lattice',
  },
)

defineEmits<{ select: [] }>()

const rankLabel = computed(() => labelOf(props.card.rank))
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
  props.cardDesign === 'saulspatz' && props.card.faceUp && !imageUnavailable.value ? props.cardDesign : null,
)

const hasSpatzBack = computed(() => props.cardDesign === 'saulspatz' && !props.card.faceUp)
const backClass = computed(() => `back-${hasSpatzBack.value ? props.spatzBack : props.cardBack}`)

const ariaLabel = computed(() => {
  if (!props.card.faceUp) return 'Face-down card'
  const base = cardName(props.card)
  return props.selected ? `${base}, selected` : base
})
</script>

<template>
  <component
    :is="interactive ? 'button' : 'div'"
    :type="interactive ? 'button' : undefined"
    class="playing-card"
    :class="[
      card.faceUp ? colorClass : ['face-down', backClass],
      `design-${cardDesign}`,
      { selected, focused, interactive, ghost, 'image-backed': imageDeck !== null || hasSpatzBack },
    ]"
    :data-testid="decorative ? undefined : `card-${card.id}`"
    :aria-pressed="interactive ? selected : undefined"
    :aria-label="ariaLabel"
    @click="interactive && $emit('select')"
  >
    <template v-if="imageDeck === null">
      <SimpleCardFace
        v-if="card.faceUp && cardDesign === 'simple'"
        :rank-label="rankLabel"
        :suit="card.suit"
        :half-covered="halfCovered"
      />
      <template v-else-if="card.faceUp">
        <!-- Rank and suit both in the top edge: that strip is all that shows
             of a card with others on top of it. -->
        <span class="index" aria-hidden="true">
          <span class="rank">{{ rankLabel }}</span>
          <SuitIcon class="suit-small" :suit="card.suit" />
        </span>
        <SuitIcon v-if="halfCovered" class="suit-small suit-below" :suit="card.suit" />
        <SuitIcon class="suit-large" :suit="card.suit" />
      </template>
    </template>

    <SvgCardFace v-else :deck="imageDeck" :card="card" @unavailable="imageUnavailable = true" />
  </component>
</template>

<style scoped>
.playing-card {
  position: relative;
  box-sizing: border-box;
  display: block;
  width: var(--card-width);
  height: var(--card-height);
  margin: 0;
  padding: 0;
  appearance: none;
  border: none;
  border-radius: var(--card-radius);
  background: #fff;
  box-shadow: var(--card-ring), var(--card-shadow);
  font: inherit;
}

/* A pattern in a tile that scales with the card. Centered, so that it meets
   the left and right edges alike. All of them are light, because up to 45
   backs show at once and the faces have to stand out. */
.playing-card.face-down {
  background:
    var(--back-pattern) center / var(--back-tile) var(--back-repeat, repeat),
    var(--back-color, linear-gradient(150deg, #2f8f73, #17614c));
}

.back-lattice {
  --back-pattern: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M0 0 20 20M20 0 0 20' stroke='%23fff' stroke-opacity='.3' stroke-width='1.6'/%3E%3C/svg%3E");
  --back-tile: calc(var(--card-width) * 0.13) calc(var(--card-width) * 0.13);
}

.back-diamonds {
  --back-pattern: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 28'%3E%3Cpath d='M10 3 16 14 10 25 4 14zM0-11 6 0 0 11-6 0zM20-11 26 0 20 11 14 0zM0 17 6 28 0 39-6 28zM20 17 26 28 20 39 14 28z' fill='%23fff' fill-opacity='.2'/%3E%3C/svg%3E");
  --back-tile: calc(var(--card-width) * 0.15) calc(var(--card-width) * 0.21);
}

/* The lattice again, wider, with a small diamond in each opening. */
.back-dotted-lattice {
  --back-pattern: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M0 0 20 20M20 0 0 20' stroke='%23fff' stroke-opacity='.26' stroke-width='1.3'/%3E%3Cpath d='M10-2.5 12.5 0 10 2.5 7.5 0zM10 17.5 12.5 20 10 22.5 7.5 20zM0 7.5 2.5 10 0 12.5-2.5 10zM20 7.5 22.5 10 20 12.5 17.5 10z' fill='%23fff' fill-opacity='.5'/%3E%3C/svg%3E");
  --back-tile: calc(var(--card-width) * 0.2) calc(var(--card-width) * 0.2);
}

/* Not a small tile like the others: three large ones that fill the inside
   of a wider edge exactly. */
.back-chevrons {
  --back-edge: calc(var(--card-width) * 4 / 52);
  --back-edge-color: #fff;
  --back-color: linear-gradient(#1c7f8c, #1c7f8c);
  --back-pattern: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 44 66' preserveAspectRatio='none'%3E%3Cpath d='M0 22 22 0 44 22M0 44 22 22 44 44M0 66 22 44 44 66' fill='none' stroke='%23fff' stroke-opacity='.55' stroke-width='2'/%3E%3C/svg%3E");
  --back-tile: calc(var(--card-width) - 2 * var(--back-edge)) calc(var(--card-height) - 2 * var(--back-edge));
  --back-repeat: no-repeat;
}

/* The white edge of the back, drawn over the pattern. */
.playing-card.face-down::before {
  content: '';
  position: absolute;
  inset: 0;
  border: var(--back-edge, max(2px, calc(var(--card-width) * 0.045))) solid var(--back-edge-color, #eef5f1);
  border-radius: inherit;
}

/* The backs for Saul Spatz, with the size and the edge of its faces. */
.back-blue-lattice {
  --back-image: url('../assets/card-backs/blue-lattice.svg');
}

.back-blue-rings {
  --back-image: url('../assets/card-backs/blue-rings.svg');
}

.back-blue-stars {
  --back-image: url('../assets/card-backs/blue-stars.svg');
}

/* The artwork brings its own edge, and is a little narrower than the card,
   so a shadow of the full card would show beside it. */
.playing-card.image-backed {
  background: var(--back-image, none) center / contain no-repeat;
  box-shadow: var(--card-ring);
}

.playing-card.image-backed::before {
  content: none;
}

/* A little softer, as this design was drawn with them. */
.design-simple {
  --color-suit-red: #c62f3b;
  --color-suit-black: #17211d;
}

.playing-card.red {
  color: var(--color-suit-red);
}

.playing-card.black {
  color: var(--color-suit-black);
}

.playing-card.interactive {
  cursor: pointer;
  /* Without this, a touch-drag gesture on a card fights the browser's own
     scroll handling instead of reaching our pointermove handler cleanly. */
  touch-action: none;
}

.playing-card.selected {
  outline: 3px solid var(--color-selected);
  transform: translateY(-6px);
}

/* Inside the card's edge, unlike .selected's outline and the
   move-navigation ring (both outside it): all three can apply to one card
   at once and stay distinguishable, and a neighboring card can't cover it. */
.playing-card.focused::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 3px solid var(--color-focus);
  border-radius: inherit;
}

.playing-card.ghost {
  opacity: 0;
}

/* Everything on the face is sized by the card's width, so it keeps its
   proportions on every screen. */
.index {
  position: absolute;
  /* This high up, it still fits in the strip that shows of a card in a
     fully closed-up column (MIN_FACE_UP_GAP in boardLayout.ts). */
  top: calc(var(--card-width) * 0.055);
  right: calc(var(--card-width) * 0.1);
  left: calc(var(--card-width) * 0.1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: calc(var(--card-width) * 0.31);
  font-weight: 700;
  letter-spacing: -0.04em;
  line-height: 1;
}

.suit-small {
  width: calc(var(--card-width) * 0.26);
  height: calc(var(--card-width) * 0.26);
}

.suit-below {
  position: absolute;
  top: calc(var(--card-width) * 0.42);
  left: calc(var(--card-width) * 0.1);
}

.suit-large {
  position: absolute;
  right: calc(var(--card-width) * 0.1);
  bottom: calc(var(--card-width) * 0.1);
  width: calc(var(--card-width) * 0.46);
  height: calc(var(--card-width) * 0.46);
}
</style>
