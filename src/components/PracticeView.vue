<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useGameSounds } from '../composables/useGameSounds'
import { useGuideLanguage } from '../composables/useGuideLanguage'
import { usePracticeGame } from '../composables/usePracticeGame'
import type { Card } from '../domain/cards'
import { getMovingCards, type PileRef } from '../domain/moves'
import { PRACTICE_STEPS } from '../domain/practice'
import { PRACTICE_TEXT } from '../practiceText'
import { useSettingsStore } from '../stores/settings'
import AppIcon from './AppIcon.vue'
import { FACE_UP_GAP } from './boardLayout'
import CardRing, { type Box } from './CardRing.vue'
import GameBoard from './GameBoard.vue'
import LanguageSwitch from './LanguageSwitch.vue'
import MoveDemo, { type Route } from './MoveDemo.vue'
import PracticePrompt from './PracticePrompt.vue'

// Covers the whole screen with a board of its own. The player's game waits
// underneath and is never touched.
defineProps<{
  /** There is a game to go back to, not just a fresh deal. */
  hasGame: boolean
}>()
const emit = defineEmits<{ close: [] }>()

const settings = useSettingsStore()
const language = useGuideLanguage()
const text = computed(() => PRACTICE_TEXT[language.value])

const { game, stepIndex, isStepDone, refusals, nextStep, startOver } = usePracticeGame()
useGameSounds(game)

const move = computed(() => PRACTICE_STEPS[stepIndex.value]!.move)
const stepText = computed(() => text.value.steps[stepIndex.value]!)
const isLastStep = computed(() => stepIndex.value === PRACTICE_STEPS.length - 1)
const isFinished = ref(false)
/** The card has arrived too: what comes next is measured where it lies. */
const hasLanded = computed(() => isStepDone.value && !game.isAnimating)

const rootEl = ref<HTMLElement | null>(null)
const panelEl = ref<HTMLElement | null>(null)
const nextEl = ref<HTMLButtonElement | null>(null)
const board = ref<InstanceType<typeof GameBoard> | null>(null)
useDialogFocus(rootEl, () => emit('close'))

// What the player has taken hold of, against what they should.
const held = computed<PileRef | null>(() => board.value?.held ?? null)
const isRightHeld = computed(() => {
  const from = move.value?.from
  if (!from || held.value?.type !== from.type) return false
  if (from.type !== 'tableau' || held.value.type !== 'tableau') return true
  return held.value.column === from.column && held.value.cardIndex === from.cardIndex
})
/** The 5 on top of the 6 is easily tapped instead, and has nowhere to go
 * alone. */
const isOnlyTopCardHeld = computed(() => {
  const from = move.value?.from
  if (from?.type !== 'tableau' || held.value?.type !== 'tableau') return false
  return held.value.column === from.column && (held.value.cardIndex ?? 0) > (from.cardIndex ?? 0)
})

type Mistake = 'wrongCard' | 'onlyTopCard'
const mistake = ref<Mistake | null>(null)
watch(held, (now) => {
  if (isStepDone.value || !now) return
  if (isRightHeld.value) mistake.value = null
  else makeMistake(isOnlyTopCardHeld.value ? 'onlyTopCard' : 'wrongCard')
})
watch(refusals, () => makeMistake('wrongCard'))
watch([stepIndex, isStepDone], () => (mistake.value = null))

function makeMistake(which: Mistake) {
  mistake.value = which
  playDemoIn(MISTAKE_DELAY_MS, 1)
}

const message = computed(() => {
  if (isStepDone.value) return stepText.value.result
  return mistake.value ? text.value[mistake.value] : stepText.value.task
})

async function goOn() {
  if (isLastStep.value) {
    isFinished.value = true
    return
  }
  nextStep()
  await nextTick()
  find(sourceNames.value[0]!)?.focus({ preventScroll: true })
}

