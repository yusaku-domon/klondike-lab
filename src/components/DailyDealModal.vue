<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useGameStore } from '../stores/game'
import AppIcon from './AppIcon.vue'

const store = useGameStore()
const emit = defineEmits<{ play: []; close: [] }>()

// In place of the rest, like in SeedModal.vue.
const pendingConfirm = ref(false)

const dialogEl = ref<HTMLElement | null>(null)
const focusDialog = useDialogFocus(dialogEl, () => {
  if (pendingConfirm.value) pendingConfirm.value = false
  else emit('close')
})
watch(pendingConfirm, focusDialog, { flush: 'post' })

// The day is a date without a time: read and written in UTC, it can't slip
// into the day before.
const dateFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
})
const date = computed(() => dateFormat.format(new Date(`${store.today}T00:00:00Z`)))

const streaks = computed(() => [
  { label: 'Current streak', days: store.dailyStreak },
  { label: 'Best streak', days: store.bestDailyStreak },
])

const isUnderway = computed(() => store.isPlayingDaily && store.hasUnfinishedProgress)
const playLabel = computed(() => {
  if (isUnderway.value) return 'Continue'
  return store.isDailyWon ? 'Play Again' : 'Play'
})

function play() {
  if (store.hasUnfinishedProgress && !store.isPlayingDaily) pendingConfirm.value = true
  else emit('play')
}
</script>

<template>
  <div
    ref="dialogEl"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    aria-label="Daily Deal"
    tabindex="-1"
  >
    <div class="modal-card modal-card--scroll glass glass--deep">
      <button type="button" class="icon-btn modal-close" aria-label="Close" @click="emit('close')">
        <AppIcon name="close" />
      </button>

      <div class="modal-header">
        <h2 class="modal-title">{{ pendingConfirm ? 'Start a new game?' : 'Daily Deal' }}</h2>
      </div>

      <div v-if="pendingConfirm" class="modal-body">
        <p>Your current progress will be lost.</p>
        <div class="prompt-actions">
          <button type="button" class="btn" @click="emit('play')">YES</button>
          <button type="button" class="btn btn--quiet" @click="pendingConfirm = false">NO</button>
        </div>
      </div>

      <div v-else class="modal-body">
        <p class="today">
          <time :datetime="store.today">{{ date }}</time>
          <span class="status" :class="{ 'status--cleared': store.isDailyWon }">
            <AppIcon v-if="store.isDailyWon" name="check" />
            {{ store.isDailyWon ? 'Cleared today' : 'Not cleared yet' }}
          </span>
        </p>
        <p>A new deal every day, the same for everyone. Each one can be won.</p>

        <dl class="streaks">
          <div v-for="{ label, days } in streaks" :key="label" class="streak">
            <dt>{{ label }}</dt>
            <dd>{{ days }} {{ days === 1 ? 'day' : 'days' }}</dd>
          </div>
        </dl>

        <button type="button" class="btn play" @click="play">{{ playLabel }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-card {
  width: 24rem;
}

p {
  margin: 0 0 1rem;
  line-height: 1.5;
}

.today {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem 1rem;
  font-weight: 600;
}

.status {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--color-text-on-dark-soft);
  font-size: 0.875rem;
}

.status--cleared {
  color: #7df0d2;
}

.streaks {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem;
  margin: 0 0 1.25rem;
}

.streak {
  padding: 0.625rem 0.875rem;
  border-radius: 1rem;
  background: rgba(255, 255, 255, 0.1);
}

.streak dt {
  color: var(--color-text-on-dark-soft);
  font-size: 0.8125rem;
  font-weight: 600;
}

.streak dd {
  margin: 0.125rem 0 0;
  font-size: 1.25rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.play {
  width: 100%;
}
</style>
