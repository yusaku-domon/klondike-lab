<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import type { MenuItem } from './menuItem'

// Mobile-only (<=600px) replacement for the PC sidebar at this breakpoint —
// GameToolbar.vue's own menu button is hidden entirely here (see its
// .sidebar-toggle rule), so this is the sole "open the menu" control on
// a phone-width screen. Deliberately a totally different interaction (a
// small capsule overlay, not a full-height sliding panel) rather than
// reusing Sidebar.vue's own markup, per the redesign spec — but it reuses
// the exact same activeModal wiring one level up in GameView.vue, so
// each item's own event handling is never duplicated.
defineProps<{
  /** Today's deal is still to be won. */
  dailyPending?: boolean
}>()
const emit = defineEmits<{ open: []; select: [item: MenuItem] }>()

const open = ref(false)
const rootEl = ref<HTMLElement | null>(null)
const toggleButtonEl = ref<HTMLButtonElement | null>(null)

function closeAndRestoreFocus() {
  open.value = false
  // Only meaningful when focus had moved into the panel (e.g. Tabbing
  // through the items) — harmless no-op when the toggle button already
  // has focus, as it does right after the user clicks it to close.
  toggleButtonEl.value?.focus()
}

function toggle() {
  if (open.value) {
    closeAndRestoreFocus()
  } else {
    open.value = true
    emit('open')
  }
}

function select(item: MenuItem) {
  // The chosen item is about to be hidden, so hand focus to the toggle
  // button first: the dialog this opens (see GameView.vue) takes focus from
  // there, and returns it there on close (see useDialogFocus.ts).
  closeAndRestoreFocus()
  emit('select', item)
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  event.preventDefault() // used up: see useKeyboardShortcuts.ts
  closeAndRestoreFocus()
}

function handlePointerDown(event: PointerEvent) {
  if (rootEl.value && !rootEl.value.contains(event.target as Node)) {
    // A plain close here, not closeAndRestoreFocus — the user's pointer is
    // already elsewhere on the board doing something else; yanking focus
    // back to the toggle button would fight whatever they just clicked.
    open.value = false
  }
}

// Only listens while open, same reasoning as Sidebar.vue's own equivalent
// watcher — Escape/clicks elsewhere shouldn't do anything while this menu
// isn't showing.
watch(open, (isOpen) => {
  if (isOpen) {
    document.addEventListener('keydown', handleKeydown)
    document.addEventListener('pointerdown', handlePointerDown)
  } else {
    document.removeEventListener('keydown', handleKeydown)
    document.removeEventListener('pointerdown', handlePointerDown)
  }
})

// Resizing past the breakpoint doesn't change which controls are shown —
// that stays entirely CSS-driven (this component is display: none above
// 600px regardless of `open`) — this only clears the now-irrelevant open
// state so it can't silently reappear pre-opened if the viewport later
// shrinks back below 600px, and so it can never coexist with the PC
// sidebar's own state. Not device-type detection: it never decides which
// markup renders, only resets this component's own local state.
//
// Guarded rather than called unconditionally: jsdom (this app's test
// environment) doesn't implement matchMedia at all, so an unguarded call
// would throw on every mount in every test, not just this component's own.
const breakpointQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 600px)') : null
function handleBreakpointChange(event: MediaQueryListEvent) {
  if (!event.matches) open.value = false
}
breakpointQuery?.addEventListener('change', handleBreakpointChange)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown)
  document.removeEventListener('pointerdown', handlePointerDown)
  breakpointQuery?.removeEventListener('change', handleBreakpointChange)
})
</script>

