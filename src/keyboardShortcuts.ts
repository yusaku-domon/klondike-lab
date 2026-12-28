export type Shortcut = 'undo' | 'redo' | 'draw' | 'pause' | 'hint' | 'auto' | 'deselect'

type PressedKeys = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>

/** Listed for the player in howToPlayText.ts. New Game and Restart are left
 * out on purpose: one slip would cost the whole game. So is Space, which
 * presses the focused card. */
const LETTERS: Partial<Record<string, Shortcut>> = {
  z: 'undo',
  y: 'redo',
  d: 'draw',
  p: 'pause',
  h: 'hint',
  a: 'auto',
}

/** The Latin letter on the key: what it types, so that Z and Y are where the
 * keyboard says they are. Only keyboards that type another script (Cyrillic,
 * Kana) fall back on where the key sits. */
function letterOf({ key, code }: PressedKeys): string | null {
  if (/^[a-z]$/i.test(key)) return key.toLowerCase()
  if (/^[^\x00-\x7f]$/.test(key)) return /^Key([A-Z])$/.exec(code)?.[1]?.toLowerCase() ?? null
  return null
}

/** What the pressed keys stand for in the game. Every other combination with
 * Ctrl, ⌘ or Alt belongs to the browser. */
export function shortcutFor(event: PressedKeys): Shortcut | null {
  const { ctrlKey, metaKey, altKey, shiftKey } = event
  if (altKey || (ctrlKey && metaKey)) return null

  const letter = letterOf(event)
  if (ctrlKey || metaKey) {
    if (letter === 'z') return shiftKey ? 'redo' : 'undo'
    return letter === 'y' && ctrlKey && !shiftKey ? 'redo' : null
  }
  if (shiftKey) return null
  if (event.key === 'Escape') return 'deselect'
  return letter === null ? null : (LETTERS[letter] ?? null)
}
