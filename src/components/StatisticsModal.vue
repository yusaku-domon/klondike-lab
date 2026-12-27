<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { winRatePercent } from '../domain/statistics'
import { formatElapsed } from '../formatElapsed'
import { useGameStore } from '../stores/game'
import AppIcon from './AppIcon.vue'

const store = useGameStore()
const emit = defineEmits<{ close: [] }>()

const dialogEl = ref<HTMLElement | null>(null)
useDialogFocus(dialogEl, () => emit('close'))

const NONE = '–'

const rows = computed(() => {
  const { wins, losses, currentStreak, bestStreak, bestSeconds, highScore, fewestMoves } = store.statistics
  const winRate = winRatePercent(store.statistics)
  return [
    { label: 'Played', value: wins + losses },
    { label: 'Win rate', value: winRate === null ? NONE : `${winRate}%` },
    { label: 'Wins', value: wins },
    { label: 'Losses', value: losses },
    { label: 'Current streak', value: currentStreak },
    { label: 'Best streak', value: bestStreak },
    { label: 'Best time', value: bestSeconds === null ? NONE : formatElapsed(bestSeconds) },
    { label: 'High score', value: highScore ?? NONE },
    { label: 'Fewest moves', value: fewestMoves ?? NONE },
  ]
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
    <div class="modal-card glass glass--deep">
      <button type="button" class="icon-btn modal-close" aria-label="Close" @click="emit('close')">
        <AppIcon name="close" />
      </button>
      <h2 class="modal-title">Statistics</h2>

      <dl class="statistics">
        <div v-for="row in rows" :key="row.label" class="statistic">
          <dt>{{ row.label }}</dt>
          <dd>{{ row.value }}</dd>
        </div>
      </dl>

      <p class="note">Best time, high score and fewest moves count only the first try at a deal.</p>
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
  padding: 0.625rem 0.875rem;
  border-radius: 1rem;
  background: rgba(255, 255, 255, 0.1);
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
