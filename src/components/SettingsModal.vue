<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { createCard } from '../domain/cards'
import { drawCountOf } from '../domain/deal'
import { isListedAsWinnable } from '../domain/winnableDeals'
import {
  BACKGROUNDS,
  CARD_BACKS,
  CARD_DESIGNS,
  SOUND_VOLUME,
  SPATZ_BACKS,
  type Background,
  type CardBack,
  type CardDesign,
  type SpatzBack,
} from '../persistence/settingsStorage'
import { playSound } from '../soundPlayer'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import AppIcon from './AppIcon.vue'
import PlayingCard from './PlayingCard.vue'

const settings = useSettingsStore()
const game = useGameStore()
// Two switches wait for the next new game. Nothing changes on the board until
// then, which would look like a broken switch.
const isDrawPending = computed(() => settings.drawThree !== (drawCountOf(game.state) === 3))
const isWinnablePending = computed(() => {
  const { seed, daily } = game.state
  const isKnownWinnable = daily !== undefined || isListedAsWinnable(seed, drawCountOf(game.state))
  return settings.winnableDeals !== isKnownWinnable
})
const emit = defineEmits<{ close: [] }>()

const dialogEl = ref<HTMLElement | null>(null)
useDialogFocus(dialogEl, () => emit('close'))

/** How much of the slider is filled, from 0 to 1. */
const volumeFill = computed(
  () => (settings.soundVolume - SOUND_VOLUME.min) / (SOUND_VOLUME.max - SOUND_VOLUME.min),
)

const DESIGN_NAMES: Record<CardDesign, string> = {
  simple: 'Simple',
  classic: 'Classic',
  saulspatz: 'Saul Spatz',
}
const BACK_NAMES: Record<CardBack, string> = {
  lattice: 'Lattice',
  diamonds: 'Diamonds',
  'dotted-lattice': 'Dotted lattice',
  chevrons: 'Chevrons',
}
const SPATZ_BACK_NAMES: Record<SpatzBack, string> = {
  'blue-lattice': 'Lattice',
  'blue-rings': 'Rings',
  'blue-stars': 'Stars',
}
/** The backs that go with the chosen design. */
const backs = computed(() =>
  settings.cardDesign === 'saulspatz'
    ? SPATZ_BACKS.map((back) => ({
        name: SPATZ_BACK_NAMES[back],
        sample: { spatzBack: back },
        chosen: settings.spatzBack === back,
        choose: () => settings.setSpatzBack(back),
      }))
    : CARD_BACKS.map((back) => ({
        name: BACK_NAMES[back],
        sample: { cardBack: back },
        chosen: settings.cardBack === back,
        choose: () => settings.setCardBack(back),
      })),
)
const BACKGROUND_NAMES: Record<Background, string> = {
  aurora: 'Aurora',
  green: 'Green',
  navy: 'Navy',
  burgundy: 'Burgundy',
  charcoal: 'Charcoal',
}
// Any card will do: only its back shows.
const faceDownCard = createCard('spades', 1, false)
// The Saul Spatz image of this card is in the offline files (see
// vite.config.ts), so that the sample shows before the design is chosen.
const sampleCard = createCard('hearts', 7, true)
const samplePicture = createCard('spades', 12, true)
</script>

