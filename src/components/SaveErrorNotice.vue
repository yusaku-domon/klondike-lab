<script setup lang="ts">
import { ref, watch } from 'vue'
import { useGameStore } from '../stores/game'

const store = useGameStore()
const dismissed = ref(false)

// Saving is retried on every move and every few seconds while the clock
// runs, so a dismissal has to outlast those repeated failures. It's only
// forgotten once saving has recovered, so a later, new failure is reported.
watch(
  () => store.saveFailed,
  (failed) => {
    if (!failed) dismissed.value = false
  },
)
</script>

<template>
  <!-- The live region itself stays mounted (empty, zero height) so screen
       readers announce the message when it appears. In normal flow between
       the header and the board rather than an overlay: play continues, so
       it must never cover a card or a control. -->
  <div role="status">
    <div v-if="store.saveFailed && !dismissed" class="save-error">
      <p class="save-error-text">
        <strong>Couldn't save your progress.</strong>
        You can keep playing, but it may be lost if you close this page.
      </p>
      <button type="button" class="save-error-dismiss" aria-label="Dismiss" @click="dismissed = true">
        ×
      </button>
    </div>
  </div>
</template>

<style scoped>
.save-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.25rem 0.5rem 0.25rem 1rem;
  background: var(--color-notice-bg);
  color: var(--color-notice-text);
}

.save-error-text {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.35;
}

.save-error-dismiss {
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

.save-error-dismiss:hover,
.save-error-dismiss:active {
  background: rgba(0, 0, 0, 0.08);
}
</style>
