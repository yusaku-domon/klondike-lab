<script setup lang="ts">
import type { Card } from '../domain/cards'
import type { CardDesign } from '../persistence/settingsStorage'
import PlayingCard from './PlayingCard.vue'

// A see-through copy of the cards shows a move. The real ones stay where they
// are, so that nobody takes this for a move already made. Whoever asked for
// less motion doesn't see it.
export interface Route {
  left: number
  top: number
  /** How far the cards go. */
  x: number
  y: number
  /** How far below the first one each card lies. */
  tops: number[]
}
defineProps<{ cards: readonly Card[]; route: Route; times: number; cardDesign: CardDesign }>()
</script>

<template>
  <div
    class="demo"
    :style="{
      left: `${route.left}px`,
      top: `${route.top}px`,
      '--x': `${route.x}px`,
      '--y': `${route.y}px`,
      animationIterationCount: times,
    }"
    aria-hidden="true"
  >
    <PlayingCard
      v-for="(card, index) in cards"
      :key="card.id"
      :card="card"
      :card-design="cardDesign"
      :style="{ top: `${route.tops[index] ?? 0}px` }"
      decorative
    />
  </div>
</template>

<style scoped>
.demo {
  position: absolute;
  z-index: var(--z-card-layer);
  opacity: 0;
  pointer-events: none;
  animation: demo-move 1.9s linear;
}

.demo .playing-card {
  --card-shadow: 0 0 0 0.5px rgba(0, 30, 20, 0.3), 0 8px 18px rgba(0, 25, 17, 0.45);
  position: absolute;
  left: 0;
}

@keyframes demo-move {
  18% {
    opacity: 0.8;
    transform: none;
    animation-timing-function: cubic-bezier(0.45, 0, 0.2, 1);
  }

  66%,
  84% {
    opacity: 0.8;
    transform: translate(var(--x), var(--y));
  }

  100% {
    opacity: 0;
    transform: translate(var(--x), var(--y));
  }
}

@media (prefers-reduced-motion: reduce) {
  .demo {
    display: none;
  }
}
</style>
