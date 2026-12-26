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
      <slot name="action" />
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
  flex: 1;
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.35;
}

/* A button passed in through the "action" slot. */
:slotted(.notice-action) {
  flex: none;
  min-height: 44px;
  padding: 0 1rem;
  appearance: none;
  border: 1px solid currentColor;
  border-radius: 0.4rem;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
  font-weight: bold;
  cursor: pointer;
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

:slotted(.notice-action:hover),
:slotted(.notice-action:active),
.notice-dismiss:hover,
.notice-dismiss:active {
  background: rgba(0, 0, 0, 0.08);
}
</style>
