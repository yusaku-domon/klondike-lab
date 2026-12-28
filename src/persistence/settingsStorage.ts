import { writeItem } from './storage'

export const STORAGE_KEY = 'klondike-lab.settings'

export const CARD_DESIGNS = ['simple', 'classic', 'saulspatz'] as const

export type CardDesign = (typeof CARD_DESIGNS)[number]

/** Drawn in PlayingCard.vue's styles, one .back-* rule each. */
export const CARD_BACKS = ['lattice', 'diamonds', 'dotted-lattice', 'chevrons'] as const

export type CardBack = (typeof CARD_BACKS)[number]

/** The backs that go with the Saul Spatz faces, likewise drawn in
 * PlayingCard.vue's styles. */
export const SPATZ_BACKS = ['blue-lattice', 'blue-rings', 'blue-stars'] as const

export type SpatzBack = (typeof SPATZ_BACKS)[number]

/** Drawn in style.css, one .background-* rule each; see usePageColor.ts as
 * well. */
export const BACKGROUNDS = ['aurora', 'green', 'navy', 'burgundy', 'charcoal'] as const

export type Background = (typeof BACKGROUNDS)[number]

/** The languages How to Play is written in — see howToPlayText.ts. */
export const GUIDE_LANGUAGES = ['en', 'ja'] as const

export type GuideLanguage = (typeof GUIDE_LANGUAGES)[number]

/** In percent. There is no 0: that is what turning Sound off is for. */
export const SOUND_VOLUME = { min: 10, max: 100, step: 10 } as const

export interface Settings {
  /** Deals only what is known to be winnable, from the next new game on. */
  winnableDeals: boolean
  /** Turns over three cards at a time, from the next new game on. */
  drawThree: boolean
  /** Highlights the current selection's legal destinations on the board. */
  moveNavigationEnabled: boolean
  /** Moves a card at the first tap when it has a single place to go. */
  oneTapMove: boolean
  /** Offers a button that shows the next move. */
  hints: boolean
  /** Puts the deck in the top right corner instead of the top left. */
  deckOnRight: boolean
  /** Plays a sound for each move. Off until asked for: a page that makes
   * noise by itself is a nuisance. */
  soundEnabled: boolean
  /** One of the steps of SOUND_VOLUME; kept while sound is off. */
  soundVolume: number
  /** Single keys for Undo, Pause and so on — see keyboardShortcuts.ts. Can be
   * turned off, because speech input and stray key presses set them off too. */
  keyboardShortcutsEnabled: boolean
  /** Which card face artwork to render — see PlayingCard.vue. */
  cardDesign: CardDesign
  /** The pattern on the back of the Simple and Classic cards. */
  cardBack: CardBack
  /** The same for the Saul Spatz cards, so that each keeps its choice. */
  spatzBack: SpatzBack
  /** What the whole game lies on. */
  background: Background
  /** null until the player picks one: the device's own language decides. */
  guideLanguage: GuideLanguage | null
  /** Whether a new player was asked once if they want to practice. */
  practiceOffered: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  winnableDeals: true,
  drawThree: false,
  moveNavigationEnabled: true,
  oneTapMove: false,
  hints: true,
  deckOnRight: false,
  soundEnabled: false,
  soundVolume: SOUND_VOLUME.max,
  keyboardShortcutsEnabled: true,
  cardDesign: 'classic',
  cardBack: 'dotted-lattice',
  spatzBack: 'blue-lattice',
  background: 'aurora',
  guideLanguage: null,
  practiceOffered: false,
}

function isCardDesign(value: unknown): value is CardDesign {
  return typeof value === 'string' && (CARD_DESIGNS as readonly string[]).includes(value)
}

function isCardBack(value: unknown): value is CardBack {
  return typeof value === 'string' && (CARD_BACKS as readonly string[]).includes(value)
}

function isSpatzBack(value: unknown): value is SpatzBack {
  return typeof value === 'string' && (SPATZ_BACKS as readonly string[]).includes(value)
}

function isBackground(value: unknown): value is Background {
  return typeof value === 'string' && (BACKGROUNDS as readonly string[]).includes(value)
}

function isGuideLanguage(value: unknown): value is GuideLanguage {
  return typeof value === 'string' && (GUIDE_LANGUAGES as readonly string[]).includes(value)
}

function isSoundVolume(value: unknown): value is number {
  const { min, max, step } = SOUND_VOLUME
  return typeof value === 'number' && value >= min && value <= max && value % step === 0
}

export function saveSettings(settings: Settings): boolean {
  try {
    writeItem(STORAGE_KEY, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}

/** The settings exactly as stored — enough to tell whether another tab has
 * changed them since. null if there are none, or storage can't be read. */
export function readRawSettings(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/** Checks each setting on its own: one that is broken, or that didn't exist
 * yet when the settings were saved, must not reset the others. */
export function loadSettings(): Settings {
  try {
    const raw = readRawSettings()
    if (!raw) return DEFAULT_SETTINGS

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_SETTINGS

    const saved = parsed as Record<string, unknown>
    const flag = (
      key:
        | 'winnableDeals'
        | 'drawThree'
        | 'moveNavigationEnabled'
        | 'oneTapMove'
        | 'hints'
        | 'deckOnRight'
        | 'soundEnabled'
        | 'keyboardShortcutsEnabled'
        | 'practiceOffered',
    ) => {
      const value = saved[key]
      return typeof value === 'boolean' ? value : DEFAULT_SETTINGS[key]
    }
    return {
      winnableDeals: flag('winnableDeals'),
      drawThree: flag('drawThree'),
      moveNavigationEnabled: flag('moveNavigationEnabled'),
      oneTapMove: flag('oneTapMove'),
      hints: flag('hints'),
      deckOnRight: flag('deckOnRight'),
      soundEnabled: flag('soundEnabled'),
      soundVolume: isSoundVolume(saved.soundVolume) ? saved.soundVolume : DEFAULT_SETTINGS.soundVolume,
      keyboardShortcutsEnabled: flag('keyboardShortcutsEnabled'),
      cardDesign: isCardDesign(saved.cardDesign) ? saved.cardDesign : DEFAULT_SETTINGS.cardDesign,
      cardBack: isCardBack(saved.cardBack) ? saved.cardBack : DEFAULT_SETTINGS.cardBack,
      spatzBack: isSpatzBack(saved.spatzBack) ? saved.spatzBack : DEFAULT_SETTINGS.spatzBack,
      background: isBackground(saved.background) ? saved.background : DEFAULT_SETTINGS.background,
      guideLanguage: isGuideLanguage(saved.guideLanguage) ? saved.guideLanguage : DEFAULT_SETTINGS.guideLanguage,
      practiceOffered: flag('practiceOffered'),
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}
