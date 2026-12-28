<script setup lang="ts">
// Points at a card, several on top of each other, or an empty place. Lies
// over the cards, in whatever is positioned around it. PracticeView.vue puts
// a label inside.
export interface Box {
  left: number
  top: number
  width: number
  height: number
}
defineProps<{
  box: Box
  /** Close around the card, where another one may be marked right beside it. */
  slim?: boolean
}>()
</script>

<template>
  <div
    class="ring"
    :class="{ 'ring--slim': slim }"
    :style="{ left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` }"
    aria-hidden="true"
  >
    <slot />
  </div>
</template>

<style scoped>
.ring {
  position: absolute;
  z-index: var(--z-card-layer);
  margin: -5px;
  padding: 5px;
  pointer-events: none;
}

/* White, unlike the board's own marks: yellow for a selected card and mint
   for where it can go. Dark around it, to stand out from the cards. */
.ring::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: calc(var(--card-radius) + 5px);
  box-shadow:
    0 0 0 4px #fff,
    0 0 0 7px rgba(3, 24, 18, 0.55),
    0 0 18px 8px rgba(255, 255, 255, 0.35);
  animation: ring-pulse 0.9s ease-in-out infinite alternate;
}

/* On a phone, there are only 4px between two columns. */
.ring--slim {
  margin: 0;
  padding: 0;
}

.ring--slim::before {
  border-radius: var(--card-radius);
  box-shadow:
    0 0 0 1.5px rgba(3, 24, 18, 0.8),
    0 0 0 4.5px #fff,
    0 0 0 6px rgba(3, 24, 18, 0.55),
    0 0 14px 6px rgba(255, 255, 255, 0.35);
}

@keyframes ring-pulse {
  from {
    opacity: 0.45;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ring::before {
    animation: none;
  }
}
</style>
