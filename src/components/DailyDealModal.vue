<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import {
  addDays,
  addMonths,
  daysOfMonth,
  FIRST_DAILY_DAY,
  isMonthComplete,
  monthOf,
  weekdayOf,
  type Day,
  type Month,
} from '../domain/dailyDeal'
import { formatDay } from '../formatDay'
import { useGameStore } from '../stores/game'
import AppIcon from './AppIcon.vue'

const store = useGameStore()
const emit = defineEmits<{ play: [day: Day]; close: [] }>()

// In place of the rest, like in SeedModal.vue.
const pendingConfirm = ref(false)

const dialogEl = ref<HTMLElement | null>(null)
const focusDialog = useDialogFocus(dialogEl, () => {
  if (pendingConfirm.value) pendingConfirm.value = false
  else emit('close')
})
watch(pendingConfirm, focusDialog, { flush: 'post' })

const streaks = computed(() => [
  { label: 'Current streak', days: store.dailyStreak },
  { label: 'Best streak', days: store.bestDailyStreak },
])

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

// Both follow the clock until the player chooses something else.
const chosenDay = ref<Day>()
const chosenMonth = ref<Month>()
const day = computed(() => chosenDay.value ?? store.today)
const month = computed(() => chosenMonth.value ?? monthOf(day.value))

const isFirstMonth = computed(() => month.value <= monthOf(FIRST_DAILY_DAY))
const isLastMonth = computed(() => month.value >= monthOf(store.today))
const isComplete = computed(() => isMonthComplete(month.value, store.wonDays, store.lateDays))

function isOpen(value: Day): boolean {
  return value === store.today || (value >= FIRST_DAILY_DAY && value < store.today)
}

/** A day can be in both lists, if it was won in two tabs or time zones. */
function resultOf(value: Day): 'won' | 'late' | undefined {
  if (store.wonDays.includes(value)) return 'won'
  return store.lateDays.includes(value) ? 'late' : undefined
}

const days = computed(() => {
  const all = daysOfMonth(month.value)
  const tabStop = all.includes(day.value) ? day.value : all.findLast(isOpen)
  return all.map((value) => ({
    day: value,
    label: formatDay(value, { month: 'long', day: 'numeric' }),
    result: resultOf(value),
    tabindex: value === tabStop ? 0 : -1,
  }))
})

const RESULT_LABELS = { won: ', cleared on the day', late: ', cleared later' }

function changeMonth(months: number) {
  chosenMonth.value = addMonths(month.value, months)
}

function choose(value: Day) {
  chosenDay.value = value
  chosenMonth.value = monthOf(value)
}

// One stop for Tab, or it would take up to 31 to get to Play.
const ARROW_DAYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

async function handleArrow(event: KeyboardEvent, from: Day) {
  const step = ARROW_DAYS[event.key]
  if (step === undefined) return
  event.preventDefault()
  const to = addDays(from, step)
  if (!isOpen(to)) return
  choose(to)
  await nextTick()
  dialogEl.value?.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus()
}

const result = computed(() => resultOf(day.value))
const status = computed(() => {
  if (result.value === undefined) return 'Not cleared yet'
  if (result.value === 'late') return 'Cleared later'
  return day.value === store.today ? 'Cleared today' : 'Cleared'
})

const isOnBoard = computed(() => store.playingDaily === day.value)
const playLabel = computed(() => {
  if (isOnBoard.value && store.hasUnfinishedProgress) return 'Continue'
  return result.value === undefined ? 'Play' : 'Play Again'
})