async function practiceAgain() {
  isFinished.value = false
  startOver()
  await nextTick()
  rootEl.value?.focus()
}

// Whoever plays by keyboard goes on from where they are: the board gives the
// focus to the card that moved, and the button is a long way from there.
watch(
  hasLanded,
  (now) => {
    if (now) nextEl.value?.focus({ preventScroll: true })
  },
  { flush: 'post' },
)

// ---- Where to look: a ring around what to take, then around its place. ----

/** As in the data-testid of the board's own buttons. */
const sourceNames = computed(() => {
  if (!move.value) return ['stock-pile']
  return movingCards.value.map((card) => `card-${card.id}`)
})
const movingCards = computed<Card[]>(() => (move.value && getMovingCards(game.state, move.value.from)) ?? [])
const targetName = computed(() => {
  const to = move.value?.to
  if (!to) return null
  const pile = to.type === 'tableau' ? game.state.tableau[to.column]! : game.state.foundations[to.suit]
  const top = pile.at(-1)
  if (top) return `card-${top.id}`
  return to.type === 'tableau' ? `tableau-empty-${to.column}` : `foundation-empty-${to.suit}`
})

type Side = 'below' | 'above' | 'right' | 'left'

const ring = ref<Box | null>(null)
/** Marked from the start where the card isn't shown moving there. */
const target = ref<Box | null>(null)
const label = ref<{ text: string; side: Side; shift: number } | null>(null)
const labelEl = ref<HTMLElement | null>(null)

function find(name: string): HTMLElement | null {
  return rootEl.value?.querySelector<HTMLElement>(`[data-testid="${name}"]`) ?? null
}

function boxAround(names: string[]): Box | null {
  const rects = names.flatMap((name) => find(name)?.getBoundingClientRect() ?? [])
  if (rects.length === 0) return null
  const left = Math.min(...rects.map((rect) => rect.left))
  const top = Math.min(...rects.map((rect) => rect.top))
  return {
    left,
    top,
    width: Math.max(...rects.map((rect) => rect.right)) - left,
    height: Math.max(...rects.map((rect) => rect.bottom)) - top,
  }
}

const isHinting = computed(() => !isStepDone.value && !isFinished.value)
const labelText = computed(() => {
  if (!move.value) return text.value.tapHere
  if (isRightHeld.value) return text.value.toHere
  return movingCards.value.length > 1 ? text.value.theseCards : text.value.thisCard
})

async function placeHints() {
  const isAtTarget = isRightHeld.value && targetName.value !== null
  const names = isAtTarget ? [targetName.value!] : sourceNames.value
  const box = isHinting.value ? boxAround(names) : null
  ring.value = box
  target.value = box && !isAtTarget && targetName.value ? boxAround([targetName.value]) : null
  if (!box) {
    label.value = null
    return
  }
  label.value = { text: labelText.value, side: label.value?.side ?? 'below', shift: 0 }

  await nextTick()
  if (!label.value || !labelEl.value) return
  const center = box.left + box.width / 2
  const half = labelEl.value.offsetWidth / 2 + LABEL_MARGIN_PX
  const bottom = box.top + box.height + LABEL_DISTANCE_PX + labelEl.value.offsetHeight
  const isInTopRow = find(names[0]!)?.closest('.top-row') != null
  let side: Side = 'below'
  // Beside a pile of the top row, where the neighboring places are empty:
  // below it, the label would hide the cards of the columns.
  if (isInTopRow) side = center < window.innerWidth / 2 ? 'right' : 'left'
  else if (panelEl.value && bottom > panelEl.value.getBoundingClientRect().top) side = 'above'
  label.value = {
    ...label.value,
    side,
    shift: Math.min(Math.max(center, half), window.innerWidth - half) - center,
  }
}
const LABEL_MARGIN_PX = 8
/** From the card, across the ring: see --away. */
const LABEL_DISTANCE_PX = 20