<template>
  <div ref="dialogEl" class="modal-overlay" role="dialog" aria-modal="true" aria-label="Settings" tabindex="-1">
    <div class="modal-card modal-card--scroll glass glass--deep">
      <button
        type="button"
        class="icon-btn modal-close"
        aria-label="Close"
        @click="$emit('close')"
      >
        <AppIcon name="close" />
      </button>
      <div class="modal-header">
        <h2 class="modal-title">Settings</h2>
      </div>

      <div class="modal-body">
        <label class="setting-row">
          <span>
            Winnable Deals
            <span v-if="isWinnablePending" class="setting-note">From the next New Game</span>
          </span>
          <input
            type="checkbox"
            class="toggle"
            :checked="settings.winnableDeals"
            @change="settings.setWinnableDeals(($event.target as HTMLInputElement).checked)"
          />
        </label>

        <label class="setting-row">
          <span>
            Draw 3 Cards
            <span v-if="isDrawPending" class="setting-note">From the next New Game</span>
          </span>
          <input
            type="checkbox"
            class="toggle"
            :checked="settings.drawThree"
            @change="settings.setDrawThree(($event.target as HTMLInputElement).checked)"
          />
        </label>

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
          One-Tap Move
          <input
            type="checkbox"
            class="toggle"
            :checked="settings.oneTapMove"
            @change="settings.setOneTapMove(($event.target as HTMLInputElement).checked)"
          />
        </label>

        <label class="setting-row">
          Hints
          <input
            type="checkbox"
            class="toggle"
            :checked="settings.hints"
            @change="settings.setHints(($event.target as HTMLInputElement).checked)"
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

        <!-- Not one big label like the others, or a tap beside the slider
             would turn the sound off. -->
        <div class="setting-row sound-row">
          <label class="sound-name" for="sound-toggle">Sound</label>
          <!-- A volume can't be chosen in silence, so letting go plays a card.
               The switch itself stays silent. -->
          <input
            v-if="settings.soundEnabled"
            type="range"
            class="volume"
            aria-label="Sound volume"
            v-bind="SOUND_VOLUME"
            :value="settings.soundVolume"
            :aria-valuetext="`${settings.soundVolume}%`"
            :style="{ '--fill': volumeFill }"
            @input="settings.setSoundVolume(($event.target as HTMLInputElement).valueAsNumber)"
            @change="playSound('move', 0, settings.soundVolume)"
          />
          <input
            id="sound-toggle"
            type="checkbox"
            class="toggle"
            :checked="settings.soundEnabled"
            @change="settings.setSoundEnabled(($event.target as HTMLInputElement).checked)"
          />
        </div>

        <label class="setting-row">
          Keyboard Shortcuts
          <input
            type="checkbox"
            class="toggle"
            :checked="settings.keyboardShortcutsEnabled"
            @change="settings.setKeyboardShortcutsEnabled(($event.target as HTMLInputElement).checked)"
          />
        </label>

        <!-- Everything chosen below, together and larger. -->
        <div class="preview" :class="`background-${settings.background}`" aria-hidden="true">
          <PlayingCard
            v-for="card in [faceDownCard, sampleCard, samplePicture]"
            :key="card.id"
            :card="card"
            :card-design="settings.cardDesign"
            :card-back="settings.cardBack"
            :spatz-back="settings.spatzBack"
            decorative
          />
        </div>

        <!-- Shown rather than named: a look is quicker to see than to read. -->
        <fieldset class="setting-row choice-row choice-row--stacked design-row">
          <legend class="visually-hidden">Card Design</legend>
          <span class="choice-label" aria-hidden="true">Card Design</span>
          <span class="choices cards designs">
            <label v-for="design in CARD_DESIGNS" :key="design" class="option">
              <span class="choice">
                <input
                  type="radio"
                  name="card-design"
                  class="visually-hidden"
                  :aria-label="DESIGN_NAMES[design]"
                  :checked="settings.cardDesign === design"
                  @change="settings.setCardDesign(design)"
                />
                <span class="pair" aria-hidden="true">
                  <PlayingCard
                    v-for="card in [faceDownCard, sampleCard]"
                    :key="card.id"
                    :card="card"
                    :card-design="design"
                    :card-back="settings.cardBack"
                    :spatz-back="settings.spatzBack"
                    decorative
                  />
                </span>
                <span v-if="settings.cardDesign === design" class="choice-check">
                  <AppIcon name="check" />
                </span>
              </span>
              <span class="option-name" aria-hidden="true">{{ DESIGN_NAMES[design] }}</span>
            </label>
          </span>
        </fieldset>

        <fieldset class="setting-row choice-row choice-row--stacked back-row">
          <legend class="visually-hidden">Card Back</legend>
          <span class="choice-label" aria-hidden="true">Card Back</span>
          <span class="choices cards backs">
            <label v-for="back in backs" :key="`${settings.cardDesign} ${back.name}`" class="option">
              <span class="choice">
                <input
                  type="radio"
                  name="card-back"
                  class="visually-hidden"
                  :aria-label="back.name"
                  :checked="back.chosen"
                  @change="back.choose()"
                />
                <PlayingCard
                  :card="faceDownCard"
                  :card-design="settings.cardDesign"
                  v-bind="back.sample"
                  decorative
                  aria-hidden="true"
                />
                <span v-if="back.chosen" class="choice-check">
                  <AppIcon name="check" />
                </span>
              </span>
              <span class="option-name" aria-hidden="true">{{ back.name }}</span>
            </label>
          </span>
        </fieldset>

        <fieldset class="setting-row choice-row choice-row--stacked background-row">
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
  </div>
