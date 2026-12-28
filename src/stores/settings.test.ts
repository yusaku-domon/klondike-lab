// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSettings, saveSettings, STORAGE_KEY } from '../persistence/settingsStorage'
import { useSettingsStore } from './settings'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useSettingsStore', () => {
  it('defaults moveNavigationEnabled to true when nothing was saved', () => {
    const store = useSettingsStore()
    expect(store.moveNavigationEnabled).toBe(true)
  })

  it('restores a previously saved false value on init', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ moveNavigationEnabled: false, cardDesign: 'classic' }),
    )
    const store = useSettingsStore()
    expect(store.moveNavigationEnabled).toBe(false)
  })

  it('setMoveNavigationEnabled updates state and persists immediately', () => {
    const store = useSettingsStore()

    store.setMoveNavigationEnabled(false)
    expect(store.moveNavigationEnabled).toBe(false)
    expect(loadSettings().moveNavigationEnabled).toBe(false)

    store.setMoveNavigationEnabled(true)
    expect(store.moveNavigationEnabled).toBe(true)
    expect(loadSettings().moveNavigationEnabled).toBe(true)
  })

  it('defaults cardDesign to classic when nothing was saved', () => {
    const store = useSettingsStore()
    expect(store.cardDesign).toBe('classic')
  })

  it('restores a previously saved cardDesign on init', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ moveNavigationEnabled: true, cardDesign: 'saulspatz' }),
    )
    const store = useSettingsStore()
    expect(store.cardDesign).toBe('saulspatz')
  })

  it('setCardDesign updates state and persists immediately, without touching moveNavigationEnabled', () => {
    const store = useSettingsStore()
    store.setMoveNavigationEnabled(false)

    store.setCardDesign('saulspatz')

    expect(store.cardDesign).toBe('saulspatz')
    expect(loadSettings().cardDesign).toBe('saulspatz')
    // The other setting's own persisted value must survive this call.
    expect(loadSettings().moveNavigationEnabled).toBe(false)
  })

  it('setCardBack updates state and persists', () => {
    const store = useSettingsStore()
    expect(store.cardBack).toBe('dotted-lattice')

    store.setCardBack('lattice')

    expect(store.cardBack).toBe('lattice')
    expect(loadSettings().cardBack).toBe('lattice')
  })

  it('setSpatzBack updates state and persists, apart from the back of the other designs', () => {
    const store = useSettingsStore()
    expect(store.spatzBack).toBe('blue-lattice')
    store.setCardBack('chevrons')

    store.setSpatzBack('blue-stars')

    expect(store.spatzBack).toBe('blue-stars')
    expect(loadSettings()).toMatchObject({ spatzBack: 'blue-stars', cardBack: 'chevrons' })
  })

  it('setBackground updates state and persists', () => {
    const store = useSettingsStore()
    expect(store.background).toBe('aurora')

    store.setBackground('green')

    expect(store.background).toBe('green')
    expect(loadSettings().background).toBe('green')
  })

  it('setGuideLanguage updates state and persists', () => {
    const store = useSettingsStore()
    expect(store.guideLanguage).toBeNull()

    store.setGuideLanguage('ja')

    expect(store.guideLanguage).toBe('ja')
    expect(loadSettings().guideLanguage).toBe('ja')
  })

  it('setPracticeOffered updates state and persists', () => {
    const store = useSettingsStore()
    expect(store.practiceOffered).toBe(false)

    store.setPracticeOffered(true)

    expect(store.practiceOffered).toBe(true)
    expect(loadSettings().practiceOffered).toBe(true)
  })

  it('setKeyboardShortcutsEnabled updates state and persists', () => {
    const store = useSettingsStore()
    expect(store.keyboardShortcutsEnabled).toBe(true)

    store.setKeyboardShortcutsEnabled(false)

    expect(store.keyboardShortcutsEnabled).toBe(false)
    expect(loadSettings().keyboardShortcutsEnabled).toBe(false)
  })

  it('keeps sound off until it is turned on, and persists that', () => {
    const store = useSettingsStore()
    expect(store.soundEnabled).toBe(false)

    store.setSoundEnabled(true)

    expect(store.soundEnabled).toBe(true)
    expect(loadSettings().soundEnabled).toBe(true)
  })

  it('remembers the volume while sound is off', () => {
    const store = useSettingsStore()
    expect(store.soundVolume).toBe(100)

    store.setSoundEnabled(true)
    store.setSoundVolume(40)
    store.setSoundEnabled(false)

    expect(store.soundVolume).toBe(40)
    expect(loadSettings().soundVolume).toBe(40)
  })

  it('setDeckOnRight updates state and persists, and no other setting undoes it', () => {
    const store = useSettingsStore()
    expect(store.deckOnRight).toBe(false)

    store.setDeckOnRight(true)
    store.setCardBack('diamonds')
    store.setSpatzBack('blue-rings')
    store.setBackground('green')
    store.setCardDesign('saulspatz')
    store.setMoveNavigationEnabled(false)
    store.setWinnableDeals(false)
    store.setOneTapMove(true)
    store.setDrawThree(true)
    store.setHints(false)

    expect(store.deckOnRight).toBe(true)
    expect(loadSettings()).toEqual({
      winnableDeals: false,
      drawThree: true,
      moveNavigationEnabled: false,
      oneTapMove: true,
      hints: false,
      deckOnRight: true,
      soundEnabled: false,
      soundVolume: 100,
      cardDesign: 'saulspatz',
      cardBack: 'diamonds',
      spatzBack: 'blue-rings',
      background: 'green',
      guideLanguage: null,
      keyboardShortcutsEnabled: true,
      practiceOffered: false,
    })
  })

  describe('with another tab open', () => {
    const changeInOtherTab = () => saveSettings({ ...loadSettings(), soundEnabled: true, deckOnRight: true, winnableDeals: false, oneTapMove: true, drawThree: true, hints: false, spatzBack: 'blue-stars' })

    it('shows what was changed there', () => {
      const store = useSettingsStore()

      changeInOtherTab()
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))

      expect(store.soundEnabled).toBe(true)
      expect(store.winnableDeals).toBe(false)
      expect(store.oneTapMove).toBe(true)
      expect(store.drawThree).toBe(true)
      expect(store.hints).toBe(false)
      expect(store.deckOnRight).toBe(true)
      expect(store.spatzBack).toBe('blue-stars')
    })

    it('keeps what was changed there, even if this tab was frozen and never told', () => {
      const store = useSettingsStore()

      changeInOtherTab()
      store.setBackground('green')

      expect(loadSettings()).toMatchObject({ soundEnabled: true, deckOnRight: true, background: 'green' })
      expect(store.soundEnabled).toBe(true)
    })

    it('stops listening once it is gone', () => {
      const pinia = createPinia()
      setActivePinia(pinia)
      const store = useSettingsStore()
      store.$dispose()

      changeInOtherTab()
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))

      expect(store.soundEnabled).toBe(false)
    })
  })

  it('keeps every change for this visit where nothing can be saved', () => {
    saveSettings({ ...loadSettings(), soundVolume: 50 })
    const store = useSettingsStore()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })

    store.setSoundEnabled(true)
    store.setBackground('green')

    expect(store.soundEnabled).toBe(true)
    expect(store.background).toBe('green')
    expect(store.soundVolume).toBe(50)
  })
})
