<script setup lang="ts">
import { ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { createCard } from '../domain/cards'
import { RECYCLE_WASTE_PENALTY, scoreForMove, TABLEAU_FLIP_BONUS } from '../domain/scoring'
import AppIcon from './AppIcon.vue'
import PlayingCard from './PlayingCard.vue'

const emit = defineEmits<{ close: [] }>()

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
const scores = [
  { label: 'Card to a suit pile', points: scoreForMove('tableau', 'foundation') },
  { label: 'Card from the deck to a column', points: scoreForMove('waste', 'tableau') },
  { label: 'Face-down card turned up', points: TABLEAU_FLIP_BONUS },
  { label: 'Card from a suit pile back to a column', points: scoreForMove('foundation', 'tableau') },
  { label: 'Deck turned back over', points: RECYCLE_WASTE_PENALTY },
]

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
      <h2 class="modal-title">How to Play</h2>

      <!-- Focusable, so that the arrow keys can scroll it. -->
      <div ref="guideEl" class="guide" tabindex="0">
        <section>
          <div class="example example--pile" aria-hidden="true">
            <PlayingCard v-for="card in suitPileExample" :key="card.id" :card="card" decorative />
          </div>
          <h3>Goal</h3>
          <p>Move all 52 cards to the four suit piles at the top. Each pile takes one suit, from Ace up to King.</p>
        </section>

        <section>
          <div class="example example--column" aria-hidden="true">
            <PlayingCard v-for="card in columnExample" :key="card.id" :card="card" decorative />
          </div>
          <h3>Columns</h3>
          <ul>
            <li>Build down in alternating colors: a red 6 goes on a black 7.</li>
            <li>Face-up cards move together with every card on top of them.</li>
            <li>Only a King can start an empty column, alone or with the cards on top of it.</li>
            <li>A face-down card turns up when nothing covers it anymore.</li>
          </ul>
        </section>

        <section>
          <h3>Deck</h3>
          <ul>
            <li>Tap the deck to turn over one card. You can play the last card you turned over.</li>
            <li>When the deck is empty, tap its place to turn it back over, as often as you like.</li>
          </ul>
        </section>

        <section>
          <h3>Controls</h3>
          <ul>
            <li>Tap a card, then tap where it should go, or drag it there.</li>
            <li>The places a selected card can go light up. You can turn this off in Settings.</li>
            <li>Once every card in the columns is face up, Auto can finish the game for you.</li>
          </ul>
        </section>

        <section>
          <h3>Score</h3>
          <dl class="scores">
            <div v-for="score in scores" :key="score.label" class="score-row">
              <dt>{{ score.label }}</dt>
              <dd>{{ signed(score.points) }}</dd>
            </div>
          </dl>
          <p>The score never drops below 0, and time does not change it.</p>
        </section>

        <section>
          <h3>Tips</h3>
          <ul>
            <li>Turn up face-down cards early. They open new moves.</li>
            <li>Empty a column when you have a King to put there.</li>
            <li>Not every deal can be won. Restart plays the same deal again and is not a loss.</li>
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

.modal-title {
  flex: none;
  margin: 0;
  padding: 1.25rem 4rem 0.875rem 1.5rem;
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

.scores {
  margin: 0 0 0.5rem;
}

.score-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.25rem 0;
}

.score-row + .score-row {
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.score-row dd {
  flex: none;
  margin: 0;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
</style>
