<script setup lang="ts">
defineProps<{ show: boolean }>()
defineEmits<{ dismiss: [] }>()
</script>

<template>
  <!-- The live region itself stays mounted (empty, zero height) so screen
       readers announce the message when it appears. In normal flow between
       the header and the board rather than an overlay: play continues, so
       it must never cover a card or a control. -->
  <div role="status">
    <div v-if="show" class="notice-bar">
      <p class="notice-text"><slot /></p>
      <button type="button" class="notice-dismiss" aria-label="Dismiss" @click="$emit('dismiss')">
        ×
      </button>
    </div>
  </div>
</template>

<style scoped>
.notice-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.25rem 0.5rem 0.25rem 1rem;
  background: var(--color-notice-bg);
  color: var(--color-notice-text);
}

.notice-text {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.35;
}

.notice-dismiss {
  flex: none;
  min-width: 44px;
  min-height: 44px;
  appearance: none;
  border: none;
  border-radius: 0.4rem;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
}

.notice-dismiss:hover,
.notice-dismiss:active {
  background: rgba(0, 0, 0, 0.08);
}
</style>