</template>

<style scoped>
.modal-card {
  width: 21rem;
}

/* The rows bring space of their own. */
.modal-body {
  padding-top: 0.25rem;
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

.setting-note {
  display: block;
  color: var(--color-text-on-dark-soft);
  font-size: 0.8125rem;
  font-weight: 400;
  line-height: 1.2;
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
.choice-row--stacked {
  flex-direction: column;
  align-items: stretch;
  /* Keeps the names below the samples apart from the next heading. */
  padding-bottom: 0.625rem;
}

.background-row {
  --card-radius: 0.5rem;
}

/* There is no room for a name below each sample. */
.background-row .choice-label {
  display: flex;
  justify-content: space-between;
}

.background-row .choices {
  gap: 0.5rem;
}

.background-row .choice {
  flex: 0 1 3.25rem;
}

.choices {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

/* Miniature cards, as below, on a miniature of the board. */
.preview {
  --card-width: 3.75rem;
  --card-height: calc(var(--card-width) * 13 / 9);
  --card-radius: calc(var(--card-width) * 0.12);
  --view-max: 0.18rem;
  display: flex;
  justify-content: center;
  gap: 0.75rem;
  margin-top: 0.5rem;
  padding: 0.875rem;
  border-radius: 1rem;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.24);
}

/* Miniature cards, as in HowToPlayModal.vue: the sizes derived from the
   width have to be repeated. Just wide enough to tap. */
.cards {
  --card-width: 2.75rem;
  --card-height: calc(var(--card-width) * 13 / 9);
  --card-radius: calc(var(--card-width) * 0.12);
}

.option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.625rem;
  cursor: pointer;
}

.option-name {
  font-size: 0.875rem;
  line-height: 1.2;
}

/* Up to four names side by side: "Dotted lattice" takes two lines. */
.backs {
  gap: 0;
}

.backs .option-name {
  width: min-content;
  text-align: center;
  white-space: normal;
}

.option:has(:checked) .option-name {
  color: #7df0d2;
  font-weight: 700;
}

.designs {
  gap: 0.25rem;
}

.designs .choice {
  padding: 0.375rem;
  border-radius: 0.75rem;
}

/* A face over a back, with enough of the back to see its pattern. */
.pair {
  display: flex;
}

.pair .playing-card + .playing-card {
  margin: 0.25rem 0 0 -1.5rem;
}

.background-sample {
  --view-max: 0.0325rem;
  display: block;
  box-sizing: border-box;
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

/* As large as the sample it stands for, still clipped: Tab then brings the
   whole sample into view, not just a corner. */
.choice > input {
  inset: 0;
  width: 100%;
  height: 100%;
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
  font-size: 0.9375rem;
  font-weight: 700;
}

.choice:has(:focus-visible) {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 6px;
}

.sound-row {
  gap: 0;
  cursor: default;
}

/* Reaches to the switch while there is no slider, as in the other rows. */
.sound-name {
  flex: 1 0 auto;
  align-content: center;
  min-height: 3.25rem;
  cursor: pointer;
}

/* The bar is thin, but the whole height takes the finger. It gets shorter on
   the narrowest phones. */
.volume {
  --thumb: 1.5rem;
  flex: 0 1 9rem;
  min-width: 0;
  height: 2.75rem;
  margin: 0 1rem;
  appearance: none;
  border-radius: 999px;
  background: linear-gradient(
      to right,
      #7df0d2 calc(var(--thumb) / 2 + (100% - var(--thumb)) * var(--fill)),
      rgba(255, 255, 255, 0.35) 0
    )
    center / 100% 0.375rem no-repeat;
  cursor: pointer;
}

.volume::-webkit-slider-thumb {
  width: var(--thumb);
  height: var(--thumb);
  appearance: none;
  border-radius: 50%;
  background: #fff;
}

.volume::-moz-range-thumb {
  width: var(--thumb);
  height: var(--thumb);
  border: none;
  border-radius: 50%;
  background: #fff;
}

.volume:focus-visible {
  outline: 2px solid var(--color-text-on-dark);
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

.toggle:focus-visible {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 2px;
}

/* The switch is drawn with backgrounds, which forced colors remove. */
@media (forced-colors: active) {
  .choice:has(:checked) {
    outline: 3px solid Highlight;
    outline-offset: 2px;
  }

  .toggle,
  .volume,
  .volume::-webkit-slider-thumb {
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
