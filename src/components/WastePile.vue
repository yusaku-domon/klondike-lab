<script setup lang="ts">
import { computed } from 'vue'
import type { Card } from '../domain/cards'
import type { CardDesign } from '../persistence/settingsStorage'
import PlayingCard from './PlayingCard.vue'

const props = withDefaults(
  defineProps<{ waste: Card[]; selected: boolean; cardDesign?: CardDesign }>(),
  { cardDesign: 'classic' },
)
defineEmits<{ click: []; dragstart: [event: PointerEvent] }>()

const topCard = computed<Card | null>(() => props.waste[props.waste.length - 1] ?? null)
</script>

<template>
  <PlayingCard
    v-if="topCard"
    :card="topCard"
    :selected="selected"
    :card-design="cardDesign"
    interactive
    ghost
    @select="$emit('click')"
    @pointerdown="$emit('dragstart', $event)"
  />
  <button
    v-else
    type="button"
    class="empty-slot"
    data-testid="waste-empty"
    aria-label="Waste pile is empty"
    @click="$emit('click')"
  />
</template>
