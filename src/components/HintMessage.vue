<script setup lang="ts">
import { computed } from 'vue'
import { cardName, SUIT_NAMES } from '../domain/cards'
import type { GameState } from '../domain/deal'
import type { Hint } from '../domain/hint'
import { getMovingCards, type MoveCommand } from '../domain/moves'

const props = defineProps<{ state: GameState; hint: Hint | null; isFinding: boolean }>()

/** What the rings show, for whoever can't see them. */
function describe({ from, to }: MoveCommand): string {
  const card = getMovingCards(props.state, from)?.[0]
  if (!card) return ''
  if (to.type === 'foundation') return `Move ${cardName(card)} to the ${SUIT_NAMES[to.suit]} foundation`
  const top = props.state.tableau[to.column]!.at(-1)
  return `Move ${cardName(card)} to ${top ? cardName(top) : `empty column ${to.column + 1}`}`
}

const text = computed(() => {
  const { hint } = props
  switch (hint?.type) {
    case undefined:
      return ''
    case 'move':
      return describe(hint.command)
    case 'stock':
      return props.state.stock.length > 0 ? 'Turn over the deck' : 'Turn the deck back over'
    case 'undo':
      return `Undo ${hint.count === 1 ? '1 move' : `${hint.count} moves`} to find a way to win`
    case 'none':
      return 'No sure way found from here'
  }
})
const isShown = computed(() => props.hint?.type === 'undo' || props.hint?.type === 'none')
</script>

<template>
  <!-- Always there: a screen reader only reads what changes inside. -->
  <div class="hint-message" role="status">
    <p v-if="isFinding" class="bubble bubble--finding glass glass--deep">Looking for a move…</p>
    <p v-else-if="text" :class="isShown ? 'bubble glass glass--deep' : 'visually-hidden'">{{ text }}</p>
  </div>
</template>

<style scoped>
.hint-message {
  position: fixed;
  z-index: var(--z-card-layer);
  right: calc(1rem + var(--safe-right));
  bottom: calc(var(--dock-clearance) - var(--dock-offset) + var(--auto-finish-gap));
  left: calc(1rem + var(--safe-left));
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.bubble {
  margin: 0;
  padding: 0.75rem 1.25rem;
  border-radius: 1.5rem;
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.3;
  text-align: center;
  text-wrap: balance;
}

/* Mostly it is done before anyone could read this. */
.bubble--finding {
  animation: appear 0.2s 0.4s backwards;
}

@keyframes appear {
  from {
    opacity: 0;
  }
}

/* The dock stands beside the board: see style.css. */
@media (min-width: 601px) and (max-height: 600px) {
  .hint-message {
    bottom: calc(0.75rem + var(--safe-bottom));
  }
}
</style>
