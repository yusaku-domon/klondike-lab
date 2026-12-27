<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { createCard } from '../domain/cards'
import { RECYCLE_WASTE_PENALTY, scoreForMove, TABLEAU_FLIP_BONUS } from '../domain/scoring'
import { deviceGuideLanguage, GUIDE_TEXT } from '../howToPlayText'
import { GUIDE_LANGUAGES, type GuideLanguage } from '../persistence/settingsStorage'
import { useSettingsStore } from '../stores/settings'
import AppIcon from './AppIcon.vue'
import PlayingCard from './PlayingCard.vue'

const settings = useSettingsStore()
const emit = defineEmits<{ close: [] }>()

const language = computed(() => settings.guideLanguage ?? deviceGuideLanguage())
const text = computed(() => GUIDE_TEXT[language.value])
/** Each in its own language, for those who can't read the other one. */
const LANGUAGE_NAMES: Record<GuideLanguage, string> = { en: 'English', ja: '日本語' }

const dialogEl = ref<HTMLElement | null>(null)
const guideEl = ref<HTMLElement | null>(null)
useDialogFocus(dialogEl, () => emit('close'), guideEl)

const suitPileExample = [
  createCard('hearts', 1, true),
  createCard('hearts', 2, true),
  createCard('hearts', 3, true),
]
const columnExample = [
  createCard('spades', 7, true),
  createCard('hearts', 6, true),
  createCard('clubs', 5, true),
]

// From the rules themselves, so that this can't promise other points than
// the game gives.
const scores = computed(() => [
  { label: text.value.score.toSuitPile, points: scoreForMove('tableau', 'foundation') },
  { label: text.value.score.fromDeckToColumn, points: scoreForMove('waste', 'tableau') },
  { label: text.value.score.turnedUp, points: TABLEAU_FLIP_BONUS },
  { label: text.value.score.backToColumn, points: scoreForMove('foundation', 'tableau') },
  { label: text.value.score.deckTurnedOver, points: RECYCLE_WASTE_PENALTY },
])

const keys = computed(() => [
  { key: 'Z', label: text.value.keyboard.undo },
  { key: 'Y', label: text.value.keyboard.redo },
  { key: 'D', label: text.value.keyboard.draw },
  { key: 'P', label: text.value.keyboard.pause },
  { key: 'A', label: text.value.keyboard.auto },
  { key: 'Esc', label: text.value.keyboard.deselect },
])

function signed(points: number): string {
  return points < 0 ? `−${-points}` : `+${points}`
}
</script>

<template>
  <div
    ref="dialogEl"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    aria-label="How to Play"
    tabindex="-1"
  >
    <div class="modal-card glass glass--deep">
      <button type="button" class="icon-btn modal-close" aria-label="Close" @click="emit('close')">
        <AppIcon name="close" />
      </button>
      <div class="guide-header">
        <h2 class="modal-title" :lang="language">{{ text.title }}</h2>
        <fieldset class="languages">
          <legend class="visually-hidden">Language</legend>
          <label v-for="option in GUIDE_LANGUAGES" :key="option" class="language" :lang="option">
            <input
              type="radio"
              name="guide-language"
              class="visually-hidden"
              :checked="language === option"
              @change="settings.setGuideLanguage(option)"
            />
            {{ LANGUAGE_NAMES[option] }}
          </label>
        </fieldset>
      </div>

      <!-- Focusable, so that the arrow keys can scroll it. -->
      <div ref="guideEl" class="guide" tabindex="0" :lang="language">
        <section>
          <div class="example example--pile" aria-hidden="true">
            <PlayingCard v-for="card in suitPileExample" :key="card.id" :card="card" decorative />
          </div>
          <h3>{{ text.goal.heading }}</h3>
          <p>{{ text.goal.text }}</p>
        </section>

        <section>
          <div class="example example--column" aria-hidden="true">
            <PlayingCard v-for="card in columnExample" :key="card.id" :card="card" decorative />
          </div>
          <h3>{{ text.columns.heading }}</h3>
          <ul>
            <li v-for="item in text.columns.items" :key="item">{{ item }}</li>
          </ul>
        </section>

        <section>
          <h3>{{ text.deck.heading }}</h3>
          <ul>
            <li v-for="item in text.deck.items" :key="item">{{ item }}</li>
          </ul>
        </section>

        <section>
          <h3>{{ text.controls.heading }}</h3>
          <ul>
            <li v-for="item in text.controls.items" :key="item">{{ item }}</li>
          </ul>
        </section>

        <section>
          <h3>{{ text.keyboard.heading }}</h3>
          <dl class="table">
            <div v-for="{ key, label } in keys" :key="key" class="row key-row">
              <dt>{{ label }}</dt>
              <dd><kbd>{{ key }}</kbd></dd>
            </div>
          </dl>
          <p>{{ text.keyboard.note }}</p>
        </section>

        <section>
          <h3>{{ text.score.heading }}</h3>
          <dl class="table">
            <div v-for="score in scores" :key="score.label" class="row score-row">
              <dt>{{ score.label }}</dt>
              <dd>{{ signed(score.points) }}</dd>
            </div>
          </dl>
          <p>{{ text.score.note }}</p>
        </section>

        <section>
          <h3>{{ text.tips.heading }}</h3>
          <ul>
            <li v-for="item in text.tips.items" :key="item">{{ item }}</li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* The title and the close button stay in place; only the text scrolls. */
