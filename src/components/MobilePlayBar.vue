<script setup lang="ts">
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import AppIcon from './AppIcon.vue'

// True while something that should own all input is showing in front of
// the board (the sidebar panel, in practice — see the prop doc below).
// Modals/confirmation dialogs need no equivalent prop: they're already
// position: fixed; inset: 0 at a higher z-index than this bar (see
// .mobile-play-bar below), so they already cover and intercept clicks
// meant for it with no extra wiring.
const props = defineProps<{
  /** The sidebar is a left-anchored panel, not a full-viewport overlay —
   * unlike the modals, its own z-index stacking doesn't reliably cover
   * this bar's whole width on a wide phone, so it's the one case that
   * needs an explicit disable rather than relying on layering alone. */
  sidebarOpen: boolean
}>()

const store = useGameStore()
const settings = useSettingsStore()

function handleUndo() {
  if (store.isAnimating) return
  store.undo()
}

function handleRedo() {
  if (store.isAnimating) return
  store.redo()
}

function handleHint() {
  if (store.isAnimating) return
  void store.showHint()
}

function togglePause() {
  if (store.state.status === 'paused') {
    store.resume()
  } else {
    store.pause()
  }
}
</script>

<template>
  <div
    class="mobile-play-bar dock glass glass--deep"
    :class="{ 'mobile-play-bar--inert': sidebarOpen, 'mobile-play-bar--paused': store.state.status === 'paused' }"
    role="group"
    aria-label="Play controls"
  >
    <button
      type="button"
      class="play-bar-btn dock-btn"
      aria-label="Undo"
      :disabled="!store.canUndo || store.isAnimating || props.sidebarOpen"
      @click="handleUndo"
    >
      <AppIcon name="undo" />
      <span>Undo</span>
    </button>
    <button
      type="button"
      class="play-bar-btn dock-btn"
      :aria-label="store.state.status === 'paused' ? 'Resume' : 'Pause'"
      :disabled="store.isWon || props.sidebarOpen"
      @click="togglePause"
    >
      <AppIcon :name="store.state.status === 'paused' ? 'play' : 'pause'" />
      <span>{{ store.state.status === 'paused' ? 'Resume' : 'Pause' }}</span>
    </button>
    <button
      v-if="settings.hints"
      type="button"
      class="play-bar-btn dock-btn"
      aria-label="Hint"
      :disabled="!store.isPlayable || store.isAnimating || props.sidebarOpen"
      @click="handleHint"
    >
      <AppIcon name="hint" />
      <span>Hint</span>
    </button>
    <button
      type="button"
      class="play-bar-btn dock-btn"
      aria-label="Redo"
      :disabled="!store.canRedo || store.isAnimating || props.sidebarOpen"
      @click="handleRedo"
    >
      <AppIcon name="redo" />
      <span>Redo</span>
    </button>
  </div>
</template>

<style scoped>
/* Only on a phone: GameToolbar.vue has the same buttons for wider screens.
   Keep this 600px in sync with style.css. */
.mobile-play-bar {
  display: none;
}

@media (max-width: 600px) {
  .mobile-play-bar {
    position: fixed;
    /* Above the cards, below everything that opens over the board. */
    z-index: var(--z-card-layer);
    bottom: calc(var(--dock-offset) + var(--safe-bottom));
    left: 50%;
    display: flex;
    width: calc(var(--safe-width) - 48px);
    max-width: 320px;
    transform: translateX(-50%);
  }
}

/* The pause overlay covers the whole screen, and this bar has the only
   button that can end the pause. */
.mobile-play-bar--paused {
  z-index: var(--z-controls);
}

.mobile-play-bar--inert {
  opacity: 0.6;
  pointer-events: none;
}
</style>
