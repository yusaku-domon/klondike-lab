<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { GAME_HISTORY_LENGTH, recentGames, type PlayedGame } from '../domain/gameHistory'
import { winRatePercent, type RecordName } from '../domain/statistics'
import { formatElapsed } from '../formatElapsed'
import { useGameStore } from '../stores/game'
import AppIcon from './AppIcon.vue'
import GameList from './GameList.vue'

const store = useGameStore()
const emit = defineEmits<{ close: [] }>()

const dialogEl = ref<HTMLElement | null>(null)
useDialogFocus(dialogEl, () => {
  if (openList.value) void closeList()
  else emit('close')
})

type ListName = 'played' | 'wins' | 'losses' | 'time' | 'score' | 'moves'

/** The list shown in place of the results, inside this same dialog. */
const openList = ref<ListName | null>(null)
const listEl = ref<HTMLElement | null>(null)

async function showList(name: ListName) {
  openList.value = name
  await nextTick()
  // The part that scrolls, so that the arrow keys work right away.
  listEl.value?.focus()
}

async function closeList() {
  const name = openList.value
  openList.value = null
  await nextTick()
  dialogEl.value?.querySelector<HTMLElement>(`[data-list="${name}"]`)?.focus()
}

const NONE = '–'

const results = computed<{ label: string; value: string | number; list?: ListName }[]>(() => {
  const { wins, losses, currentStreak, bestStreak, bestSeconds, highScore, fewestMoves } = store.statistics
  const winRate = winRatePercent(store.statistics)
  return [
    { label: 'Played', value: wins + losses, list: 'played' },
    { label: 'Win rate', value: winRate === null ? NONE : `${winRate}%` },
    { label: 'Wins', value: wins, list: 'wins' },
    { label: 'Losses', value: losses, list: 'losses' },
    { label: 'Current streak', value: currentStreak },
    { label: 'Best streak', value: bestStreak },
    { label: 'Best time', value: bestSeconds === null ? NONE : formatElapsed(bestSeconds), list: 'time' },
    { label: 'High score', value: highScore ?? NONE, list: 'score' },
    { label: 'Fewest moves', value: fewestMoves ?? NONE, list: 'moves' },
  ]
})

const list = computed(() => {
  const { wins, losses, best } = store.gameHistory
  const recent = (title: string, games: PlayedGame[], total: number) => ({
    title,
    rankedBy: null,
    rows: games.map((game) => ({ headline: game.result === 'win' ? 'Win' : 'Lose', game })),
    note: games.length < Math.min(total, GAME_HISTORY_LENGTH) ? 'Older games were not kept.' : null,
  })
  const ranking = (title: string, rankedBy: RecordName, format: (value: number) => string = String) => ({
    title,
    rankedBy,
    rows: best[rankedBy].map(({ value, game }) => ({ headline: format(value), game })),
    note: 'Only the first try at a deal counts.',
  })
  const { wins: winCount, losses: lossCount } = store.statistics

  switch (openList.value) {
    case 'played':
      return recent('Last 10 Games', recentGames(store.gameHistory), winCount + lossCount)
    case 'wins':
      return recent('Last 10 Wins', wins, winCount)
    case 'losses':
      return recent('Last 10 Losses', losses, lossCount)
    case 'time':
      return ranking('Best Times', 'time', formatElapsed)
    case 'score':
      return ranking('High Scores', 'score')
    case 'moves':
      return ranking('Fewest Moves', 'moves')
    default:
      return null
  }
})
</script>

<template>
  <div
    ref="dialogEl"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    aria-label="Statistics"
    tabindex="-1"
  >
    <div class="modal-card glass glass--deep" :class="{ 'modal-card--list': list }">
      <button type="button" class="icon-btn modal-close" aria-label="Close" @click="emit('close')">
        <AppIcon name="close" />
      </button>

      <template v-if="list">
        <div class="list-header">
          <button type="button" class="icon-btn" aria-label="Back" @click="closeList">
            <AppIcon name="back" />
          </button>
          <h2 class="modal-title">{{ list.title }}</h2>
        </div>
        <!-- Focusable, so that the arrow keys can scroll it. -->
        <div ref="listEl" class="list" tabindex="0">
          <GameList v-if="list.rows.length > 0" :rows="list.rows" :ranked-by="list.rankedBy" />
          <p v-else class="note">No games yet.</p>
          <p v-if="list.note" class="note">{{ list.note }}</p>
        </div>
      </template>

      <template v-else>
        <h2 class="modal-title">Statistics</h2>

        <dl class="statistics">
          <div v-for="{ label, value, list: name } in results" :key="label" class="statistic">
            <dt>
              <button v-if="name" type="button" class="open-list" :data-list="name" @click="showList(name)">
                {{ label }}
                <AppIcon name="forward" />
              </button>
              <template v-else>{{ label }}</template>
            </dt>
            <dd>{{ value }}</dd>
          </div>
        </dl>

        <p class="note">Best time, high score and fewest moves count only the first try at a deal.</p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.modal-card {
  width: 24rem;
}

.statistics {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem;
  margin: 0;
}

.statistic {
  position: relative;
  padding: 0.625rem 0.875rem;
  border-radius: 1rem;
  background: rgba(255, 255, 255, 0.1);
}

/* The whole box is the button, which reads out as just its name. */
.open-list {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 0;
  appearance: none;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.open-list::after {
  content: '';
  position: absolute;
  inset: 0;
}

.open-list:focus-visible {
  outline: none;
}

.statistic:has(.open-list:focus-visible) {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 2px;
}

.statistic:has(.open-list:active) {
  background: rgba(255, 255, 255, 0.18);
}

/* Touch screens keep :hover on whatever was tapped last. */
@media (hover: hover) {
  .statistic:has(.open-list):hover {
    background: rgba(255, 255, 255, 0.18);
  }
}

.open-list .app-icon {
  width: 1.125rem;
  height: 1.125rem;
  /* No taller than the text, for the boxes without one to line up. */
  margin-block: -0.25rem;
}

/* The title and the buttons stay in place; only the games scroll. */
.modal-card--list {
  display: flex;
  flex-direction: column;
  max-height: min(100%, 44rem);
  padding: 0;
  overflow: hidden;
}

.list-header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.75rem 4rem 0.75rem 0.75rem;
}

.list-header .modal-title {
  margin: 0;
}

.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0.25rem 1.5rem 1.5rem;
  border-top: 1px solid rgba(255, 255, 255, 0.16);
}

.list:focus {
  outline: none;
}

/* Inside the card, which cuts off anything drawn outside it. */
.list:focus-visible {
  border-radius: 0 0 1.75rem 1.75rem;
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: -3px;
}

/* Nine boxes: the first one takes the odd place. */
.statistic:first-child {
  grid-column: 1 / -1;
}

.statistic dt {
  font-size: 0.8125rem;
  font-weight: 500;
}

.statistic dd {
  margin: 0;
  font-size: 1.375rem;
  font-weight: 700;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

.note {
  margin: 1rem 0 0;
  font-size: 0.875rem;
  color: var(--color-text-on-dark-soft);
  text-wrap: balance;
}

/* A phone on its side: wide, but too low for five rows. */
@media (min-width: 601px) and (max-height: 600px) {
  .modal-card {
    width: 36rem;
  }

  .statistics {
    grid-template-columns: repeat(3, 1fr);
  }

  .statistic:first-child {
    grid-column: auto;
  }
}
</style>
