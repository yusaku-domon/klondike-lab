<script setup lang="ts">
import { computed } from 'vue'
import type { Card } from '../domain/cards'
import type { CardDesign } from '../persistence/settingsStorage'
import { stackOffsets, type HighlightLevel } from './boardLayout'
import PlayingCard from './PlayingCard.vue'

const props = withDefaults(
  defineProps<{
    column: Card[]
    columnIndex: number
    selectedFromIndex: number | null
    /** Top of each card, in card heights — see stackOffsets(). */
    offsets?: readonly number[]
    /** Move-navigation hint level for this column's empty-slot frame — the
     * caller only ever passes non-'none' here while the column is empty;
     * once it holds cards, the receiving (top) card is highlighted
     * directly on CardAnimationLayer instead, so the whole column no
     * longer lights up as a destination. */
    highlight?: HighlightLevel
    /** Its cards aren't there yet, or not any more: see isVacant in GameBoard. */
    vacant?: boolean
    cardDesign?: CardDesign
  }>(),
  { highlight: 'none', cardDesign: 'classic' },
)

const emit = defineEmits<{
  select: [cardIndex: number | null]
  dragstart: [cardIndex: number, event: PointerEvent]
}>()

const tops = computed(() => props.offsets ?? stackOffsets(props.column, Infinity))

// The cards are positioned absolutely and so add no height of their own.
// Without this the board can't tell how far down they reach: its bottom
// padding (which keeps them clear of the mobile play bar) wouldn't apply,
// and it wouldn't scroll far enough to show the last one.
const height = computed(() => (tops.value.at(-1) ?? 0) + 1)

function isSelected(index: number): boolean {
  return props.selectedFromIndex !== null && index >= props.selectedFromIndex
}
</script>

<template>
  <div
    class="tableau-column"
    :class="highlight !== 'none' ? `nav-${highlight}` : undefined"
    :style="{ minHeight: `calc(var(--card-height) * ${height})` }"
    role="group"
    :aria-label="`Tableau column ${columnIndex + 1}`"
  >
    <button
      v-if="column.length === 0"
      type="button"
      class="empty-slot"
      :data-testid="`tableau-empty-${columnIndex}`"
      :aria-label="`Empty tableau column (column ${columnIndex + 1})`"
      @click="emit('select', null)"
    />
    <div v-else-if="vacant" class="empty-slot occupied" aria-hidden="true" />
    <div
      v-for="(card, index) in column"
      :key="card.id"
      class="card-slot"
      :style="{ top: `calc(var(--card-height) * ${tops[index]})` }"
    >
      <PlayingCard
        :card="card"
        :selected="isSelected(index)"
        :interactive="card.faceUp"
        :card-design="cardDesign"
        ghost
        @select="emit('select', index)"
        @pointerdown="(event: PointerEvent) => emit('dragstart', index, event)"
      />
    </div>
  </div>
</template>

<style scoped>
.tableau-column {
  position: relative;
  width: var(--card-width);
}

.card-slot {
  position: absolute;
  left: 0;
}
</style>
