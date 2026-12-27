import { onBeforeUnmount, onMounted } from 'vue'
import { shortcutFor, type Shortcut } from '../keyboardShortcuts'
import { useSettingsStore } from '../stores/settings'
import { isDialogOpen } from './useDialogFocus'

function isTextField(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('input, textarea, select, [contenteditable]') !== null
}

/**
 * Calls `run` for each shortcut the player presses, unless they have turned
 * the shortcuts off, are typing, or have a dialog open. `run` returns false
 * for a key it had no use for, which then stays the browser's.
 *
 * Listens on `window`, behind every listener on `document`: Escape closes an
 * open menu first (see Sidebar.vue), and that press does nothing else.
 */
export function useKeyboardShortcuts(run: (shortcut: Shortcut) => boolean) {
  const settings = useSettingsStore()

  function handleKeydown(event: KeyboardEvent) {
    if (!settings.keyboardShortcutsEnabled || event.defaultPrevented || event.isComposing) return
    if (isDialogOpen() || isTextField(event.target)) return

    const shortcut = shortcutFor(event)
    if (!shortcut) return
    // Holding a key must not empty the deck or the history, nor reach the
    // browser: Safari reopens closed tabs with ⌘Z.
    if (event.repeat || run(shortcut)) event.preventDefault()
  }

  onMounted(() => window.addEventListener('keydown', handleKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown))
}
