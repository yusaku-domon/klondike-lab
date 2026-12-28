import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runInSlices } from './runInSlices'

let now = 0
beforeEach(() => {
  vi.useFakeTimers()
  now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

/** Every step takes that long. */
function* work(steps: number, ms: number, done: number[] = []): Generator<undefined, string> {
  for (let i = 0; i < steps; i++) {
    now += ms
    done.push(i)
    yield
  }
  return 'result'
}
describe('runInSlices', () => {
  it('lets the page do something else before 20 ms are over', async () => {
    const done: number[] = []
    const result = runInSlices(work(30, 1, done))
    expect(done.length).toBeGreaterThan(5)
    expect(done.length).toBeLessThan(20)

    await vi.runAllTimersAsync()
    expect(await result).toBe('result')
    expect(done).toHaveLength(30)
  })

  it('stops once it is given up', async () => {
    const done: number[] = []
    let isGivenUp = false
    const result = runInSlices(work(1000, 5, done), () => isGivenUp)
    await vi.advanceTimersToNextTimerAsync()
    const before = done.length
    isGivenUp = true
    await vi.runAllTimersAsync()

    expect(await result).toBeUndefined()
    expect(done).toHaveLength(before)
  })
})