// The board measures itself on the frame after a change of size, and closes
// up its columns to fit: look once it is done.
let frame = 0
function placeHintsSoon() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => void placeHints())
  })
}

watch([stepIndex, isHinting, isRightHeld, labelText], placeHints, { flush: 'post' })
watch(() => settings.deckOnRight, placeHintsSoon)

// ---- A see-through copy of the card shows the move. ----

// Twice, then only when nothing happens for a while or after a mistake; any
// touch ends it.
const DEMO_DELAY_MS = 700
const MISTAKE_DELAY_MS = 250
const IDLE_MS = 6000

const demo = ref<{ run: number; times: number; route: Route } | null>(null)
let demoRuns = 0
let demoTimer: ReturnType<typeof setTimeout> | undefined
let isPressed = false

function playDemoIn(delayMs: number, times: number) {
  clearTimeout(demoTimer)
  demoTimer = setTimeout(() => playDemo(times), delayMs)
}

function stopDemo() {
  clearTimeout(demoTimer)
  demo.value = null
}

function playDemo(times: number) {
  if (!isHinting.value || !targetName.value || isPressed || isRightHeld.value) return
  const cards = sourceNames.value.flatMap((name) => find(name)?.getBoundingClientRect() ?? [])
  const end = find(targetName.value)?.getBoundingClientRect()
  const start = cards[0]
  if (!start || !end) return
  const isOnCard = move.value?.to.type === 'tableau' && targetName.value.startsWith('card-')
  demo.value = {
    run: ++demoRuns,
    times,
    route: {
      left: start.left,
      top: start.top,
      x: end.left - start.left,
      y: end.top - start.top + (isOnCard ? end.height * FACE_UP_GAP : 0),
      tops: cards.map((card) => card.top - start.top),
    },
  }
}

function handleDemoEnd() {
  stopDemo()
  playDemoIn(IDLE_MS, 1)
}

watch(
  [stepIndex, isHinting],
  () => {
    stopDemo()
    if (isHinting.value) playDemoIn(DEMO_DELAY_MS, 2)
  },
  { immediate: true },
)

function handlePress() {
  isPressed = true
  stopDemo()
}

function handleRelease() {
  if (!isPressed) return
  isPressed = false
  // A mistake shows it sooner: that is found out after this.
  playDemoIn(IDLE_MS, 1)
}

function handleResize() {
  stopDemo()
  playDemoIn(IDLE_MS, 1)
  placeHintsSoon()
}

// The board rather than the window: turning a phone also changes the margins
// that keep clear of the notch, and in the app those arrive after the
// window's own event.
let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  placeHintsSoon()
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(handleResize)
    resizeObserver.observe(board.value!.$el)
  }
  window.addEventListener('pointerup', handleRelease)
  window.addEventListener('pointercancel', handleRelease)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  stopDemo()
  window.removeEventListener('pointerup', handleRelease)
  window.removeEventListener('pointercancel', handleRelease)
  resizeObserver?.disconnect()
})

const px = (value: number) => `${value}px`
</script>