function play() {
  if (store.hasUnfinishedProgress && !isOnBoard.value) pendingConfirm.value = true
  else emit('play', day.value)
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
          <button type="button" class="btn" @click="emit('play', day)">YES</button>
          <button type="button" class="btn btn--quiet" @click="pendingConfirm = false">NO</button>
        </div>
      </div>

      <template v-else>
        <div class="modal-body">
          <dl class="streaks">
            <div v-for="{ label, days: length } in streaks" :key="label" class="streak">
              <dt>{{ label }}</dt>
              <dd>{{ length }} {{ length === 1 ? 'day' : 'days' }}</dd>
            </div>
          </dl>

          <div class="month">
            <button
              type="button"
              class="icon-btn"
              aria-label="Previous month"
              :disabled="isFirstMonth"
              @click="changeMonth(-1)"
            >
              <AppIcon name="previous" />
            </button>
            <h3 class="month-name" aria-live="polite">
              {{ formatDay(`${month}-01`, { month: 'long', year: 'numeric' })
              }}<template v-if="isComplete"
                ><span class="visually-hidden">, complete</span><AppIcon class="trophy" name="trophy"
              /></template>
            </h3>
            <button
              type="button"
              class="icon-btn"
              aria-label="Next month"
              :disabled="isLastMonth"
              @click="changeMonth(1)"
            >
              <AppIcon name="forward" />
            </button>
          </div>

          <div class="weekdays" aria-hidden="true">
            <span v-for="(weekday, index) in WEEKDAYS" :key="index">{{ weekday }}</span>
          </div>
          <div class="days">
            <button
              v-for="(item, index) in days"
              :key="item.day"
              type="button"
              class="day"
              :class="item.result && `day--${item.result}`"
              :style="index === 0 ? { gridColumnStart: weekdayOf(item.day) + 1 } : undefined"
              :data-day="item.day"
              :aria-label="item.label + (item.result ? RESULT_LABELS[item.result] : '')"
              :aria-pressed="item.day === day"
              :aria-current="item.day === store.today ? 'date' : undefined"
              :disabled="!isOpen(item.day)"
              :tabindex="item.tabindex"
              @click="choose(item.day)"
              @keydown="handleArrow($event, item.day)"
            >
              <span class="number">{{ index + 1 }}</span>
            </button>
          </div>

          <p class="key" aria-hidden="true">
            <span class="day--won"><span class="number" />On the day</span>
            <span class="day--late"><span class="number" />Later</span>
          </p>
        </div>

        <div class="modal-footer">
          <p class="chosen">
            <time :datetime="day">{{ formatDay(day, { weekday: 'long', month: 'long', day: 'numeric' }) }}</time>
            <span class="status" :class="{ 'status--cleared': result }">
              <AppIcon v-if="result" name="check" />
              {{ status }}
            </span>
          </p>
          <button type="button" class="btn play" @click="play">{{ playLabel }}</button>
        </div>
      </template>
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

.streaks {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem;
  margin: 0 0 0.75rem;
}

.streak {
  padding: 0.5rem 0.875rem;
  border-radius: 1rem;
  background: rgba(255, 255, 255, 0.1);
}

.streak dt {
  color: var(--color-text-on-dark-soft);
  font-size: 0.8125rem;
  font-weight: 600;
}

.streak dd {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* Seven columns to tap need more of the width than the text does. */
.month,
.weekdays,
.days {
  margin: 0 -0.75rem;
}

.month {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.month .icon-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.month-name {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 700;
}

.trophy {
  color: var(--color-selected);
}

.weekdays,
.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.weekdays {
  color: var(--color-text-on-dark-soft);
  font-size: 0.8125rem;
  font-weight: 600;
  text-align: center;
}

/* Always room for six weeks: the dialog is centered, so the buttons above
   would move away from under the finger with every month. */
.days {
  grid-template-rows: repeat(6, 2.75rem);
}

.day {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  appearance: none;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.day:disabled {
  color: rgba(255, 255, 255, 0.42);
  font-weight: 500;
  cursor: default;
}

.day:focus-visible {
  border-radius: 0.75rem;
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: -2px;
}

.number {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2.125rem;
  height: 2.125rem;
  border: 2px solid transparent;
  border-radius: 50%;
  line-height: 1;
}

.day--won .number {
  border-color: #7df0d2;
  background: #7df0d2;
  color: var(--color-ink);
}

.day--late .number {
  border-color: #7df0d2;
}

.day[aria-pressed='true'] .number {
  outline: 3px solid var(--color-selected);
  outline-offset: 1px;
}

.day[aria-current] .number {
  font-weight: 800;
  text-decoration: underline 2px;
  text-underline-offset: 3px;
}

.key {
  display: flex;
  gap: 1.125rem;
  margin: 0.25rem 0 0;
  color: var(--color-text-on-dark-soft);
  font-size: 0.875rem;
}

.key > span {
  display: flex;
  align-items: center;
  gap: 0.4375rem;
}

.key .number {
  width: 0.9375rem;
  height: 0.9375rem;
}

.chosen {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 1rem;
  margin: 0;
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

.play {
  width: 100%;
  margin-top: 0.625rem;
}

/* A phone on its side: the date and Play share a line, which leaves the
   height to the calendar. */
@media (max-height: 430px) {
  .modal-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .chosen {
    flex-direction: column;
    align-items: flex-start;
    line-height: 1.35;
  }

  .play {
    width: auto;
    margin: 0;
  }
}

/* Forced colors remove the background that tells the two marks apart. */
@media (forced-colors: active) {
  .day--won .number {
    background: Highlight;
    color: HighlightText;
    forced-color-adjust: none;
  }
}
</style>
