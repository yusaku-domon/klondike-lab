<script setup lang="ts">
import { computed } from 'vue'
import { cardName, type Card } from '../domain/cards'
import type { CardDesign } from '../persistence/settingsStorage'
import PlayingCard from './PlayingCard.vue'

const props = withDefaults(
  defineProps<{
    waste: Card[]
    selected: boolean
    /** How many cards lie side by side, and how far that puts the top one from
     * the slot: see wasteOffsets in boardLayout.ts. */
    fanSize?: number
    offset?: number
    /** Its cards aren't there yet, or not any more: see isVacant in GameBoard. */
    vacant?: boolean
    cardDesign?: CardDesign
  }>(),
  { fanSize: 1, offset: 0, cardDesign: 'classic' },
)
defineEmits<{ click: []; dragstart: [event: PointerEvent] }>()

const topCard = computed<Card | null>(() => props.waste[props.waste.length - 1] ?? null)
/** Only the top card can be played, but the others beside it can be seen. */
const besideIt = computed(() => props.waste.slice(-props.fanSize, -1).reverse().map(cardName).join(', '))
</script>

<template>
  <template v-if="topCard">
    <div v-if="vacant" class="empty-slot occupied" aria-hidden="true" />
    <PlayingCard
      :card="topCard"
      :selected="selected"
      :card-design="cardDesign"
      interactive
      ghost
      :style="offset ? { translate: `calc(var(--card-width) * ${offset})` } : undefined"
      @select="$emit('click')"
      @pointerdown="$emit('dragstart', $event)"
    />
  </template>
  <button
    v-else
    type="button"
    class="empty-slot"
    data-testid="waste-empty"
    aria-label="Waste pile is empty"
    @click="$emit('click')"
  />
  <span v-if="besideIt" class="visually-hidden">Under it: {{ besideIt }}</span>
</template>
