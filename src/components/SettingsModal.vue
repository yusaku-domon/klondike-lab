<script setup lang="ts">
import { ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { createCard } from '../domain/cards'
import {
  BACKGROUNDS,
  CARD_BACKS,
  type Background,
  type CardBack,
  type CardDesign,
} from '../persistence/settingsStorage'
import { useSettingsStore } from '../stores/settings'
import AppIcon from './AppIcon.vue'
import PlayingCard from './PlayingCard.vue'

const settings = useSettingsStore()
const emit = defineEmits<{ close: [] }>()

const dialogEl = ref<HTMLElement | null>(null)
useDialogFocus(dialogEl, () => emit('close'))

const BACK_NAMES: Record<CardBack, string> = {
  lattice: 'Lattice',
  diamonds: 'Diamonds',
  'dotted-lattice': 'Dotted lattice',
  chevrons: 'Chevrons',
}
const BACKGROUND_NAMES: Record<Background, string> = { aurora: 'Aurora', green: 'Green' }
// Any card will do: only its back shows.
const faceDownCard = createCard('spades', 1, false)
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
        Sound
        <input
          type="checkbox"
          class="toggle"
          :checked="settings.soundEnabled"
          @change="settings.setSoundEnabled(($event.target as HTMLInputElement).checked)"
        />
      </label>

      <label class="setting-row">
        Card Design
        <select
          :value="settings.cardDesign"
          @change="settings.setCardDesign(($event.target as HTMLSelectElement).value as CardDesign)"
        >
          <option value="simple">Simple</option>
          <option value="classic">Classic</option>
          <option value="saulspatz">Saul Spatz</option>
        </select>
      </label>

      <!-- Shown rather than named: a pattern is quicker to see than to read. -->
      <fieldset v-if="settings.cardDesign !== 'saulspatz'" class="setting-row choice-row back-row">
        <legend class="visually-hidden">Card Back</legend>
        <span class="choice-label" aria-hidden="true">
          Card Back
          <span class="choice-name">{{ BACK_NAMES[settings.cardBack] }}</span>
        </span>
        <span class="choices backs">
          <label v-for="back in CARD_BACKS" :key="back" class="choice">
            <input
              type="radio"
              name="card-back"
              class="visually-hidden"
              :aria-label="BACK_NAMES[back]"
              :checked="settings.cardBack === back"
              @change="settings.setCardBack(back)"
            />
            <PlayingCard :card="faceDownCard" :card-back="back" decorative aria-hidden="true" />
            <span v-if="settings.cardBack === back" class="choice-check">
              <AppIcon name="check" />
            </span>
          </label>
        </span>
      </fieldset>

      <fieldset class="setting-row choice-row background-row">
        <legend class="visually-hidden">Background</legend>
        <span class="choice-label" aria-hidden="true">
          Background
          <span class="choice-name">{{ BACKGROUND_NAMES[settings.background] }}</span>
        </span>
        <span class="choices">
          <label v-for="background in BACKGROUNDS" :key="background" class="choice">
            <input
              type="radio"
              name="background"
              class="visually-hidden"
              :aria-label="BACKGROUND_NAMES[background]"
              :checked="settings.background === background"
              @change="settings.setBackground(background)"
            />
            <span class="background-sample" :class="`background-${background}`" />
            <span v-if="settings.background === background" class="choice-check">
              <AppIcon name="check" />
            </span>
          </label>
        </span>
      </fieldset>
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

.choice-row {
  gap: 0.75rem;
  min-width: 0;
  margin: 0;
  padding: 0.625rem 0 0;
  border: none;
  cursor: default;
}

/* The cards go under the label: next to it, they don't fit on the narrowest
   phones. */
.back-row {
  flex-direction: column;
  align-items: stretch;
}

.back-row .choice-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.background-row {
  --card-radius: 0.5rem;
  padding-top: 1.125rem;
}

.background-row .choice-name {
  display: block;
}

.choices {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

/* Miniature cards, as in HowToPlayModal.vue: the sizes derived from the
   width have to be repeated. Just wide enough to tap. */
.backs {
  --card-width: 2.75rem;
  --card-height: calc(var(--card-width) * 13 / 9);
  --card-radius: calc(var(--card-width) * 0.12);
}

.background-sample {
  --view-max: 0.04rem;
  display: block;
  box-sizing: border-box;
  width: 4rem;
  height: 2.75rem;
  border: 2px solid #eef5f1;
  border-radius: inherit;
  background-origin: border-box;
}

.choice {
  position: relative;
  border-radius: var(--card-radius);
  cursor: pointer;
}

.choice:has(:checked) {
  box-shadow:
    0 0 0 2px var(--glass-deep),
    0 0 0 5px #7df0d2;
}

.choice-check {
  position: absolute;
  right: -0.5rem;
  bottom: -0.5rem;
  display: grid;
  place-items: center;
  width: 1.375rem;
  height: 1.375rem;
  border-radius: 50%;
  background: #7df0d2;
  color: var(--color-ink);
}

.choice-check .app-icon {
  width: 1rem;
  height: 1rem;
  stroke-width: 3;
}

.choice-name {
  font-size: 0.875rem;
  color: var(--color-text-on-dark-soft);
}

.choice:has(:focus-visible) {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 6px;
}

/* Still there for the keyboard and screen readers. */
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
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
  .choice:has(:checked) {
    outline: 3px solid Highlight;
    outline-offset: 2px;
  }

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
