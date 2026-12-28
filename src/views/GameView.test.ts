// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { STORAGE_KEY } from '../persistence/gameStorage'
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../persistence/settingsStorage'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import GameView from './GameView.vue'

function mountView(attachTo?: HTMLElement) {
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(GameView, { global: { plugins: [pinia] }, attachTo })
}

// The header's own "open" button — always mounted (see GameToolbar.vue's
// own comment), regardless of whether the sidebar is currently open.
function headerToggle(wrapper: ReturnType<typeof mount>) {
  return wrapper.get('.toolbar [aria-controls="app-sidebar"]')
}

// The panel's own in-panel "close" button — a real DOM child of the
// sliding <aside>, only mounted while open.
function panelClose(wrapper: ReturnType<typeof mount>) {
  return wrapper.get('aside#app-sidebar [aria-controls="app-sidebar"]')
}

function aside(wrapper: ReturnType<typeof mount>) {
  return wrapper.get('#app-sidebar')
}

// MobileSidebarMenu.vue's own toggle button — a completely separate
// control from the PC header/panel toggles above (different
// aria-controls target), always mounted regardless of viewport width in
// jsdom (the <=600px media query that actually hides it on PC can't be
// evaluated here — see that component's own test file for its logic-level
// coverage, and the manual browser check for the visual breakpoint split).
function mobileMenuToggle(wrapper: ReturnType<typeof mount>) {
  return wrapper.get('[aria-controls="mobile-sidebar-menu-panel"]')
}

// Someone who has been here before: a new player is asked about the practice
// first (see the last tests).
beforeEach(() => {
  localStorage.clear()
  saveSettings({ ...DEFAULT_SETTINGS, practiceOffered: true })
})

// A modal left open would keep catching Escape in every later test.
enableAutoUnmount(afterEach)

