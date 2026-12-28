// @vitest-environment jsdom
import { enableAutoUnmount, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRACTICE_TEXT } from '../practiceText'
import { playSound } from '../soundPlayer'
import { useSettingsStore } from '../stores/settings'
import PracticeView from './PracticeView.vue'

vi.mock('../soundPlayer', () => ({ playSound: vi.fn(), preloadSounds: vi.fn(), wakeSound: vi.fn() }))

enableAutoUnmount(afterEach)
beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.clearAllMocks()
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const en = PRACTICE_TEXT.en
const ja = PRACTICE_TEXT.ja

async function open(hasGame = false) {
  const wrapper = mount(PracticeView, { props: { hasGame }, attachTo: document.body })
  await wait(100)
  return wrapper
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

async function tap(wrapper: VueWrapper, name: string) {
  const button = wrapper.get(`[data-testid="${name}"]`)
  await button.trigger('pointerdown')
  window.dispatchEvent(new Event('pointerup'))
  await button.trigger('click')
}
const message = (wrapper: VueWrapper) => wrapper.get('.message').text()
const label = (wrapper: VueWrapper) => wrapper.find('.ring-label').exists() && wrapper.get('.ring-label').text()
const next = (wrapper: VueWrapper) => wrapper.get<HTMLButtonElement>('.next')
const demo = (wrapper: VueWrapper) => wrapper.find('.demo')

/** What a player taps in each step. */
const TAPS = [
  ['stock-pile'],
  ['card-hearts-5', 'card-clubs-6'],
  ['card-clubs-6', 'card-diamonds-7'],
  ['card-spades-1', 'foundation-empty-spades'],
  ['card-hearts-13', 'tableau-empty-1'],
]

async function doStep(wrapper: VueWrapper, step: number) {
  for (const name of TAPS[step]!) await tap(wrapper, name)
  await wait(1000)
}
async function goToStep(wrapper: VueWrapper, step: number) {
  for (let done = 0; done < step; done += 1) {
    await doStep(wrapper, done)
    await next(wrapper).trigger('click')
    await wait(100)
  }
}

describe('PracticeView', () => {
  it('teaches the five moves, one after the other, each with what came of it', async () => {
    const wrapper = await open()
    const labels = []
    for (const [index, step] of en.steps.entries()) {
      expect(wrapper.get('.step-title').text()).toBe(step.title)
      expect(message(wrapper)).toBe(step.task)
      expect(next(wrapper).element.disabled).toBe(true)
      expect(wrapper.get('.progress').attributes('aria-label')).toBe(`Step ${index + 1} of 5`)
      labels.push(label(wrapper))

      await doStep(wrapper, index)
      expect(message(wrapper)).toBe(step.result)
      expect(wrapper.find('.ring').exists()).toBe(false)
      expect(next(wrapper).element.disabled).toBe(false)
      expect(next(wrapper).text()).toBe(index === 4 ? en.finish : en.next)
      await next(wrapper).trigger('click')
      await wait(100)
    }
    expect(labels).toEqual([en.tapHere, en.thisCard, en.theseCards, en.thisCard, en.thisCard])
    expect(wrapper.get('[aria-label="Practice finished"]').text()).toContain(en.end.title)
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('points at the place once the right card is chosen', async () => {
    const wrapper = await open()
    await goToStep(wrapper, 1)
    expect(label(wrapper)).toBe(en.thisCard)
    await tap(wrapper, 'card-hearts-5')
    await wait(0)
    expect(label(wrapper)).toBe(en.toHere)
    await tap(wrapper, 'card-hearts-5')
    await wait(0)
    expect(label(wrapper)).toBe(en.thisCard)
  })

  it('teaches the two taps even with One-Tap Move on', async () => {
    useSettingsStore().setOneTapMove(true)
    const wrapper = await open()
    await goToStep(wrapper, 1)

    await tap(wrapper, 'card-hearts-5')
    await wait(400)

    expect(next(wrapper).element.disabled).toBe(true)
    expect(wrapper.get('[data-testid="card-hearts-5"]').attributes('aria-pressed')).toBe('true')
    await tap(wrapper, 'card-clubs-6')
    await wait(400)
    expect(next(wrapper).element.disabled).toBe(false)
  })

  it('explains what to do instead of another card, and forgets about it afterwards', async () => {
    const wrapper = await open()
    await goToStep(wrapper, 1)
    await tap(wrapper, 'card-spades-11')
    expect(message(wrapper)).toBe(en.wrongCard)
    await tap(wrapper, 'card-hearts-5')
    expect(message(wrapper)).toBe(en.steps[1]!.task)
    await tap(wrapper, 'card-diamonds-7')
    expect(message(wrapper)).toBe(en.wrongCard)
    expect(next(wrapper).element.disabled).toBe(true)
  })

  it('tells apart the 5 alone from the two cards that move together', async () => {
    const wrapper = await open()
    await goToStep(wrapper, 2)
    await tap(wrapper, 'card-hearts-5')
    expect(message(wrapper)).toBe(en.onlyTopCard)
  })

  it('refuses the deck when a card is to be moved', async () => {
    const wrapper = await open()
    await goToStep(wrapper, 1)
    await tap(wrapper, 'stock-pile')
    expect(message(wrapper)).toBe(en.wrongCard)
    expect(wrapper.find('[data-testid="card-hearts-5"]').exists()).toBe(true)
  })

  describe('the card that shows the move', () => {
    it('is not there for the deck, which is only tapped', async () => {
      const wrapper = await open()
      await wait(20_000)
      expect(demo(wrapper).exists()).toBe(false)
    })

    it('comes twice, then once whenever nothing happens for a while', async () => {
      const wrapper = await open()
      await goToStep(wrapper, 2)
      expect(demo(wrapper).exists()).toBe(false)
      await wait(1000)
      expect(demo(wrapper).findAll('.playing-card')).toHaveLength(2)
      expect(demo(wrapper).attributes('aria-hidden')).toBe('true')
      expect(demo(wrapper).element).toHaveProperty('style.animationIterationCount', '2')

      await demo(wrapper).trigger('animationend')
      await wait(5000)
      expect(demo(wrapper).exists()).toBe(false)
      await wait(1500)
      expect(demo(wrapper).element).toHaveProperty('style.animationIterationCount', '1')
    })

    it('goes away at a touch, and stays away while the right card is held', async () => {
      const wrapper = await open()
      await goToStep(wrapper, 1)
      await wait(1000)
      expect(demo(wrapper).exists()).toBe(true)
      await tap(wrapper, 'card-hearts-5')
      expect(demo(wrapper).exists()).toBe(false)
      await wait(20_000)
      expect(demo(wrapper).exists()).toBe(false)
    })

    it('comes back soon after a mistake', async () => {
      const wrapper = await open()
      await goToStep(wrapper, 1)
      await tap(wrapper, 'card-spades-11')
      expect(demo(wrapper).exists()).toBe(false)
      await wait(500)
      expect(demo(wrapper).exists()).toBe(true)
    })
  })

  it('leads the keyboard from the move to the button, and on to the next card', async () => {
    const wrapper = await open()
    await doStep(wrapper, 0)
    expect(document.activeElement).toBe(next(wrapper).element)
    await next(wrapper).trigger('click')
    await wait(100)
    expect(document.activeElement?.getAttribute('data-testid')).toBe('card-hearts-5')
  })

  it('switches between the languages in the middle of a step', async () => {
    const wrapper = await open()
    await goToStep(wrapper, 1)
    await wrapper.findAll('input[type="radio"]')[1]!.setValue()
    await wait(100)
    expect(message(wrapper)).toBe(ja.steps[1]!.task)
    expect(label(wrapper)).toBe(ja.thisCard)
    expect(wrapper.get('.skip').text()).toBe(ja.skip)
    expect(wrapper.get('.words').attributes('lang')).toBe('ja')
  })

  it('can be left at any time, by the button or Escape', async () => {
    const wrapper = await open()
    await goToStep(wrapper, 2)
    await wrapper.get('.skip').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  it.each([
    [false, en.end.accept],
    [true, en.backToGame],
  ])('ends in the game (one is waiting: %s) or starts again', async (hasGame, accept) => {
    const wrapper = await open(hasGame)
    await goToStep(wrapper, 5)
    const buttons = wrapper.get('[aria-label="Practice finished"]').findAll('button')
    expect(buttons.map((button) => button.text())).toEqual([accept, en.end.decline])

    await buttons[1]!.trigger('click')
    await wait(100)
    expect(message(wrapper)).toBe(en.steps[0]!.task)
    expect(label(wrapper)).toBe(en.tapHere)
    expect(wrapper.element.contains(document.activeElement)).toBe(true)

    await goToStep(wrapper, 5)
    await wrapper.get('[aria-label="Practice finished"] button').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  // In the app, the margins that keep clear of the notch arrive a moment
  // after the turned screen: the board changes once more, without the window.
  it('keeps the ring around the card when the board changes its size', async () => {
    const observers = new Map<Element, () => void>()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: () => void) {}
        observe = (el: Element) => observers.set(el, this.callback)
        disconnect = () => observers.forEach((callback, el) => callback === this.callback && observers.delete(el))
      },
    )
    let left = 10
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(left, 20, 50, 70))
    const wrapper = await open()
    await goToStep(wrapper, 1)
    await wait(1000)
    const ring = () => wrapper.get<HTMLElement>('.ring:not(.ring--target)').element.style.left
    expect([ring(), demo(wrapper).exists()]).toEqual(['10px', true])

    left = 65
    observers.get(wrapper.get('.game-board').element)?.()
    await wait(100)
    expect([ring(), demo(wrapper).exists()]).toEqual(['65px', false])

    wrapper.unmount()
    expect(observers.size).toBe(0)
  })

  it('sounds like the game, if sound is on', async () => {
    const wrapper = await open()
    await doStep(wrapper, 0)
    expect(playSound).not.toHaveBeenCalled()
    await next(wrapper).trigger('click')
    useSettingsStore().setSoundEnabled(true)
    await doStep(wrapper, 1)
    expect(playSound).toHaveBeenCalledTimes(1)
  })

  it('says as much in both languages', () => {
    const shape = (value: unknown): unknown =>
      typeof value === 'object' && value !== null
        ? Object.entries(value).map(([key, part]) => [key, shape(part)])
        : typeof value
    expect(shape(ja)).toEqual(shape(en))
  })
})
