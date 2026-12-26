<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ stockCount: number; wasteCount: number }>()
defineEmits<{ click: [] }>()

const ariaLabel = computed(() => {
  if (props.stockCount > 0) return `Stock (${props.stockCount} cards left)`
  if (props.wasteCount > 0) return 'Stock is empty. Click to move the waste pile back to the stock.'
  return 'Stock is empty'
})
</script>

<template>
  <button
    type="button"
    class="stock-pile empty-slot"
    data-testid="stock-pile"
    :aria-label="ariaLabel"
    @click="$emit('click')"
  >
    <!-- The cards themselves are drawn by CardAnimationLayer.vue. -->
    <AppIcon v-if="stockCount === 0 && wasteCount > 0" name="recycle" class="recycle-icon" />
  </button>
</template>

<style scoped>
.recycle-icon {
  width: calc(var(--card-width) * 0.45);
  height: calc(var(--card-width) * 0.45);
  color: var(--color-text-on-dark);
}
</style>