// Regression coverage for a bug where clicking the hamburger button only
// added icon buttons inside the header instead of showing an actual
// sidebar panel — invisible to Sidebar.vue's own isolated unit tests, since
// those never mount it alongside the toolbar/board it's meant to displace.
// The sidebar is a fixed overlay (Sidebar.vue's own CSS handles position/
// z-index/transform), so this only checks the open/close wiring here, not
// layout geometry — that's verified in the browser instead.
describe('GameView sidebar integration', () => {
  it('starts closed: only the header button exists, interactive, showing the opening state', () => {
    const wrapper = mountView()

    expect(aside(wrapper).classes()).not.toContain('sidebar--open')
    expect(wrapper.findAll('[aria-controls="app-sidebar"]')).toHaveLength(1)
    const toggle = headerToggle(wrapper)
    expect(toggle.attributes('aria-label')).toBe('Open sidebar')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('inert')).toBeUndefined()
  })

  it('opening mounts the in-panel close button without removing the header button, and makes it inert', async () => {
    const wrapper = mountView()

    await headerToggle(wrapper).trigger('click')

    expect(aside(wrapper).classes()).toContain('sidebar--open')
    // Both now exist at once — the header button is still mounted, just
    // covered by the (higher z-index) open panel and inert; the panel's
    // own close button is a real descendant of the sliding <aside>, not a
    // sibling merely positioned to look aligned with it.
    expect(wrapper.findAll('[aria-controls="app-sidebar"]')).toHaveLength(2)
    expect(headerToggle(wrapper).attributes('inert')).toBeDefined()
    const close = panelClose(wrapper)
    expect(close.attributes('aria-label')).toBe('Close sidebar')
    expect(close.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[aria-label="Settings"]').exists()).toBe(true)
  })

  it('closing (via the in-panel button) unmounts that button and makes the header button interactive again immediately', async () => {
    const wrapper = mountView()
    await headerToggle(wrapper).trigger('click')

    await panelClose(wrapper).trigger('click')

    // No transitionend/animation-completion wait needed — the header
    // button's own interactivity is a direct function of sidebarOpen, not
    // of whether the slide-out has visually finished.
    expect(aside(wrapper).classes()).not.toContain('sidebar--open')
    expect(wrapper.findAll('[aria-controls="app-sidebar"]')).toHaveLength(1)
    expect(headerToggle(wrapper).attributes('inert')).toBeUndefined()
  })

  it('closes on Escape, restoring the header button immediately', async () => {
    const wrapper = mountView()
    await headerToggle(wrapper).trigger('click')

    await document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()

    expect(aside(wrapper).classes()).not.toContain('sidebar--open')
    expect(wrapper.findAll('[aria-controls="app-sidebar"]')).toHaveLength(1)
    expect(headerToggle(wrapper).attributes('inert')).toBeUndefined()
  })

  describe('keyboard focus', () => {
    function pressEscape() {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    }

    async function openWithFocus() {
      const wrapper = mountView(document.body)
      const toggle = headerToggle(wrapper).element as HTMLElement
      toggle.focus()
      await headerToggle(wrapper).trigger('click')
      await wrapper.vm.$nextTick()
      return { wrapper, toggle }
    }

    it('moves into the panel on open, since the button used becomes inert', async () => {
      const { wrapper } = await openWithFocus()
      expect(document.activeElement).toBe(panelClose(wrapper).element)
    })

    it('returns to the header button when closed via the in-panel button', async () => {
      const { wrapper, toggle } = await openWithFocus()
      await panelClose(wrapper).trigger('click')
      await wrapper.vm.$nextTick()
      expect(document.activeElement).toBe(toggle)
    })

    it('returns to the header button when closed via Escape', async () => {
      const { wrapper, toggle } = await openWithFocus()
      pressEscape()
      await wrapper.vm.$nextTick()
      expect(document.activeElement).toBe(toggle)
    })

    it('leaves focus alone on close if it had already moved elsewhere', async () => {
      const { wrapper } = await openWithFocus()
      const stock = wrapper.get<HTMLElement>('[data-testid="stock-pile"]').element
      stock.focus()
      pressEscape()
      await wrapper.vm.$nextTick()
      expect(aside(wrapper).classes()).not.toContain('sidebar--open')
      expect(document.activeElement).toBe(stock)
    })

    it('does not take focus on page load', () => {
      mountView(document.body)
      expect(document.activeElement).toBe(document.body)
    })
  })

  it('survives repeated open/close cycles', async () => {
    const wrapper = mountView()

    for (let i = 0; i < 5; i++) {
      await headerToggle(wrapper).trigger('click') // open
      expect(wrapper.findAll('[aria-controls="app-sidebar"]')).toHaveLength(2)

      await panelClose(wrapper).trigger('click') // close
      expect(wrapper.findAll('[aria-controls="app-sidebar"]')).toHaveLength(1)
    }
  })

  it('keeps the menu icon on the header button and the close icon on the panel', async () => {
    const wrapper = mountView()
    expect(headerToggle(wrapper).find('[data-icon="menu"]').exists()).toBe(true)

    await headerToggle(wrapper).trigger('click')

    expect(headerToggle(wrapper).find('[data-icon="menu"]').exists()).toBe(true)
    expect(panelClose(wrapper).find('[data-icon="close"]').exists()).toBe(true)
  })
})

