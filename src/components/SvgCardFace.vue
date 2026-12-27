<script setup lang="ts">
import { computed } from 'vue'
import { cardImageUrl, type ImageDeck } from '../cardImages'
import type { Card } from '../domain/cards'

const props = defineProps<{
  /** Which vendored SVG deck to render from — the designs without images
   * never reach this component (see PlayingCard.vue). */
  deck: ImageDeck
  card: Card
}>()

defineEmits<{ unavailable: [] }>()

const src = computed(() => cardImageUrl(props.deck, props.card))
</script>

<template>
  <img :src="src" alt="" class="card-face-image" draggable="false" @error="$emit('unavailable')" />
</template>

<style scoped>
.card-face-image {
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: inherit;
}
</style>