<template>
  <div
    ref="rootEl"
    class="practice"
    :class="`background-${settings.background}`"
    role="dialog"
    aria-modal="true"
    aria-label="Practice"
    tabindex="-1"
    @pointerdown.capture="handlePress"
    @scroll.capture="placeHintsSoon"
  >
    <header v-if="!isFinished" class="top-bar glass">
      <h2 class="title" :lang="language">{{ text.title }}</h2>
      <LanguageSwitch />
      <button type="button" class="btn btn--quiet skip" :lang="language" @click="emit('close')">{{ text.skip }}</button>
    </header>

    <GameBoard ref="board" :game="game" :inert="isFinished" />

    <MoveDemo
      v-if="demo"
      :key="demo.run"
      :cards="movingCards"
      :route="demo.route"
      :times="demo.times"
      :card-design="settings.cardDesign"
      @animationend="handleDemoEnd"
    />
    <CardRing v-if="target" class="ring--target" :box="target" />
    <CardRing v-if="ring" :box="ring">
      <span
        v-if="label"
        ref="labelEl"
        class="ring-label"
        :class="`ring-label--${label.side}`"
        :style="{ '--shift': px(label.shift) }"
        :lang="language"
        >{{ label.text }}</span
      >
    </CardRing>

    <section v-if="!isFinished" ref="panelEl" class="panel glass glass--deep" aria-label="Instructions">
      <div class="words" role="status" :lang="language">
        <div class="progress" role="img" :aria-label="`Step ${stepIndex + 1} of ${PRACTICE_STEPS.length}`">
          <span
            v-for="(_, index) in PRACTICE_STEPS"
            :key="index"
            :class="{ done: index < stepIndex || (index === stepIndex && isStepDone), current: index === stepIndex }"
          />
        </div>
        <h3 class="step-title">
          <span v-if="isStepDone" class="step-check"><AppIcon name="check" /></span>{{ stepText.title }}
        </h3>
        <p class="message">{{ message }}</p>
      </div>
      <button
        ref="nextEl"
        type="button"
        class="btn next"
        :class="{ 'next--waiting': !hasLanded }"
        :disabled="!hasLanded"
        :lang="language"
        @click="goOn"
      >
        {{ isLastStep ? text.finish : text.next }}
      </button>
    </section>

    <PracticePrompt
      v-else
      label="Practice finished"
      :title="text.end.title"
      :text="text.end.text"
      :accept-label="hasGame ? text.backToGame : text.end.accept"
      :decline-label="text.end.decline"
      @accept="emit('close')"
      @decline="practiceAgain"
      @close="emit('close')"
    />
  </div>
</template>

<style scoped>
.practice {
  /* Instead of the dock: the panel with the instructions. */
  --panel-space: 12rem;
  --board-bottom-space: calc(var(--panel-space) + var(--safe-bottom));
  position: fixed;
  inset: 0;
  z-index: var(--z-blocking-overlay);
  display: flex;
  flex-direction: column;
  padding: var(--safe-top) var(--safe-right) 0 var(--safe-left);
  overflow: hidden;
  color: var(--color-text-on-dark);
}

.top-bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  box-sizing: border-box;
  width: min(100% - 1.5rem, 40rem);
  margin: 0.75rem auto 0;
  padding: 0.375rem 0.375rem 0.375rem 1.25rem;
  border-radius: 999px;
}

.title {
  margin: 0 auto 0 0;
  font-size: 1rem;
  font-weight: 700;
}

.top-bar :deep(.language) {
  padding: 0 0.75rem;
  font-size: 0.875rem;
}

.skip {
  padding-inline: 1rem;
}

/* Only where nothing moves: see below. */
.ring--target {
  display: none;
}

.ring-label {
  --away: calc(100% + 15px);
  position: absolute;
  padding: 0.375rem 0.75rem;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 2px 10px rgba(0, 25, 17, 0.4);
  color: var(--color-ink);
  font-size: 0.875rem;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}

.ring-label::before {
  content: '';
  position: absolute;
  width: 12px;
  height: 12px;
  background: #fff;
  transform: rotate(45deg);
}

.ring-label--below,
.ring-label--above {
  left: 50%;
  transform: translateX(calc(-50% + var(--shift)));
}

.ring-label--below {
  top: var(--away);
}

.ring-label--above {
  bottom: var(--away);
}

.ring-label--below::before,
.ring-label--above::before {
  left: calc(50% - 6px - var(--shift));
}

.ring-label--below::before {
  top: -5px;
}

.ring-label--above::before {
  bottom: -5px;
}

.ring-label--right,
.ring-label--left {
  top: 50%;
  transform: translateY(-50%);
}

.ring-label--right {
  left: var(--away);
}

.ring-label--left {
  right: var(--away);
}