// activeModal now lives here (GameView.vue), not inside Sidebar.vue, so
// both the PC panel and MobileSidebarMenu.vue's own mobile capsule can
// open the exact same SettingsModal/SeedModal instances through the same
// state — this is the integration coverage for that shared wiring.
describe('GameView modal integration', () => {
  it('opens Settings via the PC sidebar panel', async () => {
    const wrapper = mountView()
    await headerToggle(wrapper).trigger('click')

    await wrapper.get('[aria-label="Settings"]').trigger('click')

    expect(wrapper.find('[aria-label="Settings"][aria-modal="true"]').exists()).toBe(true)
  })

  it('opens Seed via the PC sidebar panel', async () => {
    const wrapper = mountView()
    await headerToggle(wrapper).trigger('click')

    await wrapper.get('[aria-label="Seed"]').trigger('click')

    expect(wrapper.find('[aria-label="Seed"][aria-modal="true"]').exists()).toBe(true)
  })

  it('opens Statistics via the PC sidebar panel', async () => {
    const wrapper = mountView()
    await headerToggle(wrapper).trigger('click')

    await wrapper.get('[aria-label="Statistics"]').trigger('click')

    expect(wrapper.find('[aria-label="Statistics"][aria-modal="true"]').exists()).toBe(true)
  })

  it.each([
    ['How to Play', 'the PC sidebar panel', headerToggle, 'aside'],
    ['How to Play', 'the mobile menu', mobileMenuToggle, '.mobile-sidebar-menu'],
    ['About', 'the PC sidebar panel', headerToggle, 'aside'],
    ['About', 'the mobile menu', mobileMenuToggle, '.mobile-sidebar-menu'],
  ])('opens %s via %s, and Escape returns to where it was', async (name, _, toggle, menu) => {
    const wrapper = mountView(document.body)
    await toggle(wrapper).trigger('click')
    const item = wrapper.get<HTMLElement>(`${menu} [aria-label="${name}"]`)
    item.element.focus()
    await item.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find(`[aria-label="${name}"][aria-modal="true"]`).exists()).toBe(true)

    pressEscape()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[aria-modal="true"]').exists()).toBe(false)
    expect(document.activeElement).toBe(menu === 'aside' ? item.element : toggle(wrapper).element)
  })

  it('opens Settings via MobileSidebarMenu.vue, independent of the PC panel', async () => {
    const wrapper = mountView()
    await mobileMenuToggle(wrapper).trigger('click')

    await wrapper.get('.mobile-sidebar-menu [aria-label="Settings"]').trigger('click')

    expect(wrapper.find('[aria-label="Settings"][aria-modal="true"]').exists()).toBe(true)
    expect(aside(wrapper).classes()).not.toContain('sidebar--open')
  })

  it('opens Seed via MobileSidebarMenu.vue, independent of the PC panel', async () => {
    const wrapper = mountView()
    await mobileMenuToggle(wrapper).trigger('click')

    await wrapper.get('.mobile-sidebar-menu [aria-label="Seed"]').trigger('click')

    expect(wrapper.find('[aria-label="Seed"][aria-modal="true"]').exists()).toBe(true)
    expect(aside(wrapper).classes()).not.toContain('sidebar--open')
  })

  it('closes the open modal via its own close button, regardless of which menu opened it', async () => {
    const wrapper = mountView()
    await mobileMenuToggle(wrapper).trigger('click')
    await wrapper.get('.mobile-sidebar-menu [aria-label="Settings"]').trigger('click')

    await wrapper.get('[aria-label="Close"]').trigger('click')

    expect(wrapper.find('[aria-modal="true"]').exists()).toBe(false)
  })

  function pressEscape() {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  }

  it('Escape closes the modal first, returning focus to its PC sidebar item, then the sidebar', async () => {
    const wrapper = mountView(document.body)
    await headerToggle(wrapper).trigger('click')
    const item = wrapper.get<HTMLElement>('aside [aria-label="Settings"]')
    item.element.focus()
    await item.trigger('click')
    await wrapper.vm.$nextTick()
    expect(document.activeElement?.getAttribute('role')).toBe('dialog')

    pressEscape()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[aria-modal="true"]').exists()).toBe(false)
    expect(aside(wrapper).classes()).toContain('sidebar--open')
    expect(document.activeElement).toBe(item.element)

    pressEscape()
    await wrapper.vm.$nextTick()
    expect(aside(wrapper).classes()).not.toContain('sidebar--open')
  })

  it.each(['Statistics', 'Settings', 'Seed'])(
    'Escape closes %s opened from the mobile menu, returning focus to the menu button',
    async (label) => {
      const wrapper = mountView(document.body)
      await mobileMenuToggle(wrapper).trigger('click')
      const item = wrapper.get<HTMLElement>(`#mobile-sidebar-menu-panel [aria-label="${label}"]`)
      item.element.focus()
      await item.trigger('click')
      await wrapper.vm.$nextTick()
      expect(document.activeElement?.getAttribute('aria-label')).toBe(label)
      expect(document.activeElement?.getAttribute('role')).toBe('dialog')

      pressEscape()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[aria-modal="true"]').exists()).toBe(false)
      expect(document.activeElement).toBe(mobileMenuToggle(wrapper).element)
    },
  )
})

