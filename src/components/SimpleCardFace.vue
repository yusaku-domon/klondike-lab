<script lang="ts">
import type { Suit } from '../domain/cards'

// Typed, unlike SuitIcon.vue's: the font with these marks is bundled (see
// 'Card Marks' in style.css), so they look the same on every device.
const MARKS: Record<Suit, string> = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' }
</script>

<script setup lang="ts">
defineProps<{ rankLabel: string; suit: Suit; halfCovered?: boolean }>()
</script>

<template>
  <!-- Rank and suit both in the top edge: that strip is all that shows of a
       card with others on top of it, 18.5 high in a fully closed-up column
       (MIN_FACE_UP_GAP in boardLayout.ts). -->
  <svg class="simple-face" viewBox="0 0 52 75.11" aria-hidden="true" focusable="false">
    <text class="rank" x="5.5" y="18">{{ rankLabel }}</text>
    <text class="mark-small" x="47" y="17.5">{{ MARKS[suit] }}</text>
    <text v-if="halfCovered" class="mark-below" x="5.5" y="31">{{ MARKS[suit] }}</text>
    <text class="mark-large" x="26" y="61">{{ MARKS[suit] }}</text>
  </svg>
</template>

<style scoped>
.simple-face {
  display: block;
  width: 100%;
  height: 100%;
  fill: currentColor;
  font-family: 'Card Marks', sans-serif;
  font-weight: 700;
}

.rank {
  font-size: 19px;
  letter-spacing: -0.04em;
}

.mark-small {
  font-size: 16px;
  text-anchor: end;
}

.mark-below {
  font-size: 13px;
}

.mark-large {
  font-size: 34px;
  text-anchor: middle;
}
</style>
