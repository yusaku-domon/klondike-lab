export const STORAGE_KEY = 'klondike-lab.settings'

export type CardDesign = 'classic' | 'saulspatz'

const CARD_DESIGNS: readonly CardDesign[] = ['classic', 'saulspatz']

export interface Settings {
  /** Highlights the current selection's legal destinations on the board. */
  moveNavigationEnabled: boolean
  /** Puts the deck in the top right corner instead of the top left. */
  deckOnRight: boolean
  /** Which card face artwork to render — see PlayingCard.vue. */
  cardDesign: CardDesign
}

export const DEFAULT_SETTINGS: Settings = {
  moveNavigationEnabled: true,
  deckOnRight: false,
  cardDesign: 'classic',
}

function isCardDesign(value: unknown): value is CardDesign {
  return typeof value === 'string' && (CARD_DESIGNS as readonly string[]).includes(value)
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
    const flag = (key: 'moveNavigationEnabled' | 'deckOnRight') => {
      const value = saved[key]
      return typeof value === 'boolean' ? value : DEFAULT_SETTINGS[key]
    }
    return {
      moveNavigationEnabled: flag('moveNavigationEnabled'),
      deckOnRight: flag('deckOnRight'),
      cardDesign: isCardDesign(saved.cardDesign) ? saved.cardDesign : DEFAULT_SETTINGS.cardDesign,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}
