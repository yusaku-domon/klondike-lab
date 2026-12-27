import { onBeforeUnmount, watch, type Ref } from 'vue'

const FOCUSABLE = ['button', 'input', 'select', 'textarea']
  .map((tag) => `${tag}:not(:disabled)`)
  .concat('a[href]', 'summary', '[tabindex="0"]')
  .join(', ')

/** Tab enters a group of radio buttons only at the chosen one; the arrow keys
 * do the rest. */
function isTabStop(control: HTMLElement): boolean {
  return !(control instanceof HTMLInputElement && control.type === 'radio' && !control.checked)
}

// Open dialogs, topmost last. Only the topmost reacts to keys, so one
// Escape closes one layer.
const openDialogs: symbol[] = []

export function isDialogOpen(): boolean {
  return openDialogs.length > 0
}

/**
 * Keyboard behavior shared by every modal and confirmation: while the
 * element in `dialogEl` is rendered, focus moves into it, Tab cycles inside
 * it, and Escape calls `onEscape`; once it goes away, focus returns to where
 * it was. The element needs tabindex="-1" — it takes the initial focus
 * itself, rather than its first button, so that a repeated or stray Enter
 * can't confirm something the player hasn't read yet. A dialog with a long
 * text passes the element that scrolls as `initialFocusEl` instead (with
 * tabindex="0"), so that the arrow keys work right away.
 *
 * Listens on `document` in the capture phase, so it keeps working if focus
 * drops to <body> (e.g. the focused button was removed or disabled), and
 * runs ahead of listeners behind the dialog such as Sidebar.vue's Escape.
 *
 * Returns a function that puts focus back on the dialog, for content that
 * replaces the control the player just used.
 */
export function useDialogFocus(
  dialogEl: Ref<HTMLElement | null>,
  onEscape: () => void,
  initialFocusEl: Ref<HTMLElement | null> = dialogEl,
) {
  const id = Symbol('dialog')
  let previouslyFocused: HTMLElement | null = null

  function handleKeydown(event: KeyboardEvent) {
    const dialog = dialogEl.value
    if (!dialog || openDialogs.at(-1) !== id) return

    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onEscape()
      return
    }

    if (event.key !== 'Tab') return
    const controls = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isTabStop)
    const first = controls[0]
    const last = controls.at(-1)
    if (!first || !last) return

    const active = document.activeElement
    const inside = controls.some((control) => control === active)
    if (event.shiftKey ? active === first || !inside : active === last || !inside) {
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus()
    }
  }

  function activate() {
    if (openDialogs.includes(id)) return
    openDialogs.push(id)
    const active = document.activeElement
    previouslyFocused = active instanceof HTMLElement && active !== document.body ? active : null
    document.addEventListener('keydown', handleKeydown, true)
    focusDialog()
  }

  function deactivate() {
    const index = openDialogs.indexOf(id)
    if (index === -1) return
    openDialogs.splice(index, 1)
    document.removeEventListener('keydown', handleKeydown, true)
    if (previouslyFocused?.isConnected) previouslyFocused.focus()
    previouslyFocused = null
  }

  function focusDialog() {
    initialFocusEl.value?.focus()
  }

  watch(dialogEl, (el) => (el ? activate() : deactivate()), { flush: 'post' })
  onBeforeUnmount(deactivate)

  return focusDialog
}