.modal-card {
  display: flex;
  flex-direction: column;
  width: 32rem;
  max-height: min(100%, 44rem);
  padding: 0;
  overflow: hidden;
}

/* The languages go under the title where there is no room beside it. */
.guide-header {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.875rem 4.25rem 0.875rem 1.5rem;
}

.modal-title {
  margin: 0;
}

.languages {
  display: flex;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
}

.language {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  padding: 0 1rem;
  border-radius: 999px;
  font-size: 0.9375rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.language:has(:checked) {
  background: #7df0d2;
  color: var(--color-ink);
}

.language:has(:focus-visible) {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 2px;
}

.guide {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0.25rem 1.5rem 1.5rem;
  border-top: 1px solid rgba(255, 255, 255, 0.16);
  line-height: 1.5;
}

.guide:focus {
  outline: none;
}

/* Inside the card, which cuts off anything drawn outside it. */
.guide:focus-visible {
  border-radius: 0 0 1.75rem 1.75rem;
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: -3px;
}

/* The choice is shown by a background, which forced colors remove. */
@media (forced-colors: active) {
  .language:has(:checked) {
    outline: 3px solid Highlight;
    outline-offset: -3px;
  }
}

/* Characters without ascenders and descenders need more space between the
   lines, and lines that break between words rather than anywhere. */
.guide:lang(ja) {
  line-height: 1.7;
  line-break: strict;
  word-break: auto-phrase;
}

section {
  /* Keeps each example beside its own text. */
  display: flow-root;
  margin-top: 1rem;
}

h3 {
  margin: 0 0 0.25rem;
  font-size: 1.0625rem;
  font-weight: 700;
}

p {
  margin: 0;
}

ul {
  margin: 0;
  padding-left: 1.125rem;
}

li + li {
  margin-top: 0.25rem;
}

/* Miniature cards: the sizes derived from the width have to be repeated,
   because style.css works them out once, for the board. */
.example {
  --card-width: 2.75rem;
  --card-height: calc(var(--card-width) * 13 / 9);
  --card-radius: calc(var(--card-width) * 0.12);
  float: right;
  display: flex;
  margin: 0.25rem 0 0.5rem 1rem;
}

.example--pile > * + * {
  margin-left: calc(var(--card-width) * -0.4);
}

.example--column {
  flex-direction: column;
}

.example--column > * + * {
  margin-top: calc(var(--card-height) * -0.66);
}

.table {
  margin: 0 0 0.5rem;
}

.row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.25rem 0;
}

.row + .row {
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.row dd {
  flex: none;
  margin: 0;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

kbd {
  display: inline-block;
  min-width: 1.75rem;
  padding: 0 0.375rem;
  border: 1px solid rgba(255, 255, 255, 0.4);
  border-radius: 0.375rem;
  font: inherit;
  font-size: 0.875rem;
  text-align: center;
}
</style>
