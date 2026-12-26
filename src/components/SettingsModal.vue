<script setup lang="ts">
import { ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import type { CardDesign } from '../persistence/settingsStorage'
import { useSettingsStore } from '../stores/settings'
import AppIcon from './AppIcon.vue'

const settings = useSettingsStore()
const emit = defineEmits<{ close: [] }>()

const dialogEl = ref<HTMLElement | null>(null)
useDialogFocus(dialogEl, () => emit('close'))
</script>

<template>
  <div ref="dialogEl" class="modal-overlay" role="dialog" aria-modal="true" aria-label="Settings" tabindex="-1">
    <div class="modal-card glass glass--deep">
      <button
        type="button"
        class="icon-btn modal-close"
        aria-label="Close"
        @click="$emit('close')"
      >
        <AppIcon name="close" />
      </button>
      <h2 class="modal-title">Settings</h2>

      <label class="setting-row">
        Move Navigation
        <input
          type="checkbox"
          class="toggle"
          :checked="settings.moveNavigationEnabled"
          @change="settings.setMoveNavigationEnabled(($event.target as HTMLInputElement).checked)"
        />
      </label>

      <label class="setting-row">
        Deck on Right
        <input
          type="checkbox"
          class="toggle"
          :checked="settings.deckOnRight"
          @change="settings.setDeckOnRight(($event.target as HTMLInputElement).checked)"
        />
      </label>

      <label class="setting-row">
        Card Design
        <select
          :value="settings.cardDesign"
          @change="settings.setCardDesign(($event.target as HTMLSelectElement).value as CardDesign)"
        >
          <option value="classic">Classic</option>
          <option value="saulspatz">Saul Spatz</option>
        </select>
      </label>
    </div>
  </div>
</template>

<style scoped>
.modal-card {
  width: 21rem;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  min-height: 3.25rem;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}

/* Still a checkbox, only drawn as a switch. */
.toggle {
  position: relative;
  flex: none;
  width: 3.25rem;
  height: 2rem;
  margin: 0;
  appearance: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
  box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.6);
  cursor: pointer;
  transition: background 0.15s ease-out;
}

.toggle::before {
  content: '';
  position: absolute;
  top: 0.25rem;
  left: 0.25rem;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s ease-out;
}

.toggle:checked {
  background: #7df0d2;
  box-shadow: none;
}

.toggle:checked::before {
  background: var(--color-ink);
  transform: translateX(1.25rem);
}

.setting-row select {
  min-height: 2.75rem;
  padding: 0 0.75rem;
  border: none;
  border-radius: 0.875rem;
  background: #fff;
  color: var(--color-ink);
  font: inherit;
  font-weight: 600;
}

.toggle:focus-visible,
.setting-row select:focus-visible {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 2px;
}

/* The switch is drawn with backgrounds, which forced colors remove. */
@media (forced-colors: active) {
  .toggle {
    appearance: auto;
  }

  .toggle::before {
    content: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .toggle,
  .toggle::before {
    transition: none;
  }
}
</style>
