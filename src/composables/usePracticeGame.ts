import { computed, onScopeDispose, reactive, ref, shallowRef } from 'vue'
import { stepAnimationMs } from '../animationTiming'
import type { BoardGame } from '../components/boardGame'
import type { GameState } from '../domain/deal'
import type { MoveCommand } from '../domain/moves'
import { applyPracticeStep, createPracticeState, isPracticeMove, PRACTICE_STEPS } from '../domain/practice'

/**
 * A game for the board that only lets through the move being learned. Apart
 * from the player's own: it is never saved, and has no clock, no history and
 * no part in the statistics.
 */
export function usePracticeGame() {
  const state = shallowRef(createPracticeState())
  const stepIndex = ref(0)
  /** The move was made; the player may still be reading about it. */
  const isStepDone = ref(false)
  /** Counts the moves that weren't let through. */
  const refusals = ref(0)
  const gameEpoch = ref(0)

  const isAnimating = ref(false)
  let animationTimer: ReturnType<typeof setTimeout> | undefined
  onScopeDispose(() => clearTimeout(animationTimer))

  function advance() {
    const previous = state.value
    state.value = applyPracticeStep(previous, PRACTICE_STEPS[stepIndex.value]!)
    isStepDone.value = true
    isAnimating.value = true
    clearTimeout(animationTimer)
    animationTimer = setTimeout(() => (isAnimating.value = false), stepAnimationMs(previous, state.value, false))
  }

  function tryStep(isRight: boolean): boolean {
    if (isStepDone.value) return false
    if (isRight) advance()
    else refusals.value += 1
    return isRight
  }

  const doNothing = () => {}
  const game: BoardGame = reactive({
    state: state as unknown as GameState, // unwrapped by reactive()
    gameEpoch,
    isAnimating,
    isAutoCompleting: false,
    isPlayable: computed(() => !isStepDone.value),
    isWon: false,
    isFinishable: false,
    newRecords: [],
    wonDailyStreak: 0,
    wonLateDay: undefined,
    completedMonth: undefined,
    canUndo: false,
    canRedo: false,
    clickStock: () => void tryStep(PRACTICE_STEPS[stepIndex.value]!.move === null),
    move: (command: MoveCommand) => tryStep(isPracticeMove(PRACTICE_STEPS[stepIndex.value]!, command)),
    undo: doNothing,
    redo: doNothing,
    hint: null,
    isFindingHint: false,
    showHint: async () => {},
    clearHint: doNothing,
    pause: doNothing,
    resume: doNothing,
    newGame: doNothing,
    autoComplete: async () => {},
  })

  function nextStep() {
    stepIndex.value += 1
    isStepDone.value = false
  }

  function startOver() {
    clearTimeout(animationTimer)
    isAnimating.value = false
    state.value = createPracticeState()
    stepIndex.value = 0
    isStepDone.value = false
    gameEpoch.value += 1
  }

  return { game, stepIndex, isStepDone, refusals, nextStep, startOver }
}
