<script setup lang="ts">
import { computed } from 'vue'
import { useGuideLanguage } from '../composables/useGuideLanguage'
import { createCard } from '../domain/cards'
import { RECYCLE_WASTE_PENALTY, scoreForMove, TABLEAU_FLIP_BONUS } from '../domain/scoring'
import { GUIDE_TEXT } from '../howToPlayText'
import { PRACTICE_TEXT } from '../practiceText'
import GuideDialog from './GuideDialog.vue'
import PlayingCard from './PlayingCard.vue'

const emit = defineEmits<{ close: []; practice: [] }>()

const language = useGuideLanguage()
const text = computed(() => GUIDE_TEXT[language.value])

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
  { label: text.value.score.deckTurnedOver, points: RECYCLE_WASTE_PENALTY[1] },
  { label: text.value.score.deckTurnedOverDrawThree, points: RECYCLE_WASTE_PENALTY[3] },
])

const keys = computed(() => [
  { key: 'Z', label: text.value.keyboard.undo },
  { key: 'Y', label: text.value.keyboard.redo },
  { key: 'D', label: text.value.keyboard.draw },
  { key: 'P', label: text.value.keyboard.pause },
  { key: 'H', label: text.value.keyboard.hint },
  { key: 'A', label: text.value.keyboard.auto },
  { key: 'Esc', label: text.value.keyboard.deselect },
])

function signed(points: number): string {
  return points < 0 ? `−${-points}` : `+${points}`
}
</script>

<template>
  <GuideDialog label="How to Play" :title="text.title" @close="emit('close')">
    <button type="button" class="btn practice-btn" @click="emit('practice')">{{ PRACTICE_TEXT[language].start }}</button>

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
  </GuideDialog>
</template>

<style scoped>
.practice-btn {
  width: 100%;
  margin-top: 0.75rem;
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