.ring-label--right::before,
.ring-label--left::before {
  top: calc(50% - 6px);
}

.ring-label--right::before {
  left: -5px;
}

.ring-label--left::before {
  right: -5px;
}

.panel {
  position: absolute;
  right: 0;
  bottom: calc(0.75rem + var(--safe-bottom));
  left: 0;
  z-index: var(--z-controls);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  box-sizing: border-box;
  width: min(100% - 1.5rem, 34rem);
  margin-inline: auto;
  padding: 1rem 1.25rem;
  border-radius: 1.75rem;
}

/* The same height for every text, or the button would move. */
.words {
  min-height: 6.75rem;
}

.progress {
  display: flex;
  gap: 0.375rem;
  margin-bottom: 0.75rem;
}

.progress span {
  flex: 1;
  height: 5px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.24);
}

.progress .current {
  background: #fff;
}

.progress .done {
  background: #7df0d2;
}

.step-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 0.25rem;
  font-size: 1.1875rem;
  font-weight: 700;
  line-height: 1.3;
}

.step-check {
  display: grid;
  place-items: center;
  width: 1.375rem;
  height: 1.375rem;
  border-radius: 50%;
  background: #7df0d2;
  color: var(--color-ink);
}

.step-check .app-icon {
  width: 1rem;
  height: 1rem;
  stroke-width: 3;
}

.message {
  margin: 0;
  line-height: 1.5;
}

.words:lang(ja) .message {
  line-height: 1.6;
  line-break: strict;
  word-break: auto-phrase;
}

.next--waiting {
  visibility: hidden;
}

@media (max-width: 360px) {
  .top-bar {
    gap: 0.375rem;
    padding-left: 0.875rem;
  }

  .title {
    font-size: 0.875rem;
  }

  .top-bar :deep(.language) {
    padding: 0 0.5rem;
    font-size: 0.8125rem;
  }

  .skip {
    padding-inline: 0.75rem;
    font-size: 0.875rem;
  }
}

/* Wide enough for the button to stand beside the text, or too low for it to
   stand below. */
@media (min-width: 601px), (max-height: 420px) {
  .practice {
    --panel-space: 9rem;
  }

  .panel {
    flex-direction: row;
    align-items: center;
    gap: 1.25rem;
    width: min(100% - 1.5rem, 44rem);
  }

  .words {
    flex: 1;
    min-height: 5.5rem;
  }

  .next {
    flex: none;
    min-width: 6rem;
  }
}

/* A phone on its side. */
@media (min-width: 601px) and (max-height: 600px), (max-height: 420px) {
  .practice {
    --panel-space: 6.5rem;
    /* Smaller and closer than in the game, for the panel to fit as well.
       In dvh, since a vh in Safari ignores the room its address bar takes. */
    --card-width: clamp(2rem, min((var(--safe-width) - 160px) / 8.92, 12dvh), 4.5rem);
    --card-height: calc(var(--card-width) * 13 / 9);
    --card-gap: calc(var(--card-width) * 0.21);
    --card-radius: calc(var(--card-width) * 0.12);
    --board-margin: 6px;
    --board-row-gap: 0.375rem;
  }

  .top-bar {
    margin-top: 0.375rem;
    padding-block: 0.125rem;
  }

  .panel {
    bottom: calc(0.375rem + var(--safe-bottom));
    padding: 0.625rem 1.25rem;
    border-radius: 1.5rem;
  }

  .words {
    min-height: 4rem;
  }

  .progress {
    margin-bottom: 0.5rem;
  }

  .step-title {
    margin: 0;
    font-size: 1.0625rem;
  }

  .message,
  .words:lang(ja) .message {
    font-size: 0.9375rem;
    line-height: 1.4;
  }
}

/* Nothing moves; both places are marked instead. */
@media (prefers-reduced-motion: reduce) {
  .ring--target {
    display: block;
  }
}
</style>