<template>
  <div ref="rootEl" class="mobile-sidebar-menu glass" :class="{ 'mobile-sidebar-menu--open glass--deep': open }">
    <button
      ref="toggleButtonEl"
      type="button"
      class="menu-toggle"
      :aria-label="open ? 'Close menu' : 'Open menu'"
      aria-controls="mobile-sidebar-menu-panel"
      :aria-expanded="open"
      @click="toggle"
    >
      <AppIcon :name="open ? 'close' : 'menu'" />
    </button>

    <nav v-show="open" id="mobile-sidebar-menu-panel" class="menu-panel" aria-label="Sidebar menu">
      <button
        type="button"
        class="menu-item"
        :aria-label="dailyPending ? 'Daily Deal, not cleared yet' : 'Daily Deal'"
        @click="select('daily')"
      >
        <span class="daily-icon">
          <AppIcon name="daily" />
          <span v-if="dailyPending" class="pending-mark" />
        </span>
        <span>Daily Deal</span>
      </button>
      <button type="button" class="menu-item" aria-label="Restart" @click="select('restart')">
        <AppIcon name="restart" />
        <span>Restart</span>
      </button>
      <button type="button" class="menu-item" aria-label="Statistics" @click="select('statistics')">
        <AppIcon name="statistics" />
        <span>Statistics</span>
      </button>
      <button type="button" class="menu-item" aria-label="Settings" @click="select('settings')">
        <AppIcon name="settings" />
        <span>Settings</span>
      </button>
      <button type="button" class="menu-item" aria-label="Seed" @click="select('seed')">
        <AppIcon name="seed" />
        <span>Seed</span>
      </button>
      <button type="button" class="menu-item" aria-label="How to Play" @click="select('how-to-play')">
        <AppIcon name="help" />
        <span>How to Play</span>
      </button>
      <button type="button" class="menu-item" aria-label="About" @click="select('about')">
        <AppIcon name="about" />
        <span>About</span>
      </button>
    </nav>
  </div>
</template>

<style scoped>
/* Only on a phone: wider screens have GameToolbar.vue's button and the
   sidebar. Keep this 600px in sync with style.css. */
.mobile-sidebar-menu {
  display: none;
}

@media (max-width: 600px) {
  .mobile-sidebar-menu {
    position: fixed;
    /* In line with GameToolbar.vue's own padding and buttons. */
    top: calc(0.75rem + var(--safe-top));
    left: calc(0.75rem + var(--safe-left));
    z-index: var(--z-dropdown);
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: 3rem;
    height: 3rem;
    border-radius: 1.5rem;
    /* Hides the items while there is no room for them, so that they appear
       to be uncovered as the frame grows. */
    overflow: hidden;
    transition:
      width 200ms ease-out,
      height 200ms ease-out;
  }

  .mobile-sidebar-menu--open {
    width: 4.75rem;
    /* The toggle, seven items and a little room below them. */
    height: 28rem;
    max-height: calc(100dvh - 1.5rem - var(--safe-top) - var(--safe-bottom));
  }
}

/* Too low for all of the items: the smallest phones, held sideways. */
@media (max-width: 600px) and (max-height: 500px) {
  .menu-panel {
    overflow-y: auto;
  }
}

.menu-toggle {
  flex: none;
  width: 100%;
  height: 3rem;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  appearance: none;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  /* The browser would draw its own tap highlight as a circle the size of
     the closed button and leave it there while the frame grows. */
  outline: none;
  -webkit-tap-highlight-color: transparent;
}

.menu-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  opacity: 0;
  transition: opacity 150ms ease-out;
}

/* The items fade in once the frame has mostly grown. */
.mobile-sidebar-menu--open .menu-panel {
  opacity: 1;
  transition-delay: 160ms;
}

.menu-item {
  flex: none;
  width: 100%;
  min-height: 3.5rem;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 2px;
  appearance: none;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  outline: none;
  -webkit-tap-highlight-color: transparent;
}

.daily-icon {
  position: relative;
}

.pending-mark {
  position: absolute;
  top: -0.1875rem;
  right: -0.25rem;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: #7df0d2;
}

.menu-item:active {
  background: rgba(255, 255, 255, 0.12);
}

/* Inside the frame, which cuts off anything drawn outside it. */
.menu-toggle:focus-visible,
.menu-item:focus-visible {
  border-radius: 1.5rem;
  box-shadow: inset 0 0 0 2px var(--color-text-on-dark);
}

@media (prefers-reduced-motion: reduce) {
  .mobile-sidebar-menu,
  .menu-panel {
    transition: none;
  }

  .mobile-sidebar-menu--open .menu-panel {
    transition-delay: 0s;
  }
}
</style>
