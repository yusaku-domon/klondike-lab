<script setup lang="ts">
import AppIcon from './AppIcon.vue'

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
      <button type="button" class="icon-btn notice-dismiss" aria-label="Dismiss" @click="$emit('dismiss')">
        <AppIcon name="close" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.notice-bar {
  position: relative;
  z-index: var(--z-controls);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  max-width: 44rem;
  margin: 0.5rem auto 0;
  padding: 0.25rem 0.375rem 0.25rem 1.25rem;
  border-radius: 1.625rem;
  background: var(--color-notice-bg);
  color: var(--color-notice-text);
}

/* Leaves the glass around it showing on screens it would otherwise fill. */
@media (max-width: 760px) {
  .notice-bar {
    margin-inline: 0.75rem;
  }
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
  padding: 0 1.125rem;
  appearance: none;
  border: none;
  border-radius: 999px;
  background: var(--color-ink);
  color: #fff;
  font: inherit;
  font-size: 0.9rem;
  font-weight: 700;
  cursor: pointer;
}

.notice-bar .notice-dismiss:hover,
.notice-bar .notice-dismiss:active {
  background: rgba(0, 0, 0, 0.08);
}

:slotted(.notice-action:focus-visible),
.notice-bar .notice-dismiss:focus-visible {
  outline: 2px solid var(--color-notice-text);
}

:slotted(.notice-action:focus-visible) {
  outline-offset: 2px;
}
</style>
