// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCard, type Card } from '../domain/cards'
import type { GameState } from '../domain/deal'
import type { Hint } from '../domain/hint'
import { usePracticeGame } from '../composables/usePracticeGame'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import { emptyState, QUICK_HINT_SEED } from '../testFixtures'
import { FACE_UP_GAP } from './boardLayout'
import GameBoard from './GameBoard.vue'
import HintMarks from './HintMarks.vue'

enableAutoUnmount(afterEach)

const WIDTH = 70
const HEIGHT = 100
const PITCH = 80
const COLUMNS_Y = 200

// jsdom has no layout: seven places across, in two rows.
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const rect = (x: number, y: number, width: number, height: number) =>
      ({ x, y, left: x, top: y, width, height, right: x + width, bottom: y + height }) as DOMRect
    const row = this.parentElement
    if (!row || !this.classList.contains('pile-slot')) return rect(0, 0, 0, 0)
    const index = [...row.children].indexOf(this) // the spacer is the third
    return rect(index * PITCH, row.classList.contains('tableau-row') ? COLUMNS_Y : 0, WIDTH, HEIGHT)
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllTimers()
  vi.useRealTimers()
})

const up = (suit: Card['suit'], rank: Card['rank']) => createCard(suit, rank, true)
const down = (suit: Card['suit'], rank: Card['rank']) => createCard(suit, rank, false)

const board = emptyState({
  stock: [down('clubs', 13)],
  waste: [up('hearts', 1)],
  tableau: [
    [down('diamonds', 9), up('spades', 7), up('hearts', 6), up('clubs', 5)],
    [up('diamonds', 8)],
    [up('spades', 13)],
    [],
    [],
    [],
    [],
  ],
})

async function show(hint: Hint, state: GameState = board) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  const wrapper = mount(GameBoard, { global: { plugins: [pinia] } })
  store.state = state
  await nextTick()
  await nextTick()
  store.hint = hint
  await nextTick()
  const box = (selector: string) => {
    const { left, top, width, height } = wrapper.get<HTMLElement>(selector).element.style
    return [left, top, width, height].map(parseFloat)
  }
  const way = () => {
    const { style } = wrapper.get<HTMLElement>('.demo').element
    return ['left', 'top', '--x', '--y'].map((name) => parseFloat(style.getPropertyValue(name)))
  }
  const said = () => wrapper.get('.hint-message').text()
  return { wrapper, store, box, way, said }
}

const run: Hint = {
  type: 'move',
  command: { from: { type: 'tableau', column: 0, cardIndex: 1 }, to: { type: 'tableau', column: 1 } },
}

