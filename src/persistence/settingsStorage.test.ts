// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, loadSettings, saveSettings, STORAGE_KEY } from './settingsStorage'

beforeEach(() => {
  localStorage.clear()
})

describe('saveSettings / loadSettings round trip', () => {
  it('restores identical settings after saving', () => {
    expect(saveSettings({ ...DEFAULT_SETTINGS, moveNavigationEnabled: false })).toBe(true)
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, moveNavigationEnabled: false })
  })

  it('restores true just as reliably as false', () => {
    saveSettings({ ...DEFAULT_SETTINGS, moveNavigationEnabled: true })
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, moveNavigationEnabled: true })
  })

  it('round-trips each card design', () => {
    for (const cardDesign of ['classic', 'simple', 'saulspatz'] as const) {
      saveSettings({ ...DEFAULT_SETTINGS, cardDesign })
      expect(loadSettings().cardDesign).toBe(cardDesign)
    }
  })
})

it.each(['lattice', 'diamonds', 'dotted-lattice', 'chevrons'] as const)('round-trips the card back %s', (cardBack) => {
  saveSettings({ ...DEFAULT_SETTINGS, cardBack })
  expect(loadSettings().cardBack).toBe(cardBack)
})

it.each(['blue-lattice', 'blue-rings', 'blue-stars'] as const)('round-trips the Saul Spatz back %s', (spatzBack) => {
  saveSettings({ ...DEFAULT_SETTINGS, spatzBack })
  expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, spatzBack })
})

it.each(['aurora', 'green', 'navy', 'burgundy', 'charcoal'] as const)('round-trips the background %s', (background) => {
  saveSettings({ ...DEFAULT_SETTINGS, background })
  expect(loadSettings().background).toBe(background)
})

it.each(['en', 'ja', null] as const)('round-trips the guide language %s', (guideLanguage) => {
  saveSettings({ ...DEFAULT_SETTINGS, guideLanguage })
  expect(loadSettings().guideLanguage).toBe(guideLanguage)
})

it('round-trips keyboardShortcutsEnabled, which is on by default', () => {
  expect(loadSettings().keyboardShortcutsEnabled).toBe(true)
  saveSettings({ ...DEFAULT_SETTINGS, keyboardShortcutsEnabled: false })
  expect(loadSettings().keyboardShortcutsEnabled).toBe(false)
})

it('round-trips soundEnabled', () => {
  saveSettings({ ...DEFAULT_SETTINGS, soundEnabled: true })
  expect(loadSettings().soundEnabled).toBe(true)
})

it('round-trips soundVolume, which is full by default', () => {
  expect(loadSettings().soundVolume).toBe(100)
  saveSettings({ ...DEFAULT_SETTINGS, soundVolume: 30 })
  expect(loadSettings().soundVolume).toBe(30)
})

it.each([0, 5, 55, 110, -10, '50', null])('falls back to full volume for %j, which the slider cannot show', (soundVolume) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ soundEnabled: true, soundVolume }))
  expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, soundEnabled: true, soundVolume: 100 })
})

describe('loadSettings', () => {
  it('returns the default (moveNavigationEnabled: true, cardDesign: classic) when nothing has been saved', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
    expect(loadSettings().moveNavigationEnabled).toBe(true)
    expect(loadSettings().cardDesign).toBe('classic')
  })

  it('falls back to the default for corrupted JSON', () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json')
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('falls back to the default when moveNavigationEnabled has the wrong type', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ moveNavigationEnabled: 'yes', cardDesign: 'classic' }),
    )
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('falls back to the default when cardDesign is not one of the known designs', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ moveNavigationEnabled: true, cardDesign: 'not-a-real-deck' }),
    )
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps the settings saved before deckOnRight, cardBack, soundEnabled, background, guideLanguage, keyboardShortcutsEnabled, soundVolume, practiceOffered, winnableDeals, oneTapMove, drawThree, hints and spatzBack existed', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ moveNavigationEnabled: false, cardDesign: 'saulspatz' }),
    )
    expect(loadSettings()).toEqual({
      winnableDeals: true,
      drawThree: false,
      moveNavigationEnabled: false,
      oneTapMove: false,
      hints: true,
      deckOnRight: false,
      soundEnabled: false,
      soundVolume: 100,
      cardDesign: 'saulspatz',
      cardBack: 'dotted-lattice',
      spatzBack: 'blue-lattice',
      background: 'aurora',
      guideLanguage: null,
      keyboardShortcutsEnabled: true,
      practiceOffered: false,
    })
  })

  it('replaces only the setting that is broken', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        winnableDeals: 'no',
        drawThree: 3,
        moveNavigationEnabled: false,
        oneTapMove: 'maybe',
        hints: 'please',
        deckOnRight: 'left',
        soundEnabled: 'loud',
        cardDesign: 'saulspatz',
        cardBack: 'plaid',
        // A back of the other designs is none of these either.
        spatzBack: 'chevrons',
        background: 'beach',
        guideLanguage: 'xx',
        keyboardShortcutsEnabled: 1,
        practiceOffered: 'yes',
      }),
    )
    expect(loadSettings()).toEqual({
      winnableDeals: true,
      drawThree: false,
      moveNavigationEnabled: false,
      oneTapMove: false,
      hints: true,
      deckOnRight: false,
      soundEnabled: false,
      soundVolume: 100,
      cardDesign: 'saulspatz',
      cardBack: 'dotted-lattice',
      spatzBack: 'blue-lattice',
      background: 'aurora',
      guideLanguage: null,
      keyboardShortcutsEnabled: true,
      practiceOffered: false,
    })
  })

  it('falls back to the default when the payload is not an object', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(null))
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })
})

describe('saveSettings', () => {
  it('returns false without throwing when localStorage.setItem fails', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })

    expect(() =>
      saveSettings({ ...DEFAULT_SETTINGS, moveNavigationEnabled: true }),
    ).not.toThrow()
    expect(saveSettings({ ...DEFAULT_SETTINGS, deckOnRight: true })).toBe(false)

    setItemSpy.mockRestore()
  })
})
