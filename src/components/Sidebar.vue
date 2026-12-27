<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import type { MenuItem } from './menuItem'

const props = defineProps<{
  open: boolean
  /** Today's deal is still to be won. */
  dailyPending?: boolean
}>()
const emit = defineEmits<{ close: []; select: [item: MenuItem] }>()

function handleKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  event.preventDefault() // used up: see useKeyboardShortcuts.ts
  emit('close')
}

// Only listens while open, so Escape presses elsewhere in the app (e.g. a
// card drag) never reach this handler.
watch(
  () => props.open,
  (open) => {
    if (open) {
      document.addEventListener('keydown', handleKeydown)
    } else {
      document.removeEventListener('keydown', handleKeydown)
    }
  },
)

// The header button that opened the panel is inert by now, which drops its
// focus, so carry it into the panel. preventScroll: the panel is still
// off-screen at the start of its slide.
const closeButtonEl = ref<HTMLButtonElement | null>(null)
watch(
  () => props.open,
  (open) => {
    if (open) closeButtonEl.value?.focus({ preventScroll: true })
  },
  { flush: 'post' },
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <aside id="app-sidebar" class="sidebar glass glass--deep" :class="{ 'sidebar--open': open }">
    <!-- A real DOM child of the sliding <aside>, not a separately
         positioned/animated element — it has no transform or transition
         of its own, so it rides along with the panel's own slide with
         zero risk of drifting out of sync. -->
    <button
      v-if="open"
      ref="closeButtonEl"
      type="button"
      class="icon-btn sidebar-close"
      aria-label="Close sidebar"
      aria-controls="app-sidebar"
      aria-expanded="true"
      @click="emit('close')"
    >
      <AppIcon name="close" />
    </button>

    <nav v-if="open" class="sidebar-nav" aria-label="Sidebar menu">
      <button
        type="button"
        class="sidebar-item"
        :aria-label="dailyPending ? 'Daily Deal, not cleared yet' : 'Daily Deal'"
        @click="emit('select', 'daily')"
      >
        <span class="daily-icon">
          <AppIcon name="daily" />
          <span v-if="dailyPending" class="pending-mark" />
        </span>
        <span>Daily Deal</span>
      </button>
      <button type="button" class="sidebar-item" aria-label="Restart" @click="emit('select', 'restart')">
        <AppIcon name="restart" />
        <span>Restart</span>
      </button>
      <button type="button" class="sidebar-item" aria-label="Statistics" @click="emit('select', 'statistics')">
        <AppIcon name="statistics" />
        <span>Statistics</span>
      </button>
      <button type="button" class="sidebar-item" aria-label="Settings" @click="emit('select', 'settings')">
        <AppIcon name="settings" />
        <span>Settings</span>
      </button>
      <button type="button" class="sidebar-item" aria-label="Seed" @click="emit('select', 'seed')">
        <AppIcon name="seed" />
        <span>Seed</span>
      </button>
      <button type="button" class="sidebar-item" aria-label="How to Play" @click="emit('select', 'how-to-play')">
        <AppIcon name="help" />
        <span>How to Play</span>
      </button>
      <button type="button" class="sidebar-item" aria-label="About" @click="emit('select', 'about')">
        <AppIcon name="about" />
        <span>About</span>
      </button>
    </nav>
  </aside>
</template>

<style scoped>
.sidebar {
  position: fixed;
  top: calc(0.75rem + var(--safe-top));
  bottom: calc(0.75rem + var(--safe-bottom));
  left: calc(0.75rem + var(--safe-left));
  z-index: var(--z-dropdown);
  box-sizing: border-box;
  width: 16.5rem;
  border-radius: 1.75rem;
  overflow-y: auto;
  /* Nothing of the closed panel may show, not even its shadow. */
  visibility: hidden;
  transform: translateX(calc(-100% - 1rem - var(--safe-left)));
  transition:
    transform 0.25s ease,
    visibility 0s 0.25s;
}

.sidebar--open {
  visibility: visible;
  transform: none;
  transition: transform 0.25s ease;
}

@media (prefers-reduced-motion: reduce) {
  .sidebar,
  .sidebar--open {
    transition: none;
  }
}

.sidebar-close {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
}

.sidebar-nav {
  display: flex;
  flex-direction: column;
  /* Clears the close button above. */
  padding: 4rem 0.75rem 0.75rem;
}

.sidebar-item {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  min-height: 3rem;
  padding: 0 1rem;
  appearance: none;
  border: none;
  border-radius: 1rem;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

/* So that all of the items fit on most phones held sideways. */
@media (max-height: 420px) {
  .sidebar-item {
    min-height: 2.75rem;
  }

  /* The first one goes beside the close button. */
  .sidebar-nav {
    padding-top: 0.75rem;
  }

  .sidebar-item:first-child {
    margin-right: 3.25rem;
  }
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

.sidebar-item:hover,
.sidebar-item:active {
  background: rgba(255, 255, 255, 0.12);
}

.sidebar-item:focus-visible {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: -2px;
}
</style>
