import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { PRACTICE_STEPS } from '../domain/practice'
import { usePracticeGame } from './usePracticeGame'

let scope: ReturnType<typeof effectScope>
const setUp = () => scope.run(() => usePracticeGame())!

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

describe('usePracticeGame', () => {
  it('lets through only the move being learned, and counts the others', () => {
    const practice = setUp()
    const before = practice.game.state
    expect(practice.game.move(PRACTICE_STEPS[1]!.move!)).toBe(false)
    expect(practice.game.state).toBe(before)
    expect(practice.refusals.value).toBe(1)

    practice.game.clickStock()
    expect(practice.game.state.waste).toHaveLength(1)
    expect(practice.isStepDone.value).toBe(true)
    expect(practice.refusals.value).toBe(1)
  })

  it('waits for the player to go on before the next move, without calling it a mistake', () => {
    const practice = setUp()
    practice.game.clickStock()
    const after = practice.game.state
    expect(practice.game.isPlayable).toBe(false)
    expect(practice.game.move(PRACTICE_STEPS[1]!.move!)).toBe(false)
    practice.game.clickStock()
    expect(practice.game.state).toBe(after)
    expect(practice.refusals.value).toBe(0)

    practice.nextStep()
    expect(practice.game.isPlayable).toBe(true)
    expect(practice.game.move(PRACTICE_STEPS[1]!.move!)).toBe(true)
  })

  it('is animating until the card has arrived', () => {
    const practice = setUp()
    practice.game.clickStock()
    expect(practice.game.isAnimating).toBe(true)
    vi.advanceTimersByTime(1000)
    expect(practice.game.isAnimating).toBe(false)
  })

  it('starts over with the first deal, as another board', () => {
    const practice = setUp()
    const first = practice.game.state
    const epoch = practice.game.gameEpoch
    practice.game.clickStock()
    practice.nextStep()
    practice.startOver()
    expect(practice.game.state).toEqual(first)
    expect(practice.game.gameEpoch).not.toBe(epoch)
    expect(practice.stepIndex.value).toBe(0)
    expect(practice.isStepDone.value).toBe(false)
    expect(practice.game.isAnimating).toBe(false)
  })
})
