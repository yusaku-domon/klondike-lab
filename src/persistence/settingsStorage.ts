export const STORAGE_KEY = 'klondike-lab.settings'

export type CardDesign = 'simple' | 'classic' | 'saulspatz'

const CARD_DESIGNS: readonly CardDesign[] = ['simple', 'classic', 'saulspatz']

/** Drawn in PlayingCard.vue's styles, one .back-* rule each. */
export const CARD_BACKS = ['lattice', 'diamonds', 'dotted-lattice', 'chevrons'] as const

export type CardBack = (typeof CARD_BACKS)[number]

/** Drawn in style.css, one .background-* rule each. */
export const BACKGROUNDS = ['aurora', 'green'] as const

export type Background = (typeof BACKGROUNDS)[number]

export interface Settings {
  /** Highlights the current selection's legal destinations on the board. */
  moveNavigationEnabled: boolean
  /** Puts the deck in the top right corner instead of the top left. */
  deckOnRight: boolean
  /** Plays a sound for each move. Off until asked for: a page that makes
   * noise by itself is a nuisance. */
  soundEnabled: boolean
  /** Which card face artwork to render — see PlayingCard.vue. */
  cardDesign: CardDesign
  /** The pattern on the back of the cards; Saul Spatz brings its own back. */
  cardBack: CardBack
  /** What the whole game lies on. */
  background: Background
}

export const DEFAULT_SETTINGS: Settings = {
  moveNavigationEnabled: true,
  deckOnRight: false,
  soundEnabled: false,
  cardDesign: 'classic',
  cardBack: 'dotted-lattice',
  background: 'aurora',
}

function isCardDesign(value: unknown): value is CardDesign {
  return typeof value === 'string' && (CARD_DESIGNS as readonly string[]).includes(value)
}

function isCardBack(value: unknown): value is CardBack {
  return typeof value === 'string' && (CARD_BACKS as readonly string[]).includes(value)
}

function isBackground(value: unknown): value is Background {
  return typeof value === 'string' && (BACKGROUNDS as readonly string[]).includes(value)
}

export function saveSettings(settings: Settings): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}

/** Checks each setting on its own: one that is broken, or that didn't exist
 * yet when the settings were saved, must not reset the others. */
export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_SETTINGS

    const saved = parsed as Record<string, unknown>
    const flag = (key: 'moveNavigationEnabled' | 'deckOnRight' | 'soundEnabled') => {
      const value = saved[key]
      return typeof value === 'boolean' ? value : DEFAULT_SETTINGS[key]
    }
    return {
      moveNavigationEnabled: flag('moveNavigationEnabled'),
      deckOnRight: flag('deckOnRight'),
      soundEnabled: flag('soundEnabled'),
      cardDesign: isCardDesign(saved.cardDesign) ? saved.cardDesign : DEFAULT_SETTINGS.cardDesign,
      cardBack: isCardBack(saved.cardBack) ? saved.cardBack : DEFAULT_SETTINGS.cardBack,
      background: isBackground(saved.background) ? saved.background : DEFAULT_SETTINGS.background,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}