describe('GameView clock while a dialog is open', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  /** A game with the clock running, and the dialog opened from a menu. */
  async function openWhilePlaying(label: string, mobile = false) {
    const wrapper = mountView(document.body)
    const store = useGameStore()
    store.newGame(7)
    store.clickStock()
    vi.advanceTimersByTime(3000)
    await (mobile ? mobileMenuToggle(wrapper) : headerToggle(wrapper)).trigger('click')
    // The menu alone does not stop it: the cards are still in view.
    vi.advanceTimersByTime(1000)
    expect(store.state).toMatchObject({ status: 'playing', elapsedSeconds: 4 })
    const menu = mobile ? '#mobile-sidebar-menu-panel' : 'aside'
    await wrapper.get(`${menu} [aria-label^="${label}"]`).trigger('click')
    return { wrapper, store }
  }
  const areCardsHidden = (wrapper: ReturnType<typeof mountView>) =>
    ['.top-row', '.tableau-row'].map((row) => wrapper.get<HTMLElement>(row).element.style.visibility === 'hidden')

  it.each(['Settings', 'Statistics', 'Seed', 'Daily Deal', 'How to Play', 'About'])(
    '%s stops the clock and hides the cards until it is closed',
    async (label) => {
      for (const mobile of [false, true]) {
        const { wrapper, store } = await openWhilePlaying(label, mobile)
        vi.advanceTimersByTime(60_000)
        expect(store.state.elapsedSeconds).toBe(4)
        expect(areCardsHidden(wrapper)).toEqual([true, true])

        await wrapper.get('[aria-label="Close"]').trigger('click')
        expect(areCardsHidden(wrapper)).toEqual([false, false])
        vi.advanceTimersByTime(2000)
        expect(store.state.elapsedSeconds).toBe(6)
        wrapper.unmount()
        store.$dispose()
      }
    },
  )

  it('keeps going while the player is only asked about restarting', async () => {
    const { wrapper, store } = await openWhilePlaying('Restart')
    expect(wrapper.find('[aria-modal="true"]').exists()).toBe(true)
    vi.advanceTimersByTime(2000)
    expect(store.state.elapsedSeconds).toBe(6)
    expect(areCardsHidden(wrapper)).toEqual([false, false])
  })

  it('leaves the game paused if it was before', async () => {
    const wrapper = mountView(document.body)
    const store = useGameStore()
    store.newGame(7)
    store.clickStock()
    store.pause()
    await headerToggle(wrapper).trigger('click')
    await wrapper.get('aside [aria-label="Settings"]').trigger('click')
    await wrapper.get('[aria-label="Close"]').trigger('click')
    expect(store.state.status).toBe('paused')
    expect(areCardsHidden(wrapper)).toEqual([true, true])
  })

  it('shows the cards of a deal nobody has played yet', async () => {
    const wrapper = mountView(document.body)
    await headerToggle(wrapper).trigger('click')
    await wrapper.get('aside [aria-label="Settings"]').trigger('click')
    expect(areCardsHidden(wrapper)).toEqual([false, false])
  })
})

describe('GameView restart', () => {
  function pressEscape() {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  }

  function dialog(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('[role="alertdialog"][aria-label="Restart this game?"]')
  }

  function answer(wrapper: ReturnType<typeof mount>, label: 'YES' | 'NO') {
    return dialog(wrapper)
      .findAll('button')
      .find((button) => button.text() === label)!
      .trigger('click')
  }

  async function chooseFromSidebar(moves: number) {
    const wrapper = mountView(document.body)
    const store = useGameStore()
    store.newGame(42)
    for (let i = 0; i < moves; i++) store.clickStock()
    await headerToggle(wrapper).trigger('click')
    const item = wrapper.get<HTMLElement>('aside [aria-label="Restart"]')
    item.element.focus()
    await item.trigger('click')
    await wrapper.vm.$nextTick()
    return { wrapper, store, item }
  }

  async function chooseFromMobileMenu(moves: number) {
    const wrapper = mountView(document.body)
    const store = useGameStore()
    store.newGame(42)
    for (let i = 0; i < moves; i++) store.clickStock()
    await mobileMenuToggle(wrapper).trigger('click')
    await wrapper.get('.mobile-sidebar-menu [aria-label="Restart"]').trigger('click')
    await wrapper.vm.$nextTick()
    return { wrapper, store }
  }

  it('asks before giving up progress, and changes nothing until answered', async () => {
    const { wrapper, store } = await chooseFromSidebar(2)

    expect(dialog(wrapper).exists()).toBe(true)
    expect(document.activeElement).toBe(dialog(wrapper).element)
    expect(store.state.moveCount).toBe(2)
  })

  it('YES restarts the same seed and closes the sidebar, handing focus to the header button', async () => {
    const { wrapper, store } = await chooseFromSidebar(2)

    await answer(wrapper, 'YES')
    await wrapper.vm.$nextTick()

    expect(store.state.seed).toBe(42)
    expect(store.state.moveCount).toBe(0)
    expect(dialog(wrapper).exists()).toBe(false)
    expect(aside(wrapper).classes()).not.toContain('sidebar--open')
    expect(document.activeElement).toBe(headerToggle(wrapper).element)
  })

  it.each(['NO', 'Escape'])('%s keeps the game, returning focus to the sidebar item', async (how) => {
    const { wrapper, store, item } = await chooseFromSidebar(2)

    if (how === 'NO') await answer(wrapper, 'NO')
    else pressEscape()
    await wrapper.vm.$nextTick()

    expect(store.state.moveCount).toBe(2)
    expect(dialog(wrapper).exists()).toBe(false)
    expect(aside(wrapper).classes()).toContain('sidebar--open')
    expect(document.activeElement).toBe(item.element)
  })

  it('does not ask when there is nothing to lose', async () => {
    const { wrapper, store } = await chooseFromSidebar(0)

    expect(dialog(wrapper).exists()).toBe(false)
    expect(store.state.seed).toBe(42)
    expect(aside(wrapper).classes()).not.toContain('sidebar--open')
  })

  it('works from the mobile menu too, returning focus to the menu button', async () => {
    const { wrapper, store } = await chooseFromMobileMenu(2)
    expect(dialog(wrapper).exists()).toBe(true)

    await answer(wrapper, 'YES')
    await wrapper.vm.$nextTick()

    expect(store.state.seed).toBe(42)
    expect(store.state.moveCount).toBe(0)
    expect(document.activeElement).toBe(mobileMenuToggle(wrapper).element)
  })
})

