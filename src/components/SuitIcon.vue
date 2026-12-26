<script lang="ts">
import type { Suit } from '../domain/cards'

// Drawn rather than typed as ♥♠♦♣: how those characters look (even whether
// they are colored emoji) depends on the fonts of each device.
const SHAPES: Record<Suit, string> = {
  hearts: 'M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7.5-10 13z',
  diamonds: 'M12 1.5 20 12l-8 10.5L4 12z',
  spades: 'M12 2C6 8 2 11 2 15a4.8 4.8 0 0 0 8.6 2.9L9 22h6l-1.6-4.1A4.8 4.8 0 0 0 22 15c0-4-4-7-10-13z',
  clubs:
    'M12 2a4.6 4.6 0 0 0-4 6.9 4.7 4.7 0 1 0 2.8 7.7L9 22h6l-1.8-5.4A4.7 4.7 0 1 0 16 8.9 4.6 4.6 0 0 0 12 2z',
}
</script>

<script setup lang="ts">
defineProps<{ suit: Suit }>()
</script>

<template>
  <svg :data-suit="suit" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path :d="SHAPES[suit]" />
  </svg>
</template>