describe('a hint on the board', () => {
  it('marks all the cards to take and the card they go on, and shows them move there once', async () => {
    const { wrapper, box, way, said } = await show(run)
    const { positions } = wrapper.getComponent(HintMarks).props()
    const top = positions.get('spades-7')!.y
    const last = positions.get('clubs-5')!.y
    expect(top).toBeGreaterThan(COLUMNS_Y)
    expect(last).toBeGreaterThan(top)
    expect(box('.hint-source')).toEqual([0, top, WIDTH, last - top + HEIGHT])
    expect(box('.hint-target')).toEqual([PITCH, COLUMNS_Y, WIDTH, HEIGHT])

    // Onto the 8, leaving its corner in view.
    expect(way()[0]).toBe(0)
    expect(way()[1]).toBe(top)
    expect(way()[2]).toBe(PITCH)
    expect(way()[3]).toBeCloseTo(COLUMNS_Y + FACE_UP_GAP * HEIGHT - top)
    const demo = wrapper.get<HTMLElement>('.demo')
    expect(demo.findAll('.playing-card')).toHaveLength(3)
    expect(demo.element.style.animationIterationCount).toBe('1')
    expect(said()).toBe('Move 7 of Spades to 8 of Diamonds')

    await demo.trigger('animationend')
    expect(wrapper.find('.demo').exists()).toBe(false)
    expect(wrapper.find('.hint-source').exists()).toBe(true)
    expect(wrapper.find('.hint-target').exists()).toBe(true)
  })

  it('marks an empty foundation', async () => {
    const { box, way, said } = await show({
      type: 'move',
      command: { from: { type: 'waste' }, to: { type: 'foundation', suit: 'hearts' } },
    })
    expect(box('.hint-source')).toEqual([PITCH, 0, WIDTH, HEIGHT])
    expect(box('.hint-target')).toEqual([5 * PITCH, 0, WIDTH, HEIGHT])
    expect(way()).toEqual([PITCH, 0, 4 * PITCH, 0])
    expect(said()).toBe('Move A of Hearts to the Hearts foundation')
  })

  it('marks an empty column', async () => {
    const state = { ...board, waste: [up('hearts', 13)] }
    const { box, way, said } = await show(
      { type: 'move', command: { from: { type: 'waste' }, to: { type: 'tableau', column: 4 } } },
      state,
    )
    expect(box('.hint-target')).toEqual([4 * PITCH, COLUMNS_Y, WIDTH, HEIGHT])
    expect(way()).toEqual([PITCH, 0, 3 * PITCH, COLUMNS_Y])
    expect(said()).toBe('Move K of Hearts to empty column 5')
  })

  it('marks the deck alone when it is to be clicked', async () => {
    const { wrapper, box, said } = await show({ type: 'stock' })
    expect(box('.hint-source')).toEqual([0, 0, WIDTH, HEIGHT])
    expect(wrapper.find('.hint-target').exists()).toBe(false)
    expect(wrapper.find('.demo').exists()).toBe(false)
    expect(said()).toBe('Turn over the deck')
  })

  it('says so when the deck has to be turned back over', async () => {
    const { said } = await show({ type: 'stock' }, { ...board, stock: [] })
    expect(said()).toBe('Turn the deck back over')
  })

  it.each<[Hint, string]>([
    [{ type: 'undo', count: 6 }, 'Undo 6 moves to find a way to win'],
    [{ type: 'undo', count: 1 }, 'Undo 1 move to find a way to win'],
    [{ type: 'none' }, 'No sure way found from here'],
  ])('%o is only a message', async (hint, message) => {
    const { wrapper, said } = await show(hint)
    expect(wrapper.find('.ring').exists()).toBe(false)
    expect(said()).toBe(message)
    expect(wrapper.find('.bubble').exists()).toBe(true)
  })

  it('keeps the words for a move out of sight', async () => {
    const { wrapper } = await show(run)
    expect(wrapper.find('.bubble').exists()).toBe(false)
    expect(wrapper.find('.hint-message .visually-hidden').exists()).toBe(true)
  })

  it('says that it is looking', async () => {
    const { store, said } = await show({ type: 'none' })
    store.isFindingHint = true
    await nextTick()
    expect(said()).toBe('Looking for a move…')
  })
})

describe('is over once the player', () => {
  it('selects a card', async () => {
    const { wrapper, store } = await show(run)
    await wrapper.get('[data-testid="card-spades-13"]').trigger('click')
    expect(store.hint).toBeNull()
    expect(wrapper.find('.ring').exists()).toBe(false)
    expect(wrapper.find('.demo').exists()).toBe(false)
  })

  it('taps the empty board', async () => {
    const { wrapper, store } = await show(run)
    await wrapper.get('.board-content').trigger('click')
    expect(store.hint).toBeNull()
  })

  it('drags a card, but not just by touching it', async () => {
    const { wrapper, store } = await show(run)
    const point = (type: string, x: number) => Object.assign(new Event(type, { bubbles: true }), { button: 0, pointerId: 1, clientX: x, clientY: 0 })
    wrapper.get('[data-testid="card-spades-13"]').element.dispatchEvent(point('pointerdown', 0))
    expect(store.hint).not.toBeNull()
    window.dispatchEvent(point('pointermove', 50))
    expect(store.hint).toBeNull()
  })

  it('presses Escape', async () => {
    const { store } = await show(run)
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    window.dispatchEvent(event)
    expect(store.hint).toBeNull()
    expect(event.defaultPrevented).toBe(true)
  })
})

describe('the H key', () => {
  const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }))

  it('asks for a hint', async () => {
    const { store } = await show({ type: 'none' })
    store.newGame(QUICK_HINT_SEED)
    press()
    await vi.advanceTimersByTimeAsync(1000)
    expect(['stock', 'move']).toContain(store.hint?.type)
  })

  it('does nothing while a card is moving, or with hints turned off', async () => {
    const { store } = await show({ type: 'none' })
    store.newGame(QUICK_HINT_SEED)
    store.clickStock()
    press()
    await nextTick()
    await nextTick()
    expect(store.hint).toBeNull()

    await vi.advanceTimersByTimeAsync(1000)
    useSettingsStore().setHints(false)
    press()
    await vi.advanceTimersByTimeAsync(1000)
    expect(store.hint).toBeNull()
  })
})

it('has no part in the practice', () => {
  setActivePinia(createPinia())
  const { game } = usePracticeGame()
  const wrapper = mount(GameBoard, { props: { game } })
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }))
  expect(wrapper.find('.hint-message').exists()).toBe(false)
  expect(game.hint).toBeNull()
})