describe('GameView save-failure notice', () => {
  it('tells the player when progress could not be saved, without blocking play', async () => {
    const wrapper = mountView()
    const store = useGameStore()
    const broken = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })

    try {
      store.clickStock()
      await wrapper.vm.$nextTick()

      expect(wrapper.text()).toContain("Couldn't save your progress")
      expect(store.isPlayable).toBe(true)
    } finally {
      broken.mockRestore()
    }
  })
})

describe('GameView broken-save notice', () => {
  it('explains that the saved game was replaced, and can be dismissed', async () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json')
    const wrapper = mountView()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain("Your saved game couldn't be restored")
    await wrapper.get('button[aria-label="Dismiss"]').trigger('click')
    expect(wrapper.text()).not.toContain("Your saved game couldn't be restored")
  })

  it('shows nothing on a first visit', async () => {
    const wrapper = mountView()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.notice-bar').exists()).toBe(false)
  })
})

describe('GameView background', () => {
  it('is the chosen one, and changes at once', async () => {
    const wrapper = mountView()
    expect(wrapper.get('.game-view').classes()).toContain('background-aurora')

    useSettingsStore().setBackground('green')
    await wrapper.vm.$nextTick()

    expect(wrapper.get('.game-view').classes()).toContain('background-green')
    expect(wrapper.get('.game-view').classes()).not.toContain('background-aurora')
  })

  it('reaches what lies outside the page: behind it, and the browser around it', async () => {
    const themeColor = document.createElement('meta')
    themeColor.name = 'theme-color'
    document.head.append(themeColor)
    try {
      mountView()
      const behind = () => document.documentElement.style.getPropertyValue('--color-background')
      expect([behind(), themeColor.content]).toEqual(['#0d5444', '#10604b'])

      useSettingsStore().setBackground('burgundy')
      await nextTick()
      expect([behind(), themeColor.content]).toEqual(['#541a2c', '#652033'])

      useSettingsStore().setBackground('green')
      await nextTick()
      expect([behind(), themeColor.content]).toEqual(['#0d5444', '#10604b'])
    } finally {
      themeColor.remove()
      document.documentElement.removeAttribute('style')
    }
  })
})

