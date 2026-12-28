// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS,
  CARD_MOVE_ANIMATION_MS,
  RECYCLE_STAGGER_MS,
} from '../animationTiming'
import { useDialogFocus } from '../composables/useDialogFocus'
import { emptyState } from '../testFixtures'
import { createCard, RANKS, type Card, type Rank, type Suit } from '../domain/cards'
import type { GameState } from '../domain/deal'
import { isCompleteUniqueDeck } from '../domain/invariants'
import { EMPTY_STATISTICS } from '../domain/statistics'
import { saveGame } from '../persistence/gameStorage'
import { saveStatistics } from '../persistence/statisticsStorage'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import CardAnimationLayer from './CardAnimationLayer.vue'
import GameBoard from './GameBoard.vue'

// A board left behind would go on listening to the keyboard, and its prompt
// would count as an open dialog.
enableAutoUnmount(afterEach)

function mountBoard(options: { attachTo?: HTMLElement } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  const wrapper = mount(GameBoard, { global: { plugins: [pinia] }, ...options })
  return { wrapper, store }
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe('GameBoard', () => {
  it('executes a legal move with two clicks (select, then destination)', async () => {
    const { wrapper, store } = mountBoard()
    store.state = emptyState({ waste: [createCard('spades', 13, true)] })
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="card-spades-13"]').trigger('click')
    await wrapper.get('[data-testid="tableau-empty-0"]').trigger('click')

    expect(store.state.tableau[0]).toEqual([createCard('spades', 13, true)])
    expect(store.state.waste).toEqual([])
  })

  it('puts the chosen back on the face-down cards, which each design has its own of', async () => {
    const { wrapper } = mountBoard()
    const settings = useSettingsStore()
    settings.setCardBack('chevrons')
    settings.setSpatzBack('blue-rings')
    await wrapper.vm.$nextTick()
    const backs = () => {
      const faceDown = wrapper.getComponent(CardAnimationLayer).findAll('.face-down')
      return new Set(faceDown.map((card) => card.classes().find((name) => name.startsWith('back-'))))
    }

    for (const [design, back] of [['saulspatz', 'back-blue-rings'], ['simple', 'back-chevrons']] as const) {
      settings.setCardDesign(design)
      await wrapper.vm.$nextTick()
      expect(backs()).toEqual(new Set([back]))
    }
  })

  it('leaves the board unchanged and keeps the selection on an illegal move', async () => {
    const { wrapper, store } = mountBoard()
    store.state = emptyState({ waste: [createCard('hearts', 5, true)] })
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="card-hearts-5"]').trigger('click')
    await wrapper.get('[data-testid="tableau-empty-0"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(store.state.waste).toEqual([createCard('hearts', 5, true)])
    expect(store.state.tableau[0]).toEqual([])
    expect(wrapper.get('[data-testid="card-hearts-5"]').attributes('aria-pressed')).toBe('true')
  })

  it('shows and clears selection when the same card is clicked twice', async () => {
    const { wrapper, store } = mountBoard()
    store.state = emptyState({ waste: [createCard('hearts', 5, true)] })
    await wrapper.vm.$nextTick()

    const card = () => wrapper.get('[data-testid="card-hearts-5"]')
    await card().trigger('click')
    expect(card().attributes('aria-pressed')).toBe('true')

    await card().trigger('click')
    expect(card().attributes('aria-pressed')).toBe('false')
  })

  it('shows the final time on the win banner the way the header does', async () => {
    const { wrapper, store } = mountBoard()
    store.state = emptyState({ status: 'won', score: 815, elapsedSeconds: 754, moveCount: 132, seed: 7 })
    await wrapper.vm.$nextTick()

    const stats = wrapper.get('.win-banner').findAll('dl > div').map((stat) => [
      stat.get('dt').text(),
      stat.get('dd').text(),
    ])
    expect(stats).toEqual([['Score', '815'], ['Time', '12:34'], ['Moves', '132'], ['Seed', '7']])
  })

  it('marks the results of a win that are new records', async () => {
    saveStatistics(1, { ...EMPTY_STATISTICS, wins: 1, bestSeconds: 300, highScore: 900, fewestMoves: 200 })
    const { wrapper, store } = mountBoard()
    const complete = (suit: Suit, upTo: number) =>
      RANKS.filter((rank) => rank <= upTo).map((rank) => createCard(suit, rank, true))
    store.state = emptyState({
      waste: [createCard('spades', 13, true)],
      foundations: {
        clubs: complete('clubs', 13),
        diamonds: complete('diamonds', 13),
        hearts: complete('hearts', 13),
        spades: complete('spades', 12),
      },
      elapsedSeconds: 240,
      moveCount: 130,
    })
    store.move({ from: { type: 'waste' }, to: { type: 'foundation', suit: 'spades' } })
    await wrapper.vm.$nextTick()

    const marked = wrapper
      .get('.win-banner')
      .findAll('dl > div')
      .filter((stat) => stat.text().includes('New record'))
    expect(marked.map((stat) => stat.get('dt').text())).toEqual(['Time', 'Moves'])
  })

  it('shows a win banner and locks out further input once the game is won', async () => {
    const { wrapper, store } = mountBoard()
    store.state = emptyState({
      foundations: {
        clubs: RANKS.map((rank) => createCard('clubs', rank, true)),
        diamonds: RANKS.map((rank) => createCard('diamonds', rank, true)),
        spades: RANKS.map((rank) => createCard('spades', rank, true)),
        hearts: RANKS.slice(0, 12).map((rank) => createCard('hearts', rank, true)),
      },
      tableau: [[createCard('hearts', 13, true)], [], [], [], [], [], []],
    })
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="card-hearts-13"]').trigger('click')
    await wrapper.get('[data-testid="card-hearts-12"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(store.isWon).toBe(true)
    expect(wrapper.find('.win-banner').exists()).toBe(true)

    const moveCountAfterWin = store.state.moveCount
    await wrapper.get('[data-testid="stock-pile"]').trigger('click')

    expect(store.state.moveCount).toBe(moveCountAfterWin)
  })

  it('hides every card and pile while paused, and blocks card operations', async () => {
    const { wrapper, store } = mountBoard()
    store.state = emptyState({ stock: [createCard('spades', 13, false)] })
    await wrapper.vm.$nextTick()

    store.pause()
    await wrapper.vm.$nextTick()

    // Hidden, not merely covered: that also keeps the cards from keyboard
    // focus and screen readers. Still rendered, so the layout holds still.
    const hidden = () =>
      ['.top-row', '.tableau-row', '.card-animation-layer'].map(
        (selector) => wrapper.get<HTMLElement>(selector).element.style.visibility,
      )
    expect(hidden()).toEqual(['hidden', 'hidden', 'hidden'])
    expect(wrapper.find('.pause-overlay').exists()).toBe(true)

    // Clicking a pile has no effect while paused either.
    await wrapper.get('[data-testid="stock-pile"]').trigger('click')
    expect(store.state.stock).toHaveLength(1)

    // Resuming is done from GameToolbar.vue's header button or
    // MobilePlayBar.vue's own button, not from this overlay — it carries
    // no button of its own (see the "Paused" text-only assertion below).
    store.resume()
    await wrapper.vm.$nextTick()

    expect(store.state.status).toBe('playing')
    expect(wrapper.find('.pause-overlay').exists()).toBe(false)
    expect(hidden()).toEqual(['', '', ''])
  })

  it('the pause overlay has no button of its own — just the "Paused" text', async () => {
    const { wrapper, store } = mountBoard()
    store.pause()
    await wrapper.vm.$nextTick()

    const overlay = wrapper.get('.pause-overlay')
    expect(overlay.text()).toBe('Paused')
    expect(overlay.findAll('button')).toHaveLength(0)
  })

  it('clears a leftover selection when a new game starts, even though the new deal reuses the same pile shape', async () => {
    const { wrapper, store } = mountBoard()
    // Tableau column 6 always ends at cardIndex 6 in any fresh deal, so a
    // stale selection there would otherwise keep resolving to a
    // real-looking (but entirely different) card in the new game.
    store.state = emptyState({
      tableau: [[], [], [], [], [], [], [createCard('spades', 9, true)]],
    })
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="card-spades-9"]').trigger('click')
    expect(wrapper.get('[data-testid="card-spades-9"]').attributes('aria-pressed')).toBe('true')

    store.newGame()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.playing-card.selected').exists()).toBe(false)
  })

  // Real focus lands on the invisible interactive card; the ring has to be
  // drawn on its visible copy in CardAnimationLayer to be seen at all.
  describe('keyboard focus ring', () => {
    let unmount = () => {}
    let usingKeyboard = true

    // jsdom only approximates :focus-visible, with internal state that
    // makes repeated or programmatic checks unreliable. Decide it here
    // instead; the real heuristic is the browser's own business.
    beforeEach(() => {
      usingKeyboard = true
      const realMatches = Element.prototype.matches
      vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
        if (selector !== ':focus-visible') return realMatches.call(this, selector)
        return usingKeyboard && this === document.activeElement
      })
    })

    afterEach(() => {
      unmount()
      vi.restoreAllMocks()
    })

    async function mountAttached(state: GameState) {
      const pinia = createPinia()
      setActivePinia(pinia)
      const store = useGameStore()
      const wrapper = mount(GameBoard, { global: { plugins: [pinia] }, attachTo: document.body })
      unmount = () => wrapper.unmount()
      store.state = state
      await wrapper.vm.$nextTick()
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      const focus = async (testId: string) => {
        wrapper.get<HTMLElement>(`[data-testid="${testId}"]`).element.focus()
        await wrapper.vm.$nextTick()
      }
      const ringed = () =>
        wrapper.findAll('.card-animation-layer .focused').map((card) => card.attributes('aria-label'))
      return { wrapper, store, focus, ringed }
    }

    it('shows on the visible copy of the focused card only, and follows focus', async () => {
      const { focus, ringed } = await mountAttached(
        emptyState({
          waste: [createCard('hearts', 5, true)],
          stock: [createCard('clubs', 2, false)],
          tableau: [[createCard('spades', 9, true)], [], [], [], [], [], []],
        }),
      )
      expect(ringed()).toEqual([])

      await focus('card-hearts-5')
      expect(ringed()).toEqual(['5 of Hearts'])

      await focus('card-spades-9')
      expect(ringed()).toEqual(['9 of Spades'])

      await focus('stock-pile')
      expect(ringed()).toEqual([])
    })

    it('is not shown when focus came from a mouse click', async () => {
      usingKeyboard = false
      const { focus, ringed } = await mountAttached(
        emptyState({ waste: [createCard('hearts', 5, true)] }),
      )

      await focus('card-hearts-5')

      expect(document.activeElement?.getAttribute('data-testid')).toBe('card-hearts-5')
      expect(ringed()).toEqual([])
    })

    it('stays with a card that was moved, since focus is restored to it', async () => {
      const { wrapper, store, focus, ringed } = await mountAttached(
        emptyState({
          waste: [createCard('spades', 13, true)],
          // A face-down card, so the auto-complete prompt doesn't open.
          tableau: [[], [createCard('clubs', 3, false), createCard('hearts', 9, true)], [], [], [], [], []],
        }),
      )
      await focus('card-spades-13')
      await wrapper.get('[data-testid="card-spades-13"]').trigger('click')
      await wrapper.get('[data-testid="tableau-empty-0"]').trigger('click')
      await wrapper.vm.$nextTick()
      await wrapper.vm.$nextTick()

      expect(store.state.tableau[0]).toHaveLength(1)
      expect(ringed()).toEqual(['K of Spades'])
    })

    it('does not linger when the focused card is re-rendered elsewhere and loses focus', async () => {
      const { wrapper, store, focus, ringed } = await mountAttached(
        emptyState({ waste: [createCard('spades', 13, true)] }),
      )
      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      await wrapper.vm.$nextTick()
      await focus('card-spades-13')
      expect(ringed()).toEqual(['K of Spades'])

      // Removing a focused element fires no focusout, so this can't rely
      // on focus events alone.
      store.undo()
      await wrapper.vm.$nextTick()
      await wrapper.vm.$nextTick()

      expect(document.activeElement).toBe(document.body)
      expect(ringed()).toEqual([])
    })
  })

  describe('clicking a blank part of the board', () => {
    async function mountWithSelection() {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        waste: [createCard('hearts', 5, true)],
        tableau: [[createCard('clubs', 3, false), createCard('spades', 9, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.get('[data-testid="card-hearts-5"]').trigger('click')
      const isSelected = () =>
        wrapper.get('[data-testid="card-hearts-5"]').attributes('aria-pressed') === 'true'
      expect(isSelected()).toBe(true)
      return { wrapper, store, isSelected }
    }

    it.each(['.game-board', '.spacer', '.tableau-row', '.tableau-column'])(
      'clears the selection (%s)',
      async (selector) => {
        const { wrapper, store, isSelected } = await mountWithSelection()
        const before = store.state

        await wrapper.get(selector).trigger('click')

        expect(isSelected()).toBe(false)
        expect(store.state).toBe(before)
      },
    )

    it('keeps the selection when the click lands on a face-down card, which is not blank', async () => {
      const { wrapper, isSelected } = await mountWithSelection()

      await wrapper.get('[data-testid="card-clubs-3"]').trigger('click')

      expect(isSelected()).toBe(true)
    })

    it('ignores the click while paused, like all other board input', async () => {
      const { wrapper, store, isSelected } = await mountWithSelection()
      store.pause()
      await wrapper.vm.$nextTick()

      await wrapper.get('.pause-overlay').trigger('click')

      expect(isSelected()).toBe(true)
    })
  })

  describe('clearing a leftover selection when cards move under it', () => {
    // A selection is a pile position, not a card, so without clearing it
    // would silently carry over to whichever card lands there next.
    async function drawTwice() {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        stock: [
          createCard('diamonds', 2, false),
          createCard('hearts', 5, false),
          createCard('clubs', 9, false),
        ],
      })
      store.clickStock()
      store.clickStock()
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()
      return { wrapper, store }
    }

    const isPressed = (wrapper: ReturnType<typeof mountBoard>['wrapper'], id: string) =>
      wrapper.get(`[data-testid="card-${id}"]`).attributes('aria-pressed')

    it('clears it on undo, instead of selecting the card the undo exposes', async () => {
      const { wrapper, store } = await drawTwice()
      await wrapper.get('[data-testid="card-hearts-5"]').trigger('click')
      expect(isPressed(wrapper, 'hearts-5')).toBe('true')

      store.undo()
      await wrapper.vm.$nextTick()

      expect(isPressed(wrapper, 'clubs-9')).toBe('false')
      expect(wrapper.find('.playing-card.selected').exists()).toBe(false)
    })

    it('clears it on redo', async () => {
      const { wrapper, store } = await drawTwice()
      store.undo()
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()
      await wrapper.get('[data-testid="card-clubs-9"]').trigger('click')
      expect(isPressed(wrapper, 'clubs-9')).toBe('true')

      store.redo()
      await wrapper.vm.$nextTick()

      expect(isPressed(wrapper, 'hearts-5')).toBe('false')
      expect(wrapper.find('.playing-card.selected').exists()).toBe(false)
    })

    it('clears it when drawing from the stock', async () => {
      const { wrapper } = await drawTwice()
      await wrapper.get('[data-testid="card-hearts-5"]').trigger('click')

      await wrapper.get('[data-testid="stock-pile"]').trigger('click')

      expect(isPressed(wrapper, 'diamonds-2')).toBe('false')
      expect(wrapper.find('.playing-card.selected').exists()).toBe(false)
    })

    it('clears it when recycling the waste back into the stock', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        waste: [createCard('clubs', 9, true)],
        tableau: [[createCard('hearts', 5, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.get('[data-testid="card-hearts-5"]').trigger('click')
      expect(isPressed(wrapper, 'hearts-5')).toBe('true')

      await wrapper.get('[data-testid="stock-pile"]').trigger('click')

      expect(store.state.waste).toEqual([])
      expect(isPressed(wrapper, 'hearts-5')).toBe('false')
    })

    it('keeps it while no card moves: clock ticks and pause/resume', async () => {
      const { wrapper, store } = await drawTwice()
      await wrapper.get('[data-testid="card-hearts-5"]').trigger('click')

      const elapsedBefore = store.state.elapsedSeconds
      vi.advanceTimersByTime(2000)
      await wrapper.vm.$nextTick()
      expect(store.state.elapsedSeconds).toBe(elapsedBefore + 2)
      expect(isPressed(wrapper, 'hearts-5')).toBe('true')

      store.pause()
      await wrapper.vm.$nextTick()
      store.resume()
      await wrapper.vm.$nextTick()
      expect(isPressed(wrapper, 'hearts-5')).toBe('true')
    })
  })

  describe('auto-complete prompt', () => {
    const descendingRanks = [...RANKS].reverse()

    function almostFullyRevealedState(): GameState {
      return emptyState({
        tableau: [
          descendingRanks.map((rank) => createCard('clubs', rank, true)),
          descendingRanks.map((rank) => createCard('diamonds', rank, true)),
          descendingRanks.map((rank) => createCard('hearts', rank, true)),
          descendingRanks.map((rank) => createCard('spades', rank, true)),
          [],
          [],
          [],
        ],
      })
    }

    it('appears the moment the board becomes fully revealed', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        tableau: [[createCard('clubs', 1, false)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.auto-complete-prompt').exists()).toBe(false)

      store.state = almostFullyRevealedState()
      await wrapper.vm.$nextTick()

      expect(wrapper.find('.auto-complete-prompt').exists()).toBe(true)
    })

    it('appears even while the stock/waste still have cards, as long as the tableau is fully revealed', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        tableau: [[createCard('clubs', 1, false)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      store.state = emptyState({
        stock: [createCard('spades', 5, false)],
        waste: [createCard('spades', 1, true)],
        tableau: [[createCard('clubs', 1, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      expect(wrapper.find('.auto-complete-prompt').exists()).toBe(true)
    })

    it('YES hides the prompt immediately, then runs the cascade to completion', async () => {
      const { wrapper, store } = mountBoard()
      store.state = almostFullyRevealedState()
      await wrapper.vm.$nextTick()

      await wrapper.get('.auto-complete-prompt button:first-child').trigger('click')
      await wrapper.vm.$nextTick()

      // The prompt itself closes right away — it doesn't wait for the
      // (multi-second) cascade to actually finish.
      expect(wrapper.find('.auto-complete-prompt').exists()).toBe(false)
      expect(store.isWon).toBe(false)

      await vi.advanceTimersByTimeAsync(52 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      expect(store.isWon).toBe(true)
    })

    it('NO only hides the prompt; the manual button stays available', async () => {
      const { wrapper, store } = mountBoard()
      store.state = almostFullyRevealedState()
      await wrapper.vm.$nextTick()

      await wrapper.get('.auto-complete-prompt button:last-child').trigger('click')
      await wrapper.vm.$nextTick()

      expect(wrapper.find('.auto-complete-prompt').exists()).toBe(false)
      expect(store.state.foundations.clubs).toEqual([])
      expect(store.canAutoComplete).toBe(true)
    })

    it('does not reappear after being dismissed just from pausing and resuming', async () => {
      const { wrapper, store } = mountBoard()
      store.state = almostFullyRevealedState()
      await wrapper.vm.$nextTick()
      await wrapper.get('.auto-complete-prompt button:last-child').trigger('click')

      store.pause()
      await wrapper.vm.$nextTick()
      store.resume()
      await wrapper.vm.$nextTick()

      expect(wrapper.find('.auto-complete-prompt').exists()).toBe(false)
    })

    describe('with three cards at a time', () => {
      const complete = (suit: Suit, upTo = 13) => RANKS.slice(0, upTo).map((rank) => createCard(suit, rank, true))
      const board = (overrides: Partial<GameState>) =>
        emptyState({
          drawCount: 3,
          foundations: { clubs: complete('clubs'), diamonds: complete('diamonds'), hearts: complete('hearts'), spades: complete('spades', 10) },
          ...overrides,
        })
      const face = (rank: Rank, faceUp = true) => createCard('spades', rank, faceUp)
      const isAsking = (wrapper: ReturnType<typeof mountBoard>['wrapper']) => wrapper.find('.auto-complete-prompt').exists()

      it('waits for a board that can be won, and asks once', async () => {
        const { wrapper, store } = mountBoard()
        // The jack comes up under the king and the queen: no way out.
        store.state = board({ stock: [face(12, false), face(13, false), face(11, false)] })
        await wrapper.vm.$nextTick()
        expect(isAsking(wrapper)).toBe(false)

        const winnable = () => board({ stock: [face(11, false), face(12, false), face(13, false)] })
        store.state = winnable()
        await wrapper.vm.$nextTick()
        expect(isAsking(wrapper)).toBe(true)
        await wrapper.get('.auto-complete-prompt button:last-child').trigger('click')

        store.state = board({ stock: [face(12, false), face(13, false), face(11, false)] })
        await wrapper.vm.$nextTick()
        store.state = winnable()
        await wrapper.vm.$nextTick()
        expect(isAsking(wrapper)).toBe(false)

        // Another game, or an undo to where a card was still face down.
        store.state = board({ tableau: [[face(13, false), face(12)], [], [], [], [], [], []] })
        await wrapper.vm.$nextTick()
        store.state = winnable()
        await wrapper.vm.$nextTick()
        expect(isAsking(wrapper)).toBe(true)
      })
    })

    it('appears on mount for a game restored from localStorage that was already fully revealed when saved', async () => {
      // Simulates quitting right after revealing the last tableau card (or
      // even mid-cascade with stock/waste still holding cards) and coming
      // back later: there is no false→true transition to observe here
      // since the board is revealed from the very first tick, so this only
      // works if the prompt watch also checks the state it starts with.
      localStorage.clear()
      // Alternating colors, unlike almostFullyRevealedState()'s single-suit
      // columns, which real play can't produce and loadGame() rejects.
      const run = (odd: Suit, even: Suit) =>
        descendingRanks.map((rank) => createCard(rank % 2 === 1 ? odd : even, rank, true))
      saveGame(
        emptyState({
          tableau: [
            run('clubs', 'diamonds'),
            run('diamonds', 'clubs'),
            run('hearts', 'spades'),
            run('spades', 'hearts'),
            [],
            [],
            [],
          ],
        }),
      )

      const { wrapper, store } = mountBoard()
      await wrapper.vm.$nextTick()

      expect(store.canAutoComplete).toBe(true)
      expect(wrapper.find('.auto-complete-prompt').exists()).toBe(true)
    })

    it('does not appear on mount for a freshly restored game that still has a face-down tableau card', async () => {
      localStorage.clear()
      saveGame(
        emptyState({
          tableau: [[createCard('clubs', 1, false)], [], [], [], [], [], []],
        }),
      )

      const { wrapper, store } = mountBoard()
      await wrapper.vm.$nextTick()

      expect(store.canAutoComplete).toBe(false)
      expect(wrapper.find('.auto-complete-prompt').exists()).toBe(false)
    })
  })

  it('auto-complete prompt takes focus from the card just moved, and Escape declines and gives it back', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useGameStore()
    const wrapper = mount(GameBoard, { global: { plugins: [pinia] }, attachTo: document.body })
    // Moving the ace off the column flips the last face-down card.
    store.state = emptyState({
      tableau: [[createCard('hearts', 9, false), createCard('clubs', 1, true)], [], [], [], [], [], []],
    })
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="card-clubs-1"]').trigger('click')
    await wrapper.get('[data-testid="foundation-empty-clubs"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    expect(document.activeElement?.getAttribute('role')).toBe('alertdialog')

    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.auto-complete-prompt').exists()).toBe(false)
    expect(store.canAutoComplete).toBe(true)
    expect(document.activeElement?.getAttribute('data-testid')).toBe('card-clubs-1')
    wrapper.unmount()
  })

  describe('input lock during move animation', () => {
    it('ignores a second click while the previous move is still animating, then accepts input again', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        // A face-down tableau card keeps isFullyRevealed false (it no
        // longer looks at the stock at all), so the unrelated
        // auto-complete prompt (which would itself block board clicks)
        // never appears and confounds this test.
        waste: [createCard('spades', 13, true)],
        tableau: [[], [createCard('hearts', 13, true)], [], [], [], [], [createCard('clubs', 9, false)]],
      })
      await wrapper.vm.$nextTick()

      // First move: waste King -> empty column 0.
      await wrapper.get('[data-testid="card-spades-13"]').trigger('click')
      await wrapper.get('[data-testid="tableau-empty-0"]').trigger('click')
      expect(store.state.tableau[0]).toEqual([createCard('spades', 13, true)])
      expect(store.isAnimating).toBe(true)

      // Second, otherwise-legal move attempted mid-animation must be ignored.
      await wrapper.get('[data-testid="card-hearts-13"]').trigger('click')
      await wrapper.get('[data-testid="tableau-empty-2"]').trigger('click')
      await wrapper.vm.$nextTick()
      expect(store.state.tableau[1]).toEqual([createCard('hearts', 13, true)])
      expect(store.state.tableau[2]).toEqual([])

      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()
      expect(store.isAnimating).toBe(false)

      // Now the same move is accepted.
      await wrapper.get('[data-testid="card-hearts-13"]').trigger('click')
      await wrapper.get('[data-testid="tableau-empty-2"]').trigger('click')
      expect(store.state.tableau[1]).toEqual([])
      expect(store.state.tableau[2]).toEqual([createCard('hearts', 13, true)])
    })

    it('also ignores stock clicks while animating', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        stock: [createCard('clubs', 1, false), createCard('clubs', 2, false)],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="stock-pile"]').trigger('click')
      expect(store.state.waste).toHaveLength(1)

      await wrapper.get('[data-testid="stock-pile"]').trigger('click')
      expect(store.state.waste).toHaveLength(1)

      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.get('[data-testid="stock-pile"]').trigger('click')
      expect(store.state.waste).toHaveLength(2)
    })
  })

  describe('moved card stays above other piles while animating', () => {
    it('elevates the moved card above a deeper stationary pile during the transition, then drops back afterward', async () => {
      const { wrapper, store } = mountBoard()
      const deepColumn = [
        createCard('clubs', 10, true),
        createCard('hearts', 9, true),
        createCard('clubs', 8, true),
        createCard('hearts', 7, true),
      ]
      store.state = emptyState({
        waste: [createCard('spades', 1, true)],
        tableau: [deepColumn, [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-spades-1"]').trigger('click')
      await wrapper.get('[data-testid="foundation-empty-spades"]').trigger('click')
      await wrapper.vm.$nextTick()

      const findZIndex = (ariaLabel: string) => {
        const wrapperDiv = wrapper
          .findAll('.card-wrapper')
          .find((w) => w.find(`[aria-label*="${ariaLabel}"]`).exists())
        return Number(wrapperDiv?.attributes('style')?.match(/z-index:\s*(-?\d+)/)?.[1])
      }

      expect(findZIndex('A of Spades')).toBeGreaterThan(findZIndex('7 of Hearts'))

      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      expect(findZIndex('A of Spades')).toBeLessThan(findZIndex('7 of Hearts'))
    })
  })

  // The card that is seen takes a moment to get there, while the pile holds it
  // at once: without its frame, the place would be gone until the card lands.
  describe('the frame of a place while a card is on its way to it', () => {
    const PLACES = '.top-row > .pile-slot, .tableau-row > .pile-slot'
    const WASTE = 1
    const CLUBS = 2
    const COLUMN_1 = 6

    it.each([
      {
        name: 'the waste, for the first card drawn',
        state: { stock: [createCard('clubs', 5), createCard('hearts', 9)] },
        act: (store: ReturnType<typeof useGameStore>) => store.clickStock(),
        place: WASTE,
        card: 'hearts-9',
      },
      {
        name: 'a foundation, for an ace',
        state: { waste: [createCard('clubs', 1, true)] },
        act: (store: ReturnType<typeof useGameStore>) =>
          store.move({ from: { type: 'waste' }, to: { type: 'foundation', suit: 'clubs' } }),
        place: CLUBS,
        card: 'clubs-1',
      },
      {
        name: 'a column, for a king',
        state: { waste: [createCard('spades', 13, true)] },
        act: (store: ReturnType<typeof useGameStore>) =>
          store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } }),
        place: COLUMN_1,
        card: 'spades-13',
      },
    ])('stays in $name', async ({ state, act, place, card }) => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState(state)
      await wrapper.vm.$nextTick()
      const slot = () => wrapper.findAll(PLACES)[place]!
      const looks = () => slot().get('.empty-slot').element.innerHTML
      const before = looks()

      act(store)
      await wrapper.vm.$nextTick()

      expect(slot().find(`[data-testid="card-${card}"]`).exists()).toBe(true)
      expect(slot().findAll('.empty-slot')).toHaveLength(1)
      expect(looks()).toBe(before)
      // It is only a picture now: the card is what can be used.
      expect(slot().get('.empty-slot').element.tagName).toBe('DIV')
      expect(slot().get('.empty-slot').attributes('aria-hidden')).toBe('true')
      expect(slot().findAll('button')).toHaveLength(1)

      // Once there, the card is all there is to see: it doesn't quite hide a
      // frame below it, least of all when it is selected or an image.
      await vi.advanceTimersByTimeAsync(CARD_MOVE_ANIMATION_MS)
      expect(slot().find('.empty-slot').exists()).toBe(false)
    })

    // The first move after the start can take a while to get going. jsdom knows
    // nothing of transitions, so this one is made up.
    it('waits for a card that set off late', async () => {
      class CSSTransition {}
      vi.stubGlobal('CSSTransition', CSSTransition)
      let running: unknown[] = [new CSSTransition()]
      HTMLElement.prototype.getAnimations = () => running as Animation[]
      try {
        const { wrapper, store } = mountBoard()
        store.state = emptyState({ stock: [createCard('clubs', 5), createCard('hearts', 9)] })
        await wrapper.vm.$nextTick()
        store.clickStock()
        await vi.advanceTimersByTimeAsync(CARD_MOVE_ANIMATION_MS + 200)
        expect(wrapper.findAll(PLACES)[WASTE]!.find('.occupied').exists()).toBe(true)

        // Something else that moves, like a hint, is no reason to wait.
        running = [{}]
        await vi.advanceTimersByTimeAsync(50)
        expect(wrapper.find('.occupied').exists()).toBe(false)
      } finally {
        Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
        vi.unstubAllGlobals()
      }
    })

    it('is not there below a card that stays', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        stock: [createCard('clubs', 5), createCard('hearts', 9)],
        tableau: [[createCard('spades', 4), createCard('spades', 13, true)], [], [], [], [], [], []],
      })
      store.clickStock()
      await vi.advanceTimersByTimeAsync(CARD_MOVE_ANIMATION_MS)
      const frames = () =>
        wrapper.findAll(PLACES).flatMap((slot, i) => (slot.find('.empty-slot').exists() ? [i] : []))
      const [stock, ...foundationsAndColumns] = [0, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12]
      expect(frames()).toEqual([stock, ...foundationsAndColumns])

      // Neither the first card of the waste nor the back in the column leaves.
      store.clickStock()
      await wrapper.vm.$nextTick()
      expect(frames()).toEqual([stock, ...foundationsAndColumns])
      await vi.advanceTimersByTimeAsync(CARD_MOVE_ANIMATION_MS)
      store.move({ from: { type: 'tableau', column: 0, cardIndex: 1 }, to: { type: 'tableau', column: 1 } })
      await wrapper.vm.$nextTick()
      expect(frames()).toEqual([stock, ...foundationsAndColumns])
      expect(wrapper.findAll(PLACES)[7]!.find('.occupied').exists()).toBe(true)
      expect(wrapper.findAll(PLACES)[COLUMN_1]!.find('.occupied').exists()).toBe(false)
    })

    it('is there while a new game is dealt, except where a card happens to stay', async () => {
      const { wrapper, store } = mountBoard()
      expect(wrapper.findAll('.occupied')).toHaveLength(0)
      store.newGame(4)
      await vi.advanceTimersByTimeAsync(CARD_MOVE_ANIMATION_MS)
      const before = store.state.tableau
      store.newGame(5)
      await wrapper.vm.$nextTick()
      const stays = store.state.tableau.map((column, c) => column.some(({ id }, i) => before[c]![i]?.id === id))
      expect(stays.filter((stay) => !stay).length).toBeGreaterThan(3)
      expect(wrapper.findAll('.tableau-row > .pile-slot').map((slot) => slot.find('.occupied').exists())).toEqual(
        stays.map((stay) => !stay),
      )
      await vi.advanceTimersByTimeAsync(CARD_MOVE_ANIMATION_MS)
      expect(wrapper.findAll('.occupied')).toHaveLength(0)
    })
  })

  describe('putting the waste back', () => {
    // The layer draws the cards in suit and rank order, clubs first.
    const styleOf = (wrapper: ReturnType<typeof mount>, clubsRank: number) =>
      wrapper.findAll('.card-wrapper')[clubsRank - 1]!.attributes('style')!
    const delayOf = (wrapper: ReturnType<typeof mount>, clubsRank: number) =>
      Number(styleOf(wrapper, clubsRank).match(/transition-delay:\s*(\d+)ms/)?.[1])
    const zIndexOf = (wrapper: ReturnType<typeof mount>, clubsRank: number) =>
      Number(styleOf(wrapper, clubsRank).match(/z-index:\s*(\d+)/)?.[1])

    function wasteOfThree() {
      return emptyState({
        waste: [createCard('clubs', 1, true), createCard('clubs', 2, true), createCard('clubs', 3, true)],
        tableau: [[createCard('hearts', 9, false), createCard('hearts', 5, true)], [], [], [], [], [], []],
      })
    }

    it('sends the cards off one after another, the top of the waste first', async () => {
      const { wrapper, store } = mountBoard()
      store.state = wasteOfThree()
      await wrapper.vm.$nextTick() // measures the slots
      await wrapper.vm.$nextTick() // draws the cards
      expect([1, 2, 3].map((rank) => delayOf(wrapper, rank))).toEqual([0, 0, 0])

      await wrapper.get('[data-testid="stock-pile"]').trigger('click')

      expect([3, 2, 1].map((rank) => delayOf(wrapper, rank))).toEqual([
        0,
        RECYCLE_STAGGER_MS,
        2 * RECYCLE_STAGGER_MS,
      ])

      // On top of everything until the last one has arrived.
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS + 2 * RECYCLE_STAGGER_MS - 1)
      await wrapper.vm.$nextTick()
      expect(zIndexOf(wrapper, 1)).toBeGreaterThan(1000)
      vi.advanceTimersByTime(1)
      await wrapper.vm.$nextTick()
      expect(zIndexOf(wrapper, 1)).toBeLessThan(1000)
      expect([1, 2, 3].map((rank) => delayOf(wrapper, rank))).toEqual([0, 0, 0])
    })

    it('takes them back all at once on undo', async () => {
      const { wrapper, store } = mountBoard()
      store.state = wasteOfThree()
      store.clickStock()
      await wrapper.vm.$nextTick()
      store.undo()
      await wrapper.vm.$nextTick()
      expect([1, 2, 3].map((rank) => delayOf(wrapper, rank))).toEqual([0, 0, 0])
    })
  })

  describe('auto-complete cascade animation', () => {
    function findZIndex(wrapper: ReturnType<typeof mount>, ariaLabel: string) {
      const wrapperDiv = wrapper
        .findAll('.card-wrapper')
        .find((w) => w.find(`[aria-label*="${ariaLabel}"]`).exists())
      return Number(wrapperDiv?.attributes('style')?.match(/z-index:\s*(-?\d+)/)?.[1])
    }

    function twoCardCascadeState(): GameState {
      return emptyState({
        foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
        tableau: [
          [createCard('hearts', 9, true), createCard('clubs', 5, true)],
          [createCard('hearts', 1, true)],
          [],
          [],
          [],
          [],
          [],
        ],
      })
    }

    it('moves one card at a time — the next card only starts once the previous one has landed', async () => {
      const { wrapper, store } = mountBoard()
      store.state = twoCardCascadeState()
      await wrapper.vm.$nextTick()

      store.autoComplete()
      await wrapper.vm.$nextTick()

      // First tick: clubs-5 is elevated (mid-move) and already relocated in
      // state; hearts-1 has not moved yet — no simultaneous movement.
      expect(findZIndex(wrapper, '5 of Clubs')).toBeGreaterThan(findZIndex(wrapper, '9 of Hearts'))
      expect(store.state.foundations.clubs).toEqual([
        createCard('clubs', 4, true),
        createCard('clubs', 5, true),
      ])
      expect(store.state.tableau[1]).toEqual([createCard('hearts', 1, true)])

      await vi.advanceTimersByTimeAsync(AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      // clubs-5's elevation has dropped back — it's no longer mid-move —
      // and hearts-1 is now the one elevated, confirming the two moves
      // never overlapped.
      expect(findZIndex(wrapper, 'A of Hearts')).toBeGreaterThan(findZIndex(wrapper, '9 of Hearts'))
      expect(store.state.tableau[1]).toEqual([])

      await vi.advanceTimersByTimeAsync(AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      expect(store.state.foundations.hearts).toEqual([createCard('hearts', 1, true)])
    })

    function findTransitionDuration(wrapper: ReturnType<typeof mount>, ariaLabel: string) {
      const wrapperDiv = wrapper
        .findAll('.card-wrapper')
        .find((w) => w.find(`[aria-label*="${ariaLabel}"]`).exists())
      return wrapperDiv?.attributes('style')?.match(/transition-duration:\s*([\d.]+)ms/)?.[1]
    }

    it('animates cascade steps at the faster auto-complete duration, not the normal move duration', async () => {
      const { wrapper, store } = mountBoard()
      store.state = twoCardCascadeState()
      await wrapper.vm.$nextTick()

      store.autoComplete()
      await wrapper.vm.$nextTick()

      expect(store.isAutoCompleting).toBe(true)
      expect(findTransitionDuration(wrapper, '5 of Clubs')).toBe(
        String(AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS),
      )

      await vi.advanceTimersByTimeAsync(2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      expect(store.isAutoCompleting).toBe(false)
    })

    it('leaves a normal manual move at its usual (slower) duration, unaffected by the auto-complete constant', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        waste: [createCard('spades', 1, true)],
        tableau: [[], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-spades-1"]').trigger('click')
      await wrapper.get('[data-testid="foundation-empty-spades"]').trigger('click')
      await wrapper.vm.$nextTick()

      expect(store.isAutoCompleting).toBe(false)
      expect(findTransitionDuration(wrapper, 'A of Spades')).toBe(String(CARD_MOVE_ANIMATION_MS))
    })

    it('blocks manual clicks and a second auto-complete trigger for the whole cascade', async () => {
      const { wrapper, store } = mountBoard()
      store.state = twoCardCascadeState()
      await wrapper.vm.$nextTick()

      store.autoComplete()
      await wrapper.vm.$nextTick()
      expect(store.isAnimating).toBe(true)

      // A manual click on an unrelated, otherwise-legal target is ignored.
      await wrapper.get('[data-testid="card-hearts-1"]').trigger('click')
      expect(store.state.tableau[1]).toEqual([createCard('hearts', 1, true)])

      // The toolbar's own button click is also a no-op mid-cascade.
      const before = store.state
      store.autoComplete()
      await wrapper.vm.$nextTick()
      expect(store.state).toBe(before)

      await vi.advanceTimersByTimeAsync(2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      expect(store.isAnimating).toBe(false)
      expect(store.state.foundations.hearts).toEqual([createCard('hearts', 1, true)])
    })

    it('shows the win banner only once the very last card has landed, not partway through', async () => {
      const { wrapper, store } = mountBoard()
      const descendingRanks = [...RANKS].reverse()
      store.state = emptyState({
        tableau: [
          descendingRanks.map((rank) => createCard('clubs', rank, true)),
          descendingRanks.map((rank) => createCard('diamonds', rank, true)),
          descendingRanks.map((rank) => createCard('hearts', rank, true)),
          descendingRanks.map((rank) => createCard('spades', rank, true)),
          [],
          [],
          [],
        ],
      })
      await wrapper.vm.$nextTick()

      store.autoComplete()
      await wrapper.vm.$nextTick()

      // Partway through the 52-card cascade: not won yet, no banner.
      await vi.advanceTimersByTimeAsync(10 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()
      expect(store.isWon).toBe(false)
      expect(wrapper.find('.win-banner').exists()).toBe(false)

      await vi.advanceTimersByTimeAsync(52 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()

      expect(store.isWon).toBe(true)
      expect(wrapper.find('.win-banner').exists()).toBe(true)
    })

    it('completes a large cascade that also has to draw and flip an entire suit out of the stock', async () => {
      // Previously only exercised at the pure-domain level and, inconclusively,
      // in a live browser (real per-step rendering overhead in that specific
      // automation environment made a 65-step run too slow to watch to
      // completion there). This drives the exact same scenario through the
      // real component/store stack — GameBoard's animation watcher,
      // CardAnimationLayer, the win-banner template — with fake timers, so
      // it's exact and instant regardless of real-world rendering speed.
      const descendingRanks = [...RANKS].reverse()
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        tableau: [
          descendingRanks.map((rank) => createCard('clubs', rank, true)),
          descendingRanks.map((rank) => createCard('diamonds', rank, true)),
          descendingRanks.map((rank) => createCard('hearts', rank, true)),
          [],
          [],
          [],
          [],
        ],
        // stock.pop() draws the last element first, so spades-1 is drawn
        // before spades-2, ..., before spades-13 — a clean single pass with
        // no recycling needed, mirroring the earlier live-browser scenario.
        stock: descendingRanks.map((rank) => createCard('spades', rank, false)),
      })
      await wrapper.vm.$nextTick()
      expect(store.canAutoComplete).toBe(true)

      function allCards(state: GameState): Card[] {
        return [
          ...state.stock,
          ...state.waste,
          ...state.tableau.flat(),
          ...Object.values(state.foundations).flat(),
        ]
      }

      const done = store.autoComplete()
      await wrapper.vm.$nextTick()

      // Partway through (tableau alone is 39 moves): not won, no banner,
      // and the deck is still exactly 52 unique cards — nothing lost or
      // duplicated mid-cascade.
      await vi.advanceTimersByTimeAsync(20 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()
      expect(store.isWon).toBe(false)
      expect(wrapper.find('.win-banner').exists()).toBe(false)
      expect(isCompleteUniqueDeck(allCards(store.state))).toBe(true)

      // Still not done: the stock hasn't been touched yet at this point.
      await vi.advanceTimersByTimeAsync(40 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()
      expect(store.isWon).toBe(false)
      expect(wrapper.find('.win-banner').exists()).toBe(false)

      // 39 tableau moves + 13 draws + 13 foundation placements = 65 steps.
      await vi.advanceTimersByTimeAsync(65 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done
      await wrapper.vm.$nextTick()

      expect(store.isWon).toBe(true)
      expect(wrapper.find('.win-banner').exists()).toBe(true)
      expect(store.isAnimating).toBe(false)
      expect(store.state.stock).toEqual([])
      expect(store.state.waste).toEqual([])
      expect(store.state.tableau.every((column) => column.length === 0)).toBe(true)
      for (const suit of ['clubs', 'diamonds', 'hearts', 'spades'] as const) {
        expect(store.state.foundations[suit]).toHaveLength(13)
      }
      expect(isCompleteUniqueDeck(allCards(store.state))).toBe(true)
    })
  })

  describe('move navigation highlighting', () => {
    function navClasses(wrapper: ReturnType<typeof mount>) {
      return wrapper.findAll('.nav-weak, .nav-strong').map((el) => el.classes())
    }

    function tableauColumnEl(wrapper: ReturnType<typeof mount>, index: number) {
      return wrapper.findAll('.tableau-column')[index]!
    }

    // Looks up a card's classes as rendered by CardAnimationLayer — the
    // actual visible layer (the interactive elements in TableauColumn /
    // FoundationPile / WastePile are invisible `ghost` copies used only
    // for click hit-testing).
    function renderedCardClasses(wrapper: ReturnType<typeof mount>, ariaLabel: string) {
      const cardWrapper = wrapper
        .findAll('.card-wrapper')
        .find((w) => w.find(`[aria-label*="${ariaLabel}"]`).exists())
      return cardWrapper?.find(`[aria-label*="${ariaLabel}"]`).classes() ?? []
    }

    it('shows no highlight at all when nothing is selected', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        waste: [createCard('clubs', 8, true)],
        tableau: [[createCard('hearts', 9, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      expect(navClasses(wrapper)).toEqual([])
    })

    it('strongly highlights the only legal destination, and nothing else', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        waste: [createCard('clubs', 8, true)],
        tableau: [[createCard('hearts', 9, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-clubs-8"]').trigger('click')

      // The destination is column 0's existing top card (hearts-9), not
      // the whole column.
      expect(renderedCardClasses(wrapper, '9 of Hearts')).toContain('nav-strong')
      for (let i = 0; i < 7; i++) {
        expect(tableauColumnEl(wrapper, i).classes()).not.toContain('nav-weak')
        expect(tableauColumnEl(wrapper, i).classes()).not.toContain('nav-strong')
      }
      expect(navClasses(wrapper)).toHaveLength(1)
    })

    it('highlights only the receiving card (clubs-6), distinct from the orange selection outline on hearts-5', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        waste: [createCard('hearts', 5, true)],
        tableau: [[createCard('clubs', 6, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-hearts-5"]').trigger('click')

      expect(renderedCardClasses(wrapper, '5 of Hearts')).toContain('selected')
      expect(renderedCardClasses(wrapper, '5 of Hearts')).not.toContain('nav-strong')
      expect(renderedCardClasses(wrapper, '6 of Clubs')).toContain('nav-strong')
      expect(renderedCardClasses(wrapper, '6 of Clubs')).not.toContain('selected')
      // The whole column no longer lights up — only the card does.
      expect(tableauColumnEl(wrapper, 0).classes()).not.toContain('nav-strong')
      expect(tableauColumnEl(wrapper, 0).classes()).not.toContain('nav-weak')
    })

    it('weakly highlights every legal destination when there is more than one', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-spades-13"]').trigger('click')

      for (let i = 0; i < 7; i++) {
        expect(tableauColumnEl(wrapper, i).classes()).toContain('nav-weak')
        expect(tableauColumnEl(wrapper, i).classes()).not.toContain('nav-strong')
      }
    })

    it('highlights a legal foundation as the single destination', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({ waste: [createCard('hearts', 1, true)] })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-hearts-1"]').trigger('click')

      expect(wrapper.get('[data-testid="foundation-empty-hearts"]').classes()).toContain(
        'nav-strong',
      )
      for (const suit of ['clubs', 'diamonds', 'spades']) {
        expect(wrapper.get(`[data-testid="foundation-empty-${suit}"]`).classes()).not.toContain(
          'nav-weak',
        )
      }
      for (let i = 0; i < 7; i++) {
        expect(tableauColumnEl(wrapper, i).classes()).not.toContain('nav-strong')
      }
    })

    it('highlights nothing when the selected card has no legal destination', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        waste: [createCard('hearts', 5, true)],
        tableau: [[createCard('clubs', 9, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-hearts-5"]').trigger('click')

      expect(navClasses(wrapper)).toEqual([])
    })

    it('excludes foundations for a multi-card run even though the bottom card alone would fit', async () => {
      const { wrapper, store } = mountBoard()
      const run = [createCard('clubs', 8, true), createCard('hearts', 7, true)]
      store.state = emptyState({
        tableau: [run, [createCard('hearts', 9, true)], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      // Selecting the bottom of the run (clubs-8) selects the whole
      // [clubs-8, hearts-7] group, per the existing 2-click selection model.
      await wrapper.get('[data-testid="card-clubs-8"]').trigger('click')

      expect(renderedCardClasses(wrapper, '9 of Hearts')).toContain('nav-strong')
      for (const suit of ['clubs', 'diamonds', 'hearts', 'spades']) {
        const el = wrapper.find(`[data-testid="foundation-empty-${suit}"]`)
        if (el.exists()) {
          expect(el.classes()).not.toContain('nav-weak')
          expect(el.classes()).not.toContain('nav-strong')
        }
      }
    })

    it('clears the highlight once a move completes, and recomputes correctly for the next selection', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        waste: [createCard('clubs', 8, true), createCard('hearts', 1, true)],
        tableau: [[createCard('hearts', 9, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-hearts-1"]').trigger('click')
      expect(wrapper.get('[data-testid="foundation-empty-hearts"]').classes()).toContain(
        'nav-strong',
      )

      await wrapper.get('[data-testid="foundation-empty-hearts"]').trigger('click')
      await wrapper.vm.$nextTick()
      expect(store.state.foundations.hearts).toHaveLength(1)
      expect(navClasses(wrapper)).toEqual([])

      // Consecutive operation: wait out the move's animation lock, then
      // select the newly exposed waste card and confirm the highlight
      // recomputes for it, not the previous selection.
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()
      await wrapper.get('[data-testid="card-clubs-8"]').trigger('click')
      expect(renderedCardClasses(wrapper, '9 of Hearts')).toContain('nav-strong')
    })

    it('produces no highlight and no crash after undoing a completed move', async () => {
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        waste: [createCard('clubs', 8, true)],
        tableau: [[createCard('hearts', 9, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-clubs-8"]').trigger('click')
      await wrapper.get('[data-testid="card-hearts-9"]').trigger('click')
      await wrapper.vm.$nextTick()
      expect(store.state.tableau[0]).toEqual([
        createCard('hearts', 9, true),
        createCard('clubs', 8, true),
      ])

      store.undo()
      await wrapper.vm.$nextTick()

      expect(store.state.waste).toEqual([createCard('clubs', 8, true)])
      expect(() => navClasses(wrapper)).not.toThrow()
      expect(navClasses(wrapper)).toEqual([])

      // The board is fully usable again after the undo's animation lock clears.
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      await wrapper.vm.$nextTick()
      await wrapper.get('[data-testid="card-clubs-8"]').trigger('click')
      expect(renderedCardClasses(wrapper, '9 of Hearts')).toContain('nav-strong')
    })

    it('suppresses all highlighting when the setting is off, but selection and the two-click move still work', async () => {
      const pinia = createPinia()
      setActivePinia(pinia)
      const store = useGameStore()
      const settings = useSettingsStore()
      settings.setMoveNavigationEnabled(false)
      const wrapper = mount(GameBoard, { global: { plugins: [pinia] } })

      store.state = emptyState({
        waste: [createCard('clubs', 8, true)],
        tableau: [[createCard('hearts', 9, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-clubs-8"]').trigger('click')
      expect(wrapper.get('[data-testid="card-clubs-8"]').attributes('aria-pressed')).toBe('true')
      expect(navClasses(wrapper)).toEqual([])

      await wrapper.get('[data-testid="card-hearts-9"]').trigger('click')
      await wrapper.vm.$nextTick()

      expect(store.state.tableau[0]).toEqual([
        createCard('hearts', 9, true),
        createCard('clubs', 8, true),
      ])
      expect(store.state.waste).toEqual([])
    })

    it('restores highlighting immediately after the setting is switched back on', async () => {
      const { wrapper, store } = mountBoard()
      const settings = useSettingsStore()
      store.state = emptyState({
        waste: [createCard('clubs', 8, true)],
        tableau: [[createCard('hearts', 9, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      settings.setMoveNavigationEnabled(false)
      await wrapper.get('[data-testid="card-clubs-8"]').trigger('click')
      await wrapper.vm.$nextTick()
      expect(navClasses(wrapper)).toEqual([])

      settings.setMoveNavigationEnabled(true)
      await wrapper.vm.$nextTick()
      expect(renderedCardClasses(wrapper, '9 of Hearts')).toContain('nav-strong')
    })

    it('a fresh store instance restores the persisted OFF setting and shows no highlight (reload simulation)', async () => {
      localStorage.setItem(
        'klondike-lab.settings',
        JSON.stringify({ moveNavigationEnabled: false, cardDesign: 'classic' }),
      )

      const pinia = createPinia()
      setActivePinia(pinia)
      const store = useGameStore()
      const settings = useSettingsStore()
      expect(settings.moveNavigationEnabled).toBe(false)

      const wrapper = mount(GameBoard, { global: { plugins: [pinia] } })
      store.state = emptyState({
        waste: [createCard('clubs', 8, true)],
        tableau: [[createCard('hearts', 9, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await wrapper.get('[data-testid="card-clubs-8"]').trigger('click')
      expect(navClasses(wrapper)).toEqual([])
    })
  })

  // Only the arithmetic: whether cards can really be seen and scrolled to
  // needs a browser, since jsdom lays nothing out.
  describe('columns taller than the board', () => {
    afterEach(() => vi.restoreAllMocks())

    async function mountLongColumn(viewportHeight: number) {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const inTableau = this.parentElement?.classList.contains('tableau-row')
        return this.classList.contains('pile-slot') ? new DOMRect(0, inTableau ? 160 : 0, 72, 104) : new DOMRect()
      })
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(viewportHeight)
      const { wrapper, store } = mountBoard()
      store.state = emptyState({
        tableau: [
          [
            ...RANKS.slice(0, 6).map((rank) => createCard('clubs', rank, false)),
            ...RANKS.map((rank, i) => createCard(i % 2 ? 'spades' : 'hearts', (14 - rank) as Rank, true)),
          ],
          [], [], [], [], [], [],
        ],
      })
      await vi.advanceTimersByTimeAsync(0)
      return wrapper
    }

    const ghostTop = (wrapper: ReturnType<typeof mount>, id: string) => {
      const slot = wrapper.get(`[data-testid="card-${id}"]`).element.closest<HTMLElement>('.card-slot')!
      return Number(/\* ([\d.]+)/.exec(slot.style.top)![1]) * 104
    }
    const shownTop = (wrapper: ReturnType<typeof mount>, label: string) => {
      const card = wrapper.get(`.card-animation-layer [aria-label="${label}"]`).element
      return Number(/, ([\d.]+)px/.exec(card.closest<HTMLElement>('.card-wrapper')!.style.transform)![1]) - 160
    }

    it.each([400, 700, 2000])('draws each card where it can be clicked (board height %s)', async (height) => {
      const wrapper = await mountLongColumn(height)
      for (const [id, label] of [['hearts-13', 'K of Hearts'], ['spades-2', '2 of Spades'], ['hearts-1', 'A of Hearts']]) {
        expect(shownTop(wrapper, label!)).toBeCloseTo(ghostTop(wrapper, id!), 3)
      }
    })

    it('closes the column up to fit, and only when it has to', async () => {
      const lastCardBottom = async (height: number) => {
        const wrapper = await mountLongColumn(height)
        return 160 + shownTop(wrapper, 'A of Hearts') + 104
      }
      expect(await lastCardBottom(2000)).toBeCloseTo(160 + (6 * 0.135 + 12 * 0.31) * 104 + 104)
      expect(await lastCardBottom(700)).toBeCloseTo(700)
    })

    it('makes a column as tall as its cards, so the board knows to scroll', async () => {
      const wrapper = await mountLongColumn(400)
      const height = Number(/\* ([\d.]+)/.exec(wrapper.get<HTMLElement>('.tableau-column').element.style.minHeight)![1])
      expect(height * 104).toBeCloseTo(ghostTop(wrapper, 'hearts-1') + 104, 3)
    })

    it('keeps the overlays out of the scrolled area, so they always cover the whole board', async () => {
      const { wrapper, store } = mountBoard()
      store.clickStock()
      store.pause()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.board-scroll .tableau-row').exists()).toBe(true)
      expect(wrapper.find('.pause-overlay').exists()).toBe(true)
      expect(wrapper.find('.board-scroll .pause-overlay').exists()).toBe(false)
    })
  })

  it('draws the face-down cards with the chosen back, also when it changes during a game', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const settings = useSettingsStore()
    const wrapper = mount(GameBoard, { global: { plugins: [pinia] } })
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    const drawn = (back: string) => wrapper.findAll(`.card-animation-layer .face-down.back-${back}`).length
    expect(drawn('dotted-lattice')).toBe(45)

    settings.setCardBack('diamonds')
    await wrapper.vm.$nextTick()

    expect(drawn('dotted-lattice')).toBe(0)
    expect(drawn('diamonds')).toBe(45)
  })

  describe('One-Tap Move', () => {
    async function mountOneTap(state: GameState) {
      const board = mountBoard({ attachTo: document.body })
      useSettingsStore().setOneTapMove(true)
      board.store.state = state
      await board.wrapper.vm.$nextTick()
      return board
    }
    const click = (wrapper: ReturnType<typeof mountBoard>['wrapper'], name: string) =>
      wrapper.get(`[data-testid="${name}"]`).trigger('click')
    const pressed = (wrapper: ReturnType<typeof mountBoard>['wrapper']) => wrapper.find('[aria-pressed="true"]').exists()
    const aTwoWithAChoice = () =>
      emptyState({
        waste: [createCard('hearts', 2, true)],
        foundations: { clubs: [], diamonds: [], hearts: [createCard('hearts', 1, true)], spades: [] },
        tableau: [[createCard('spades', 3, true)], [createCard('clubs', 9, true)], [], [], [], [], []],
      })

    it('moves a card that has a single place at the first click, and undoes it as one move', async () => {
      // Something face down keeps the auto-complete prompt away.
      const { wrapper, store } = await mountOneTap(
        emptyState({
          waste: [createCard('spades', 13, true)],
          tableau: [[], [createCard('clubs', 9, false), createCard('clubs', 4, true)], [], [], [], [], []],
        }),
      )

      await click(wrapper, 'card-spades-13')
      await vi.advanceTimersByTimeAsync(10)

      expect(store.state.tableau[0]).toEqual([createCard('spades', 13, true)])
      expect(store.state.moveCount).toBe(1)
      expect((document.activeElement as HTMLElement).dataset.testid).toBe('card-spades-13')
      store.undo()
      expect(store.state.waste).toHaveLength(1)
    })

    it('selects a card that has a choice, for a second click', async () => {
      const { wrapper, store } = await mountOneTap(aTwoWithAChoice())

      await click(wrapper, 'card-hearts-2')
      expect(store.state.moveCount).toBe(0)
      expect(pressed(wrapper)).toBe(true)

      await click(wrapper, 'card-spades-3')
      expect(store.state.tableau[0]).toHaveLength(2)
    })

    it('shakes a card that has no place to go, for a moment', async () => {
      const { wrapper, store } = await mountOneTap(aTwoWithAChoice())
      const shaken = () => [...wrapper.getComponent(CardAnimationLayer).props('refusedCardIds')!]

      await click(wrapper, 'card-hearts-2')
      expect(shaken()).toEqual([])
      await click(wrapper, 'card-clubs-9')
      await vi.advanceTimersByTimeAsync(10)
      expect(shaken()).toEqual(['clubs-9'])
      expect(pressed(wrapper)).toBe(false)
      expect(store.state.moveCount).toBe(0)

      await vi.advanceTimersByTimeAsync(400)
      expect(shaken()).toEqual([])

      // Another click ends it early.
      await click(wrapper, 'card-clubs-9')
      await vi.advanceTimersByTimeAsync(10)
      expect(shaken()).toEqual(['clubs-9'])
      await click(wrapper, 'card-hearts-2')
      expect(shaken()).toEqual([])
      await click(wrapper, 'card-hearts-2')

      // Not when a second click clears the selection, nor for an empty pile.
      for (const clicks of [['card-hearts-2', 'card-hearts-2'], ['tableau-empty-4']]) {
        for (const name of clicks) await click(wrapper, name)
        await vi.advanceTimersByTimeAsync(10)
        expect(shaken()).toEqual([])
      }
    })

    // The selection outlasts a visit to Settings, and the first click after it
    // would only have cleared that.
    it('moves a card at the first click after being turned on, also one selected before', async () => {
      const { wrapper, store } = await mountOneTap(emptyState({ waste: [createCard('spades', 13, true)] }))
      const settings = useSettingsStore()
      settings.setOneTapMove(false)
      await click(wrapper, 'card-spades-13')
      expect(pressed(wrapper)).toBe(true)

      settings.setOneTapMove(true)
      await wrapper.vm.$nextTick()
      expect(pressed(wrapper)).toBe(false)
      expect(store.state.moveCount).toBe(0)

      await click(wrapper, 'card-spades-13')
      expect(store.state.moveCount).toBe(1)
      expect(store.state.tableau[0]).toHaveLength(1)
    })

    it('leaves the selection alone when another setting changes', async () => {
      const { wrapper } = await mountOneTap(emptyState({ waste: [createCard('spades', 13, true)] }))
      const settings = useSettingsStore()
      settings.setOneTapMove(false)
      await click(wrapper, 'card-spades-13')
      settings.setHints(false)
      settings.setCardDesign('simple')
      await wrapper.vm.$nextTick()
      expect(pressed(wrapper)).toBe(true)
    })

    it('takes two clicks while it is off', async () => {
      const { wrapper, store } = await mountOneTap(emptyState({ waste: [createCard('spades', 13, true)] }))
      useSettingsStore().setOneTapMove(false)

      await click(wrapper, 'card-spades-13')

      expect(store.state.moveCount).toBe(0)
      expect(pressed(wrapper)).toBe(true)
    })
  })

  describe('drag-to-move', () => {
    const CARD_W = 72
    const CARD_H = 104
    const PITCH = 84 // card width + the fixed test gap between slots

    // GameBoard measures real layout via getBoundingClientRect, which
    // jsdom always reports as all-zero — fine for the click-based tests
    // above (they never read coordinates), but drag hit-testing needs
    // real, distinguishable slot rects. Position is derived purely from a
    // slot's index among its `.pile-slot` siblings, so this doesn't care
    // which specific piles exist in a given test's state.
    function mockPileRects() {
      return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        const empty = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON() {} }
        if (this.classList?.contains('game-board')) {
          return { ...empty, right: 900, bottom: 600, width: 900, height: 600 }
        }
        if (this.classList?.contains('pile-slot')) {
          const parent = this.parentElement
          if (!parent) return empty
          const pileSlots = Array.from(parent.children).filter((el) => el.classList.contains('pile-slot'))
          let index = pileSlots.indexOf(this)
          // As style order does it: foundations first, then waste, stock.
          if (parent.classList.contains('deck-on-right')) index = index < 2 ? 6 - index : index - 2
          const y = parent.classList.contains('tableau-row') ? 200 : 0
          const x = index * PITCH
          return { ...empty, left: x, top: y, right: x + CARD_W, bottom: y + CARD_H, width: CARD_W, height: CARD_H, x, y }
        }
        return empty
      }) as unknown as ReturnType<typeof vi.spyOn>
    }

    let rectSpy: ReturnType<typeof mockPileRects>
    let activeWrapper: ReturnType<typeof mount> | null = null

    beforeEach(() => {
      rectSpy = mockPileRects()
    })

    afterEach(() => {
      rectSpy.mockRestore()
      // Real DOM connectivity (attachTo: document.body) is what lets a
      // dispatched pointer event bubble up to this feature's
      // window-level move/up listeners — but that means each mounted
      // board must also be torn down, or a leftover instance's listeners
      // (and stale nodes) bleed into the next test.
      activeWrapper?.unmount()
      activeWrapper = null
      document.body.innerHTML = ''
    })

    function mountAttachedBoard() {
      const pinia = createPinia()
      setActivePinia(pinia)
      const store = useGameStore()
      const wrapper = mount(GameBoard, { global: { plugins: [pinia] }, attachTo: document.body })
      activeWrapper = wrapper
      return { wrapper, store }
    }

    // Top row order: stock(0) waste(1) clubs(2) diamonds(3) hearts(4) spades(5) → y=0
    const WASTE_X = 1 * PITCH
    const FOUNDATION_X: Record<'clubs' | 'diamonds' | 'hearts' | 'spades', number> = {
      clubs: 2 * PITCH,
      diamonds: 3 * PITCH,
      hearts: 4 * PITCH,
      spades: 5 * PITCH,
    }
    const TABLEAU_Y = 200

    function drawnAt(wrapper: ReturnType<typeof mountAttachedBoard>['wrapper'], cardId: string) {
      // The layer draws the cards in a fixed order: by suit, then rank.
      const [suit, rank] = cardId.split('-') as [Suit, string]
      const index = ['clubs', 'diamonds', 'hearts', 'spades'].indexOf(suit) * 13 + Number(rank) - 1
      const style = wrapper.findAll('.card-wrapper')[index]!.attributes('style')
      return Number(/translate\((\d+)px/.exec(style ?? '')![1])
    }

    describe('with three cards drawn at a time', () => {
      async function mountWithWaste(deckOnRight: boolean) {
        const { wrapper, store } = mountAttachedBoard()
        useSettingsStore().setDeckOnRight(deckOnRight)
        store.state = emptyState({
          drawCount: 3,
          waste: [createCard('hearts', 9, true), createCard('clubs', 4, true), createCard('hearts', 13, true), createCard('clubs', 1, true)],
          tableau: [[createCard('spades', 2, false), createCard('spades', 8, true)], [], [], [], [], [], []],
        })
        await wrapper.vm.$nextTick()
        await wrapper.vm.$nextTick()
        return { wrapper, store }
      }
      const placesOf = (wrapper: ReturnType<typeof mountAttachedBoard>['wrapper']) =>
        ['hearts-9', 'clubs-4', 'hearts-13', 'clubs-1'].map((id) => drawnAt(wrapper, id))

      it.each([
        [false, WASTE_X],
        [true, 5 * PITCH - CARD_W],
      ])('shows the last three side by side, the top one where it is tapped (deck on the right: %s)', async (deckOnRight, left) => {
        const { wrapper } = await mountWithWaste(deckOnRight)
        expect(placesOf(wrapper)).toEqual([left, left, left + CARD_W / 2, left + CARD_W])
        const button = wrapper.get<HTMLElement>('[data-testid="card-clubs-1"]')
        expect(button.element.style.translate).toBe(deckOnRight ? '' : 'calc(var(--card-width) * 1)')
      })

      it('reads out what else can be seen, but only the top card can be used', async () => {
        const { wrapper, store } = await mountWithWaste(false)
        const slot = wrapper.get('.waste-slot')
        expect(slot.findAll('button').map((button) => button.attributes('aria-label'))).toEqual(['A of Clubs'])
        expect(slot.get('.visually-hidden').text()).toBe('Under it: K of Hearts, 4 of Clubs')

        store.state = { ...store.state, drawCount: undefined }
        await wrapper.vm.$nextTick()
        expect(slot.find('.visually-hidden').exists()).toBe(false)
      })

      it('moves up to the next card once the top one is played', async () => {
        const { wrapper, store } = await mountWithWaste(false)
        await drag(wrapper, 'card-clubs-1', { x: WASTE_X + CARD_W + 10, y: 10 }, { x: FOUNDATION_X.clubs + 10, y: 10 })

        expect(store.state.foundations.clubs).toHaveLength(1)
        expect(placesOf(wrapper).slice(0, 3)).toEqual([WASTE_X, WASTE_X + CARD_W / 2, WASTE_X + CARD_W])
        expect(wrapper.get('.waste-slot').findAll('button')).toHaveLength(1)
        expect(wrapper.get('.waste-slot button').attributes('aria-label')).toBe('K of Hearts')
      })
    })

    describe('with the deck on the right', () => {

      it('moves the drawn cards along as soon as the setting changes', async () => {
        const { wrapper, store } = mountAttachedBoard()
        store.state = emptyState({
          stock: [createCard('clubs', 9, false)],
          waste: [createCard('spades', 5, true)],
          foundations: { clubs: [createCard('clubs', 1, true)], diamonds: [], hearts: [], spades: [] },
          tableau: [[createCard('hearts', 13, true)], [], [], [], [], [], []],
        })
        await wrapper.vm.$nextTick()
        await wrapper.vm.$nextTick()
        const places = () => ['clubs-9', 'spades-5', 'clubs-1', 'hearts-13'].map((id) => drawnAt(wrapper, id) / PITCH)
        expect(places()).toEqual([0, 1, 2, 0])

        const settings = useSettingsStore()
        settings.setDeckOnRight(true)
        await wrapper.vm.$nextTick()
        await wrapper.vm.$nextTick()
        expect(places()).toEqual([6, 5, 0, 0])

        settings.setDeckOnRight(false)
        await wrapper.vm.$nextTick()
        await wrapper.vm.$nextTick()
        expect(places()).toEqual([0, 1, 2, 0])
      })

      it('accepts a drop where the suit pile is now', async () => {
        const { wrapper, store } = mountAttachedBoard()
        useSettingsStore().setDeckOnRight(true)
        store.state = emptyState({ waste: [createCard('clubs', 1, true)] })
        await wrapper.vm.$nextTick()
        await wrapper.vm.$nextTick()

        await drag(wrapper, 'card-clubs-1', { x: 5 * PITCH + 10, y: 10 }, { x: 10, y: 10 })

        expect(store.state.foundations.clubs).toEqual([createCard('clubs', 1, true)])
      })
    })

    // vue-test-utils' trigger() can't set clientX/clientY on a jsdom
    // MouseEvent (they're getter-only on the prototype, so its generic
    // property-copy throws) — construct the event ourselves instead,
    // setting clientX/clientY via the constructor (which does work) and
    // pointerId as a plain extra property.
    function firePointerEvent(
      el: Element,
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      point: { x: number; y: number },
      pointerId = 1,
    ) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y })
      Object.defineProperty(event, 'pointerId', { value: pointerId })
      el.dispatchEvent(event)
    }

    async function drag(
      wrapper: ReturnType<typeof mountAttachedBoard>['wrapper'],
      fromTestId: string,
      from: { x: number; y: number },
      to: { x: number; y: number },
    ) {
      const el = wrapper.get(`[data-testid="${fromTestId}"]`).element
      firePointerEvent(el, 'pointerdown', from)
      firePointerEvent(el, 'pointermove', to)
      firePointerEvent(el, 'pointerup', to)
      await wrapper.vm.$nextTick()
    }

    it('drags a waste card onto a legal foundation and applies the move', async () => {
      const { wrapper, store } = mountAttachedBoard()
      store.state = emptyState({ waste: [createCard('hearts', 1, true)] })
      await wrapper.vm.$nextTick()

      await drag(
        wrapper,
        'card-hearts-1',
        { x: WASTE_X + 10, y: 10 },
        { x: FOUNDATION_X.hearts + 10, y: 10 },
      )

      expect(store.state.foundations.hearts).toEqual([createCard('hearts', 1, true)])
      expect(store.state.waste).toEqual([])
    })

    it('with One-Tap Move, leaves a card that was dragged and put back where it is', async () => {
      const { wrapper, store } = mountAttachedBoard()
      useSettingsStore().setOneTapMove(true)
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })
      await wrapper.vm.$nextTick()
      const card = wrapper.get('[data-testid="card-spades-13"]')
      const point = { x: WASTE_X + 10, y: 10 }
      const dragAndPutBack = async () => {
        firePointerEvent(card.element, 'pointerdown', point)
        firePointerEvent(card.element, 'pointermove', { x: point.x + 40, y: 10 })
        firePointerEvent(card.element, 'pointerup', { x: point.x + 1, y: 10 })
        await wrapper.vm.$nextTick()
      }

      await dragAndPutBack()
      await card.trigger('click')
      expect(store.state.moveCount).toBe(0)
      expect(card.attributes('aria-pressed')).toBe('true')
      await card.trigger('click')

      // The next tap counts again, however soon it comes.
      await dragAndPutBack()
      firePointerEvent(card.element, 'pointerdown', point)
      firePointerEvent(card.element, 'pointerup', point)
      await card.trigger('click')
      expect(store.state.moveCount).toBe(1)
    })

    it('leaves the board unchanged when dropped on an illegal destination', async () => {
      const { wrapper, store } = mountAttachedBoard()
      store.state = emptyState({ waste: [createCard('hearts', 1, true)] })
      await wrapper.vm.$nextTick()

      // Wrong suit for the clubs foundation.
      await drag(
        wrapper,
        'card-hearts-1',
        { x: WASTE_X + 10, y: 10 },
        { x: FOUNDATION_X.clubs + 10, y: 10 },
      )

      expect(store.state.waste).toEqual([createCard('hearts', 1, true)])
      expect(store.state.foundations.clubs).toEqual([])
    })

    it('drags a tableau card onto an empty column', async () => {
      const { wrapper, store } = mountAttachedBoard()
      store.state = emptyState({
        tableau: [[createCard('clubs', 13, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await drag(
        wrapper,
        'card-clubs-13',
        { x: 0 * PITCH + 10, y: TABLEAU_Y + 10 },
        { x: 1 * PITCH + 10, y: TABLEAU_Y + 10 },
      )

      expect(store.state.tableau[0]).toEqual([])
      expect(store.state.tableau[1]).toEqual([createCard('clubs', 13, true)])
    })

    it('shows the place a card was dragged from, until the card is back', async () => {
      const { wrapper, store } = mountAttachedBoard()
      store.state = emptyState({
        waste: [createCard('clubs', 9, true), createCard('hearts', 5, true)],
        tableau: [[createCard('spades', 13, true)], [], [], [], [], [], []],
      })
      await vi.advanceTimersByTimeAsync(CARD_MOVE_ANIMATION_MS)
      const occupied = () => wrapper.findAll('.occupied').map((e) => e.element.closest('.pile-slot'))
      const [column] = wrapper.findAll('.tableau-row > .pile-slot').map((slot) => slot.element)

      const king = wrapper.get('[data-testid="card-spades-13"]').element
      firePointerEvent(king, 'pointerdown', { x: 10, y: 210 })
      await wrapper.vm.$nextTick()
      expect(occupied()).toEqual([])
      // Just a tap.
      firePointerEvent(king, 'pointerup', { x: 10, y: 210 })
      await wrapper.vm.$nextTick()
      expect(occupied()).toEqual([])
      firePointerEvent(king, 'pointerdown', { x: 10, y: 210 })
      firePointerEvent(king, 'pointermove', { x: 10, y: 400 })
      await wrapper.vm.$nextTick()
      expect(occupied()).toEqual([column])
      firePointerEvent(king, 'pointerup', { x: 890, y: 590 })
      await wrapper.vm.$nextTick()
      expect(store.state.moveCount).toBe(0)
      expect(occupied()).toEqual([column])
      // On its way back it stays above the piles it passes, like any move.
      expect([...wrapper.getComponent(CardAnimationLayer).props('animatingCardIds')]).toEqual(['spades-13'])
      await vi.advanceTimersByTimeAsync(CARD_MOVE_ANIMATION_MS)
      expect(occupied()).toEqual([])

      // Another card lies below this one.
      const five = wrapper.get('[data-testid="card-hearts-5"]').element
      firePointerEvent(five, 'pointerdown', { x: WASTE_X + 10, y: 10 })
      firePointerEvent(five, 'pointermove', { x: WASTE_X + 10, y: 400 })
      await wrapper.vm.$nextTick()
      expect(occupied()).toEqual([])
      firePointerEvent(five, 'pointerup', { x: 890, y: 590 })
    })

    it('drops anywhere in a column below its slot, not just on its top card', async () => {
      const { wrapper, store } = mountAttachedBoard()
      store.state = emptyState({
        tableau: [[createCard('clubs', 13, true)], [], [], [], [], [], []],
      })
      await wrapper.vm.$nextTick()

      await drag(
        wrapper,
        'card-clubs-13',
        { x: 0 * PITCH + 10, y: TABLEAU_Y + 10 },
        { x: 1 * PITCH + 10, y: TABLEAU_Y + 2000 },
      )

      expect(store.state.tableau[1]).toEqual([createCard('clubs', 13, true)])
    })

    it('does not start a drag for a non-draggable source, and applying no move leaves state untouched', async () => {
      const { wrapper, store } = mountAttachedBoard()
      store.state = emptyState({ stock: [createCard('spades', 1, false)] })
      await wrapper.vm.$nextTick()
      const before = store.state

      await drag(
        wrapper,
        'stock-pile',
        { x: 10, y: 10 },
        { x: FOUNDATION_X.spades + 10, y: 10 },
      )

      expect(store.state).toBe(before)
    })

    it('movement under the threshold is a tap, not a drag: the click that follows still selects normally', async () => {
      const { wrapper, store } = mountAttachedBoard()
      store.state = emptyState({ waste: [createCard('hearts', 5, true)] })
      await wrapper.vm.$nextTick()

      const card = wrapper.get('[data-testid="card-hearts-5"]')
      firePointerEvent(card.element, 'pointerdown', { x: WASTE_X + 10, y: 10 })
      firePointerEvent(card.element, 'pointermove', { x: WASTE_X + 12, y: 11 })
      firePointerEvent(card.element, 'pointerup', { x: WASTE_X + 12, y: 11 })
      await wrapper.vm.$nextTick()
      await card.trigger('click')

      expect(card.attributes('aria-pressed')).toBe('true')
      expect(store.state.waste).toEqual([createCard('hearts', 5, true)])
    })

    it('highlights the legal destination while a drag is in progress, before it is dropped', async () => {
      const { wrapper, store } = mountAttachedBoard()
      store.state = emptyState({ waste: [createCard('hearts', 1, true)] })
      await wrapper.vm.$nextTick()

      const card = wrapper.get('[data-testid="card-hearts-1"]')
      firePointerEvent(card.element, 'pointerdown', { x: WASTE_X + 10, y: 10 })
      firePointerEvent(card.element, 'pointermove', { x: FOUNDATION_X.hearts + 10, y: 10 })
      await wrapper.vm.$nextTick()

      // An ace has exactly one legal destination (its own empty foundation
      // — an empty tableau column only ever accepts a King), so this
      // should be the 'strong' single-destination highlight.
      expect(wrapper.get('[data-testid="foundation-empty-hearts"]').classes()).toContain('nav-strong')
    })

    it('leaves the click that follows a drag to work as usual', async () => {
      const { wrapper, store } = mountAttachedBoard()
      store.state = emptyState({ waste: [createCard('hearts', 5, true)] })
      await wrapper.vm.$nextTick()

      // Far enough to be a drag, but released over the same card: the
      // browser sends a click there, and a slipped tap should still select.
      const card = wrapper.get('[data-testid="card-hearts-5"]')
      firePointerEvent(card.element, 'pointerdown', { x: WASTE_X + 10, y: 10 })
      firePointerEvent(card.element, 'pointermove', { x: WASTE_X + 22, y: 10 })
      firePointerEvent(card.element, 'pointerup', { x: WASTE_X + 22, y: 10 })
      card.element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await wrapper.vm.$nextTick()

      expect(card.attributes('aria-pressed')).toBe('true')
      expect(store.state.waste).toEqual([createCard('hearts', 5, true)])
    })

    // Another finger, or a finger beside a mouse, can reach the buttons
    // while a card is held.
    describe('when cards move during a drag', () => {
      const ON_FIRST_COLUMN = { x: 10, y: TABLEAU_Y + 10 }

      async function mountEights() {
        const { wrapper, store } = mountAttachedBoard()
        // Either eight could go on the nine.
        store.state = emptyState({
          stock: [createCard('clubs', 8, false)],
          waste: [createCard('spades', 8, true)],
          tableau: [
            [createCard('hearts', 9, true)],
            // One card face down, or the board would offer to finish itself.
            [createCard('clubs', 2, false), createCard('diamonds', 3, true)],
            [],
            [],
            [],
            [],
            [],
          ],
        })
        await wrapper.vm.$nextTick()

        const hold = async (cardId: string, to = { x: WASTE_X + 40, y: 60 }) => {
          const card = wrapper.get(`[data-testid="card-${cardId}"]`).element
          firePointerEvent(card, 'pointerdown', { x: WASTE_X + 10, y: 10 })
          firePointerEvent(card, 'pointermove', to)
          await wrapper.vm.$nextTick()
        }
        const drop = async () => {
          firePointerEvent(document.body, 'pointermove', ON_FIRST_COLUMN)
          firePointerEvent(document.body, 'pointerup', ON_FIRST_COLUMN)
          await wrapper.vm.$nextTick()
        }
        // The board takes no move until the cards have landed.
        const land = async () => {
          vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
          await wrapper.vm.$nextTick()
        }
        const tapDeck = async () => {
          await wrapper.get('[data-testid="stock-pile"]').trigger('click')
          await land()
        }
        return { wrapper, store, hold, drop, land, tapDeck }
      }

      it('moves nothing on the drop after the deck was tapped', async () => {
        const { store, hold, drop, tapDeck } = await mountEights()
        await hold('spades-8')
        await tapDeck()
        await drop()

        expect(store.state.tableau[0]).toEqual([createCard('hearts', 9, true)])
        expect(store.state.waste).toEqual([createCard('spades', 8, true), createCard('clubs', 8, true)])
      })

      it('does the same when the held card has not been moved yet', async () => {
        const { store, hold, drop, tapDeck } = await mountEights()
        await hold('spades-8', { x: WASTE_X + 12, y: 10 })
        await tapDeck()
        await drop()

        expect(store.state.tableau[0]).toEqual([createCard('hearts', 9, true)])
      })

      it('moves nothing on the drop after an undo', async () => {
        const { store, hold, drop, land, tapDeck } = await mountEights()
        await tapDeck()
        await hold('clubs-8')
        store.undo()
        await land()
        await drop()

        expect(store.state.tableau[0]).toEqual([createCard('hearts', 9, true)])
        expect(store.state.waste).toEqual([createCard('spades', 8, true)])
      })

      it('puts the held card back at once, and lets the next drag start', async () => {
        const { wrapper, store, hold, drop, tapDeck } = await mountEights()
        await hold('spades-8')
        expect(wrapper.findAll('.nav-strong')).toHaveLength(1)
        await tapDeck()
        expect(wrapper.findAll('.nav-strong')).toHaveLength(0)

        await hold('clubs-8')
        await drop()

        expect(store.state.tableau[0]).toEqual([createCard('hearts', 9, true), createCard('clubs', 8, true)])
      })

      it('goes on with the drag when only the clock has moved', async () => {
        const { store, hold, drop } = await mountEights()
        await hold('spades-8')
        store.state = { ...store.state, elapsedSeconds: store.state.elapsedSeconds + 1 }
        await drop()

        expect(store.state.tableau[0]).toEqual([createCard('hearts', 9, true), createCard('spades', 8, true)])
      })
    })
  })
})

describe('keyboard shortcuts', () => {
  /** A small game in progress: one card to select and a face-down one, so
   * that the auto-complete prompt stays away. */
  async function mountPlaying() {
    const { wrapper, store } = mountBoard({ attachTo: document.body })
    store.state = emptyState({
      stock: [createCard('clubs', 2, false), createCard('clubs', 3, false)],
      tableau: [[createCard('clubs', 9, false), createCard('hearts', 7, true)], [], [], [], [], [], []],
    })
    await wrapper.vm.$nextTick()
    const press = async (key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
      target.dispatchEvent(event)
      await wrapper.vm.$nextTick()
      return event
    }
    const land = () => vi.advanceTimersByTime(1000)
    return { wrapper, store, press, land }
  }

  it('draws, undoes and redoes', async () => {
    const { store, press, land } = await mountPlaying()

    const event = await press('d')
    expect(store.state.waste).toHaveLength(1)
    expect(event.defaultPrevented).toBe(true)
    land()

    await press('z')
    expect(store.state.waste).toHaveLength(0)
    land()

    await press('y')
    expect(store.state.waste).toHaveLength(1)
    land()

    await press('z', { ctrlKey: true })
    expect(store.state.waste).toHaveLength(0)
  })

  it('waits for the cards to land, as the buttons do, and ignores a held key', async () => {
    const { store, press, land } = await mountPlaying()
    await press('d')
    await press('d')
    expect(store.state.waste).toHaveLength(1)
    land()
    await press('d', { repeat: true })
    expect(store.state.waste).toHaveLength(1)
    await press('d')
    expect(store.state.waste).toHaveLength(2)
  })

  it('pauses and resumes, and does nothing else while paused', async () => {
    const { store, press, land } = await mountPlaying()
    await press('d')
    land()
    await press('p')
    expect(store.state.status).toBe('paused')
    await press('d')
    await press('z')
    expect(store.state.waste).toHaveLength(1)
    await press('p')
    expect(store.state.status).toBe('playing')
  })

  it('clears the selection with Escape', async () => {
    const { wrapper, press } = await mountPlaying()
    const card = () => wrapper.get('[data-testid="card-hearts-7"]')
    await card().trigger('click')
    expect(card().attributes('aria-pressed')).toBe('true')
    await press('Escape')
    expect(card().attributes('aria-pressed')).toBe('false')
  })

  it('leaves Escape to whatever has already used it', async () => {
    const { wrapper, press } = await mountPlaying()
    const closeSomething = (event: Event) => event.preventDefault()
    document.addEventListener('keydown', closeSomething)
    const card = () => wrapper.get('[data-testid="card-hearts-7"]')
    await card().trigger('click')
    await press('Escape')
    document.removeEventListener('keydown', closeSomething)
    expect(card().attributes('aria-pressed')).toBe('true')
  })

  it('finishes the game with A once Auto is available', async () => {
    const { store, press } = await mountPlaying()
    await press('a')
    expect(store.isAutoCompleting).toBe(false)

    const complete = (suit: Suit, upTo: number) =>
      RANKS.filter((rank) => rank <= upTo).map((rank) => createCard(suit, rank, true))
    store.state = emptyState({
      tableau: [[createCard('hearts', 13, true)], [], [], [], [], [], []],
      foundations: {
        clubs: complete('clubs', 13),
        diamonds: complete('diamonds', 13),
        hearts: complete('hearts', 12),
        spades: complete('spades', 13),
      },
    })
    await vi.advanceTimersByTimeAsync(0)
    await press('n') // no such shortcut
    await press('Escape') // declines the prompt
    await press('a')
    expect(store.isAutoCompleting).toBe(true)
  })

  it('stays out of the way of a dialog', async () => {
    const { store, wrapper, press } = await mountPlaying()
    const dialog = mount(
      defineComponent({
        setup() {
          const el = ref<HTMLElement | null>(null)
          useDialogFocus(el, () => {})
          return { el }
        },
        template: '<div ref="el" tabindex="-1" />',
      }),
      { attachTo: document.body },
    )
    await wrapper.vm.$nextTick()
    await press('d')
    expect(store.state.waste).toHaveLength(0)
    dialog.unmount()
    await press('d')
    expect(store.state.waste).toHaveLength(1)
  })

  it('stays out of text fields', async () => {
    const { store, press } = await mountPlaying()
    const input = document.body.appendChild(document.createElement('input'))
    const event = await press('d', {}, input)
    input.remove()
    expect(store.state.waste).toHaveLength(0)
    expect(event.defaultPrevented).toBe(false)
  })

  it('leaves the board alone during a drag', async () => {
    const { store, wrapper, press } = await mountPlaying()
    await wrapper.get('[data-testid="card-hearts-7"]').trigger('pointerdown', { button: 0, pointerId: 1 })
    await press('d')
    expect(store.state.waste).toHaveLength(0)
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }))
    await press('d')
    expect(store.state.waste).toHaveLength(1)
  })

  it('keeps the focus on a card that Undo moves back', async () => {
    const { wrapper, store, press, land } = await mountPlaying()
    store.state = emptyState({
      stock: [createCard('clubs', 2, false)],
      tableau: [
        [createCard('clubs', 9, false), createCard('hearts', 7, true)],
        [createCard('spades', 8, true)],
        [createCard('clubs', 4, false), createCard('clubs', 5, true)],
        [],
        [],
        [],
        [],
      ],
    })
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="card-hearts-7"]').trigger('click')
    await wrapper.get('[data-testid="card-spades-8"]').trigger('click')
    expect(store.state.tableau[1]).toHaveLength(2)
    land()
    const focused = () => (document.activeElement as HTMLElement).dataset.testid
    await wrapper.vm.$nextTick()
    expect(focused()).toBe('card-hearts-7')

    await press('z')
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    expect(store.state.tableau[0]).toHaveLength(2)
    expect(focused()).toBe('card-hearts-7')
  })

  it('can be turned off', async () => {
    const { store, press } = await mountPlaying()
    useSettingsStore().setKeyboardShortcutsEnabled(false)
    await press('d')
    expect(store.state.waste).toHaveLength(0)
  })

  it('stops with the board', async () => {
    const { store, wrapper, press } = await mountPlaying()
    wrapper.unmount()
    await press('d')
    expect(store.state.waste).toHaveLength(0)
  })
})

describe('the win screen', () => {
  /** Plays the last card, the king of spades, the way the player would. */
  async function mountWon({ landed = true } = {}) {
    const { wrapper, store } = mountBoard({ attachTo: document.body })
    const complete = (suit: Suit) => RANKS.map((rank) => createCard(suit, rank, true))
    store.state = emptyState({
      foundations: {
        clubs: complete('clubs'),
        diamonds: complete('diamonds'),
        hearts: complete('hearts'),
        spades: complete('spades').slice(0, 12),
      },
      tableau: [[createCard('spades', 13, true)], [], [], [], [], [], []],
      moveCount: 100,
    })
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="card-spades-13"]').trigger('click')
    await wrapper.get('[data-testid="card-spades-12"]').trigger('click')
    if (landed) await vi.advanceTimersByTimeAsync(CARD_MOVE_ANIMATION_MS)
    const button = (name: string) =>
      wrapper.findAll('.win-banner button').find((candidate) => candidate.text() === name)!
    const isShown = () => wrapper.find('.win-banner').exists()
    const press = async (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      document.activeElement!.dispatchEvent(event)
      await wrapper.vm.$nextTick()
    }
    return { wrapper, store, button, isShown, press }
  }

  it('starts the next game at once, and counts the win only once', async () => {
    const { store, button, isShown } = await mountWon()
    await button('New Game').trigger('click')

    expect(isShown()).toBe(false)
    expect(store.state).toMatchObject({ status: 'playing', moveCount: 0 })
    expect(store.statistics[1]).toMatchObject({ wins: 1, losses: 0 })
    expect(document.activeElement?.getAttribute('data-testid')).toBe('stock-pile')
  })

  it('closes to show the finished board, and is back for the next win', async () => {
    const { wrapper, store, button, isShown } = await mountWon()
    const finished = store.state
    await button('Close').trigger('click')

    expect(isShown()).toBe(false)
    expect(store.state).toBe(finished)
    expect(document.activeElement?.getAttribute('data-testid')).toBe('stock-pile')

    store.newGame()
    await wrapper.vm.$nextTick()
    store.state = { ...finished }
    await wrapper.vm.$nextTick()
    expect(isShown()).toBe(true)
  })

  it('shows again when the page is opened again', async () => {
    const { wrapper, button } = await mountWon()
    await button('Close').trigger('click')
    wrapper.unmount()

    expect(mountBoard().wrapper.find('.win-banner').exists()).toBe(true)
  })

  it('waits for the last card to land, so that a tap meant for the board does nothing', async () => {
    const { store, button, isShown, press } = await mountWon({ landed: false })
    await button('New Game').trigger('click')
    await button('Close').trigger('click')
    await press('Escape')

    expect(isShown()).toBe(true)
    expect(store.isWon).toBe(true)
  })

  it('closes with Escape, even with the shortcuts turned off', async () => {
    const { isShown, press } = await mountWon()
    useSettingsStore().setKeyboardShortcutsEnabled(false)
    await press('Escape')
    expect(isShown()).toBe(false)
  })

  it('leaves an Escape alone that has closed a menu or belongs to a dialog', async () => {
    const { wrapper, isShown, press } = await mountWon()
    const closeMenu = (event: Event) => event.preventDefault()
    document.addEventListener('keydown', closeMenu)
    await press('Escape')
    document.removeEventListener('keydown', closeMenu)
    expect(isShown()).toBe(true)

    const dialog = mount(
      defineComponent({
        setup() {
          const el = ref<HTMLElement | null>(null)
          useDialogFocus(el, () => {})
          return { el }
        },
        template: '<div ref="el" tabindex="-1" />',
      }),
      { attachTo: document.body },
    )
    await wrapper.vm.$nextTick()
    await press('Escape')
    expect(isShown()).toBe(true)
    dialog.unmount()
  })

  it('takes the focus, but not from a menu or a dialog', async () => {
    const { wrapper, store, button } = await mountWon()
    expect(document.activeElement).toBe(wrapper.get('.win-banner').element)

    const finished = store.state
    await button('New Game').trigger('click')
    const elsewhere = document.body.appendChild(document.createElement('button'))
    elsewhere.focus()
    store.state = { ...finished }
    await wrapper.vm.$nextTick()
    expect(document.activeElement).toBe(elsewhere)
    elsewhere.remove()
  })
})

describe('the win of a daily deal', () => {
  const won = (daily?: string) => emptyState({ status: 'won', moveCount: 90, daily })

  it.each([
    [[], 'Daily Deal cleared'],
    [['2026-12-27'], 'Daily Deal cleared, 2 days in a row'],
  ])('is named, with the streak (after %j)', async (before, text) => {
    const { wrapper, store } = mountBoard()
    store.wonDays = before
    store.state = won('2026-12-28')
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.daily-win').text()).toBe(text)
  })

  it('names the day if it was an earlier one', async () => {
    const { wrapper, store } = mountBoard()
    store.wonDays = ['2026-12-13']
    store.state = { ...won('2026-12-14'), dailyLate: true }
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.daily-win').text()).toBe('Daily Deal of December 14 cleared')
    expect(wrapper.find('.month-complete').exists()).toBe(false)
  })

  it('says so when it completes a month', async () => {
    const { wrapper, store } = mountBoard()
    store.state = won('2026-12-31')
    store.completedMonth = '2026-12'
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.month-complete').text()).toBe('December complete')
    expect(wrapper.find('.month-complete [data-icon="trophy"]').exists()).toBe(true)
  })

  it('is not mentioned after any other win', async () => {
    const { wrapper, store } = mountBoard()
    store.state = won()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.win-stats').exists()).toBe(true)
    expect(wrapper.find('.daily-win').exists()).toBe(false)
  })
})
