// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CARD_MOVE_ANIMATION_MS } from '../animationTiming'
import { emptyState, QUICK_HINT_SEED } from '../testFixtures'
import { createCard } from '../domain/cards'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import GameToolbar from './GameToolbar.vue'

function mountToolbar(sidebarOpen = false) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  const wrapper = mount(GameToolbar, {
    props: { sidebarOpen },
    global: { plugins: [pinia] },
  })
  return { wrapper, store }
}

function newGameButton(wrapper: ReturnType<typeof mount>) {
  return wrapper.get('[aria-label="New Game"]')
}

beforeEach(() => {
  localStorage.clear()
})

describe('GameToolbar', () => {
  describe('discard confirmation', () => {
    it('starts immediately, with no confirmation, when nothing has been moved yet', async () => {
      const { wrapper, store } = mountToolbar()

      await newGameButton(wrapper).trigger('click')

      expect(wrapper.find('.discard-confirm').exists()).toBe(false)
      expect(store.state.moveCount).toBe(0)
    })

    it('asks for confirmation before discarding an in-progress, unfinished game', async () => {
      const { wrapper, store } = mountToolbar()
      store.state = emptyState({ moveCount: 5, status: 'playing' })
      const before = store.state
      await wrapper.vm.$nextTick()

      await newGameButton(wrapper).trigger('click')

      expect(wrapper.find('.discard-confirm').exists()).toBe(true)
      expect(store.state).toBe(before)
    })

    it('switches to a new game once the confirmation is accepted', async () => {
      const { wrapper, store } = mountToolbar()
      store.state = emptyState({ moveCount: 5, status: 'playing' })
      await wrapper.vm.$nextTick()

      await newGameButton(wrapper).trigger('click')
      await wrapper.get('.discard-confirm .prompt-actions button:first-child').trigger('click')

      expect(wrapper.find('.discard-confirm').exists()).toBe(false)
      expect(store.state.moveCount).toBe(0)
    })

    it('keeps the current game and closes the prompt when the confirmation is declined', async () => {
      const { wrapper, store } = mountToolbar()
      store.state = emptyState({ moveCount: 5, status: 'playing' })
      const before = store.state
      await wrapper.vm.$nextTick()

      await newGameButton(wrapper).trigger('click')
      await wrapper.get('.discard-confirm .prompt-actions button:last-child').trigger('click')

      expect(wrapper.find('.discard-confirm').exists()).toBe(false)
      expect(store.state).toBe(before)
    })

    it('starts immediately, with no confirmation, once the game is already won', async () => {
      const { wrapper, store } = mountToolbar()
      store.state = emptyState({ moveCount: 40, status: 'won' })
      await wrapper.vm.$nextTick()

      await newGameButton(wrapper).trigger('click')

      expect(wrapper.find('.discard-confirm').exists()).toBe(false)
      expect(store.state.moveCount).toBe(0)
    })
  })

  it('discard confirmation takes focus, and Escape declines it and returns focus to New', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    store.state = emptyState({ seed: 9, moveCount: 3 })
    const wrapper = mount(GameToolbar, {
      props: { sidebarOpen: false },
      global: { plugins: [pinia] },
      attachTo: document.body,
    })
    const button = newGameButton(wrapper)
    ;(button.element as HTMLElement).focus()
    await button.trigger('click')
    await wrapper.vm.$nextTick()
    expect(document.activeElement?.getAttribute('role')).toBe('alertdialog')

    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(false)
    expect(store.state.seed).toBe(9)
    expect(document.activeElement).toBe(button.element)
    wrapper.unmount()
  })

  describe('header sidebar-open button', () => {
    function toggleButton(wrapper: ReturnType<typeof mount>) {
      return wrapper.get('[aria-controls="app-sidebar"]')
    }

    it('always represents the closed state: aria-expanded false, opening label, menu icon', () => {
      const { wrapper } = mountToolbar(false)
      const toggle = toggleButton(wrapper)

      expect(toggle.attributes('aria-expanded')).toBe('false')
      expect(toggle.attributes('aria-label')).toBe('Open sidebar')
      expect(toggle.attributes('aria-controls')).toBe('app-sidebar')
      expect(toggle.find('[data-icon="menu"]').exists()).toBe(true)
    })

    it('stays mounted (not removed) while the sidebar is open, but is inert', () => {
      const { wrapper } = mountToolbar(true)
      const toggle = toggleButton(wrapper)

      // Not v-if-removed (toggleButton()'s own .get() above already proves
      // it exists) — Sidebar.vue's own panel is what visually covers it in
      // this state (see the component's own comment) — but inert so a
      // keyboard user can't focus or activate a button that's invisible
      // underneath that panel.
      expect(toggle.attributes('inert')).toBeDefined()
    })

    it('is not inert while the sidebar is closed', () => {
      const { wrapper } = mountToolbar(false)

      expect(toggleButton(wrapper).attributes('inert')).toBeUndefined()
    })

    it('emits open-sidebar when clicked', async () => {
      const { wrapper } = mountToolbar(false)

      await toggleButton(wrapper).trigger('click')

      expect(wrapper.emitted('open-sidebar')).toHaveLength(1)
    })
  })

  describe('abbreviated/icon action buttons keep their full accessible name', () => {
    it('labels New, Undo, Redo, Pause, and Auto with their un-abbreviated aria-label', () => {
      const { wrapper } = mountToolbar()

      expect(() => wrapper.get('[aria-label="New Game"]')).not.toThrow()
      expect(() => wrapper.get('[aria-label="Undo"]')).not.toThrow()
      expect(() => wrapper.get('[aria-label="Redo"]')).not.toThrow()
      expect(() => wrapper.get('[aria-label="Pause"]')).not.toThrow()
      expect(() => wrapper.get('[aria-label="Auto Complete"]')).not.toThrow()
    })

    it("relabels Pause's icon button to Resume once the game is paused", async () => {
      const { wrapper, store } = mountToolbar()
      store.pause()
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[aria-label="Pause"]').exists()).toBe(false)
      expect(() => wrapper.get('[aria-label="Resume"]')).not.toThrow()
    })
  })

  describe('New button', () => {
    it('keeps its icon and text in the one button that every screen size uses', () => {
      const { wrapper } = mountToolbar()
      const button = newGameButton(wrapper)

      expect(button.find('[data-icon="plus"]').exists()).toBe(true)
      expect(button.text()).toBe('New game')
    })
  })

  describe('dock', () => {
    // Also stops the clock that a long search looks at to take a break.
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => {
      vi.clearAllTimers()
      vi.useRealTimers()
    })

    it('groups Undo, Redo, Pause, Hint and Auto, the controls a phone shows elsewhere', () => {
      const { wrapper } = mountToolbar()
      const labels = wrapper
        .get('.header-dock[role="group"]')
        .findAll('button')
        .map((button) => button.attributes('aria-label'))

      expect(labels).toEqual(['Undo', 'Redo', 'Pause', 'Hint', 'Auto Complete'])
    })

    it('shows a hint, which is only offered while it can be used', async () => {
      const { wrapper, store } = mountToolbar()
      store.newGame(QUICK_HINT_SEED)
      await wrapper.vm.$nextTick()
      const button = () => wrapper.get('[aria-label="Hint"]')
      await button().trigger('click')
      await wrapper.vm.$nextTick()
      expect(store.hint).not.toBeNull()

      store.clickStock()
      await wrapper.vm.$nextTick()
      expect(button().attributes('disabled')).toBeDefined() // the card is still moving
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()
      expect(button().attributes('disabled')).toBeUndefined()

      store.pause()
      await wrapper.vm.$nextTick()
      expect(button().attributes('disabled')).toBeDefined()
    })

    it('has no Hint button, and is smaller, once hints are turned off', async () => {
      const { wrapper } = mountToolbar()
      expect(wrapper.find('.header-dock--short').exists()).toBe(false)
      useSettingsStore().setHints(false)
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[aria-label="Hint"]').exists()).toBe(false)
      expect(wrapper.find('.header-dock--short').exists()).toBe(true)
    })
  })

  describe('Redo button', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => {
      vi.clearAllTimers()
      vi.useRealTimers()
    })

    it('is disabled until there is something to redo', async () => {
      const { wrapper, store } = mountToolbar()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })
      await wrapper.vm.$nextTick()

      expect(wrapper.get('[aria-label="Redo"]').attributes('disabled')).toBeDefined()

      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      store.undo()
      // Clears the move/undo animation lock so :disabled reflects canRedo
      // alone, same as a real player waiting out the card's transition.
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      expect(wrapper.get('[aria-label="Redo"]').attributes('disabled')).toBeUndefined()
    })

    it('redoes the last undone move when clicked', async () => {
      const { wrapper, store } = mountToolbar()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })
      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      const afterMove = store.state
      store.undo()
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      await wrapper.get('[aria-label="Redo"]').trigger('click')

      expect(store.state).toEqual(afterMove)
    })
  })
})