describe('GameView daily deal', () => {
  it.each([
    ['the PC sidebar panel', headerToggle, 'aside'],
    ['the mobile menu', mobileMenuToggle, '.mobile-sidebar-menu'],
  ])('starts from %s and shows the board', async (_, toggle, menu) => {
    const wrapper = mountView(document.body)
    await toggle(wrapper).trigger('click')
    await wrapper.get(`${menu} [aria-label^="Daily Deal"]`).trigger('click')
    const dialog = wrapper.get('[role="dialog"][aria-label="Daily Deal"]')
    await dialog.findAll('button').find((button) => button.text() === 'Play')!.trigger('click')

    expect(useGameStore().playingDaily).toBe(useGameStore().today)
    expect(wrapper.find('[aria-modal="true"]').exists()).toBe(false)
    expect(aside(wrapper).classes()).not.toContain('sidebar--open')
  })

  it('takes the mark off the menu once the deal is won', async () => {
    const wrapper = mountView()
    await headerToggle(wrapper).trigger('click')
    expect(wrapper.find('aside .pending-mark').exists()).toBe(true)
    const store = useGameStore()
    store.wonDays = [store.today]
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.pending-mark').exists()).toBe(false)
  })
})

describe('GameView practice', () => {
  const invitation = (wrapper: ReturnType<typeof mountView>) => wrapper.find('[aria-label="Practice"] .prompt-title')
  const practice = (wrapper: ReturnType<typeof mountView>) => wrapper.find('.practice')
  const button = (wrapper: ReturnType<typeof mountView>, text: string) =>
    wrapper.findAll('button').find((candidate) => candidate.text() === text)!

  describe('for a new player', () => {
    beforeEach(() => localStorage.clear())

    it('is offered once, and starts at a tap', async () => {
      const wrapper = mountView(document.body)
      expect(invitation(wrapper).text()).toBe('New to Klondike?')
      await button(wrapper, 'Practice').trigger('click')
      expect(invitation(wrapper).exists()).toBe(false)
      expect(practice(wrapper).exists()).toBe(true)
      await button(wrapper, 'Skip').trigger('click')
      expect(practice(wrapper).exists()).toBe(false)
      wrapper.unmount()

      expect(invitation(mountView()).exists()).toBe(false)
    })

    it.each(['Not Now', 'Escape'])('is not offered again after %s', async (answer) => {
      const wrapper = mountView(document.body)
      await nextTick()
      if (answer === 'Escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      else await button(wrapper, answer).trigger('click')
      await nextTick()
      expect(wrapper.find('[aria-modal="true"]').exists()).toBe(false)
      expect(loadSettings().practiceOffered).toBe(true)
      expect(useGameStore().state.status).not.toBe('paused')
      wrapper.unmount()

      expect(invitation(mountView()).exists()).toBe(false)
    })
  })

  it('is not offered to someone who has played before there was a practice', async () => {
    localStorage.clear()
    const wrapper = mountView()
    useGameStore().clickStock()
    wrapper.unmount()
    expect(loadSettings().practiceOffered).toBe(false)

    expect(invitation(mountView()).exists()).toBe(false)
  })

  it('is not offered on top of the notice about a broken save', () => {
    localStorage.clear()
    localStorage.setItem(STORAGE_KEY, '{')
    expect(invitation(mountView()).exists()).toBe(false)
  })

  it('opens from How to Play, and leaves the game and everything saved as it was', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mountView(document.body)
      const store = useGameStore()
      store.newGame(7)
      store.clickStock()
      vi.advanceTimersByTime(3000)
      await headerToggle(wrapper).trigger('click')
      await wrapper.get('aside [aria-label="How to Play"]').trigger('click')
      const before = store.state
      const saved = { ...localStorage }

      await button(wrapper, 'Start Practice').trigger('click')
      expect(wrapper.find('[aria-label="How to Play"][role="dialog"]').exists()).toBe(false)
      const practiceButton = (name: string) => practice(wrapper).get(`[data-testid="${name}"]`)
      await practiceButton('stock-pile').trigger('click')
      await vi.advanceTimersByTimeAsync(60_000)
      await practice(wrapper).get('.next').trigger('click')
      await practiceButton('card-hearts-5').trigger('click')
      await practiceButton('card-clubs-6').trigger('click')
      await vi.advanceTimersByTimeAsync(60_000)
      expect(practice(wrapper).get('.message').text()).toContain('alternating colors')

      expect(store.state).toEqual(before)
      expect({ ...localStorage }).toEqual(saved)

      await button(wrapper, 'Skip').trigger('click')
      expect(aside(wrapper).classes()).not.toContain('sidebar--open')
      expect(store.state).toEqual({ ...before, status: 'playing' })
      vi.advanceTimersByTime(2000)
      expect(store.state.elapsedSeconds).toBe(before.elapsedSeconds + 2)
    } finally {
      vi.useRealTimers()
    }
  })
})
