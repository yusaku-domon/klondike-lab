<script setup lang="ts">
import { ref, watch } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { formatElapsed } from '../formatElapsed'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ sidebarOpen: boolean }>()
defineEmits<{ 'open-sidebar': [] }>()

const store = useGameStore()
const settings = useSettingsStore()

// The other half of Sidebar.vue's focus handling: closing the panel removes
// whatever had focus inside it, so take it back here — unless the player
// had already moved on to something else, like a card.
const sidebarToggleEl = ref<HTMLButtonElement | null>(null)
watch(
  () => props.sidebarOpen,
  (open) => {
    if (!open && document.activeElement === document.body) sidebarToggleEl.value?.focus()
  },
  { flush: 'post' },
)

// Whether the New-Game discard-confirmation overlay below is showing — set
// instead of switching games immediately whenever there's real, unfinished
// progress (moved at least once, not already won) that would otherwise be
// silently lost. (Start with This Seed has its own, separate copy of this
// same confirmation inside SeedModal.vue.)
const pendingNewGame = ref(false)

function performNewGame() {
  store.newGame()
}

function startNewGame() {
  if (store.hasUnfinishedProgress) {
    pendingNewGame.value = true
    return
  }
  performNewGame()
}

function confirmNewGame() {
  performNewGame()
  pendingNewGame.value = false
}

function cancelNewGame() {
  pendingNewGame.value = false
}

const discardConfirmEl = ref<HTMLElement | null>(null)
useDialogFocus(discardConfirmEl, cancelNewGame)

function togglePause() {
  if (store.state.status === 'paused') {
    store.resume()
  } else {
    store.pause()
  }
}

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

function handleAutoComplete() {
  if (store.isAnimating) return
  store.autoComplete()
}
</script>

<template>
  <div class="toolbar">
    <div class="toolbar-group toolbar-group--start">
      <div class="capsule glass">
        <!-- Only ever opens the sidebar: the panel has its own close button,
             which moves with it. Always mounted, even while the open panel
             covers it; inert keeps the keyboard and screen readers from
             reaching it there.

             `sidebarOpen || undefined`: Vue would render :inert="false" as
             the attribute inert="false", whose mere presence makes the
             button inert. undefined leaves it out.

             Hidden on a phone, where MobileSidebarMenu.vue takes its place. -->
        <button
          ref="sidebarToggleEl"
          type="button"
          class="icon-btn sidebar-toggle"
          aria-label="Open sidebar"
          aria-controls="app-sidebar"
          aria-expanded="false"
          :inert="sidebarOpen || undefined"
          @click="$emit('open-sidebar')"
        >
          <AppIcon name="menu" />
        </button>
        <!-- One button for both widths; a phone only hides its text. -->
        <button type="button" class="icon-btn new-btn" aria-label="New Game" @click="startNewGame">
          <AppIcon name="plus" />
          <span class="new-btn-label">New game</span>
        </button>
      </div>
    </div>

    <!-- On a phone, all but the last are in MobilePlayBar.vue instead, and
         that one is AutoFinishButton.vue, shown only once it can be used. -->
    <div
      class="header-dock dock glass glass--deep"
      :class="{ 'header-dock--short': !settings.hints }"
      role="group"
      aria-label="Play controls"
    >
      <button
        type="button"
        class="dock-btn"
        aria-label="Undo"
        :disabled="!store.canUndo || store.isAnimating"
        @click="handleUndo"
      >
        <AppIcon name="undo" />
        <span>Undo</span>
      </button>
      <button
        type="button"
        class="dock-btn"
        aria-label="Redo"
        :disabled="!store.canRedo || store.isAnimating"
        @click="handleRedo"
      >
        <AppIcon name="redo" />
        <span>Redo</span>
      </button>
      <button
        type="button"
        class="dock-btn"
        :aria-label="store.state.status === 'paused' ? 'Resume' : 'Pause'"
        :disabled="store.isWon"
        @click="togglePause"
      >
        <AppIcon :name="store.state.status === 'paused' ? 'play' : 'pause'" />
        <span>{{ store.state.status === 'paused' ? 'Resume' : 'Pause' }}</span>
      </button>
      <button
        v-if="settings.hints"
        type="button"
        class="dock-btn"
        aria-label="Hint"
        :disabled="!store.isPlayable || store.isAnimating"
        @click="handleHint"
      >
        <AppIcon name="hint" />
        <span>Hint</span>
      </button>
      <button
        type="button"
        class="dock-btn"
        aria-label="Auto Complete"
        :disabled="!store.canAutoComplete || store.isAnimating"
        @click="handleAutoComplete"
      >
        <AppIcon name="auto" />
        <span>Auto</span>
      </button>
    </div>

    <dl class="toolbar-group capsule glass stats">
      <div>
        <dt>Score</dt>
        <dd>{{ store.state.score }}</dd>
      </div>
      <div>
        <dt>Time</dt>
        <dd>{{ formatElapsed(store.state.elapsedSeconds) }}</dd>
      </div>
      <div>
        <dt>Moves</dt>
        <dd>{{ store.state.moveCount }}</dd>
      </div>
    </dl>

    <!-- Not on a phone, where there is no room for it: SeedModal.vue shows
         the current seed as well. -->
    <div class="toolbar-group toolbar-group--end">
      <dl class="capsule glass seed">
        <dt>Seed</dt>
        <dd class="selectable">{{ store.state.seed }}</dd>
      </dl>
    </div>

    <div
      v-if="pendingNewGame"
      ref="discardConfirmEl"
      class="discard-confirm modal-overlay"
      role="alertdialog"
      aria-modal="true"
      aria-label="Start a new game?"
      tabindex="-1"
    >
      <div class="modal-card modal-card--message glass glass--deep">
        <p class="prompt-title">Start a new game? Your current progress will be lost.</p>
        <div class="prompt-actions">
          <button type="button" class="btn" @click="confirmNewGame">YES</button>
          <button type="button" class="btn btn--quiet" @click="cancelNewGame">NO</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Wraps rather than clipping something off-screen: html and body don't
   scroll, so a clipped button could never be reached. */
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  padding: 1.25rem 1.75rem 0.25rem;
}

/* The two outer groups share the free space equally, which keeps the stats
   in the middle of the screen. */
.toolbar-group {
  position: relative;
  z-index: var(--z-controls);
}

.toolbar-group--start,
.toolbar-group--end {
  flex: 1 1 0;
  display: flex;
}

.toolbar-group--end {
  justify-content: flex-end;
}

.capsule {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  height: 3.25rem;
  margin: 0;
  padding: 4px;
  border-radius: 999px;
}

.icon-btn.new-btn {
  width: auto;
  gap: 0.5rem;
  padding: 0 1.125rem 0 0.75rem;
  border-radius: 999px;
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 600;
  white-space: nowrap;
}

.stats {
  gap: 1.75rem;
  padding: 0 1.75rem;
}

.stats > div {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 3rem;
}

dt {
  color: var(--color-text-on-dark-soft);
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1;
}

dd {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
  /* Digits of one width, so that the clock doesn't shake as it ticks. */
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.seed {
  gap: 0.5rem;
  padding: 0 1.375rem;
}

.seed dt,
.seed dd {
  font-size: 0.875rem;
}

.header-dock {
  position: fixed;
  z-index: var(--z-controls);
  bottom: calc(var(--dock-offset) + var(--safe-bottom));
  left: 50%;
  display: flex;
  width: 422px;
  transform: translateX(-50%);
}

/* One button less. */
.header-dock--short {
  width: 340px;
}

/* Between a phone and a full window. */
@media (max-width: 900px) {
  .toolbar {
    padding-inline: 1rem;
  }

  .stats {
    gap: 1rem;
    padding: 0 1.25rem;
  }

  .seed {
    padding: 0 1rem;
  }
}

/* Only just wider than a phone: a long time, score and seed would otherwise
   push the seed onto a second row. */
@media (max-width: 700px) {
  .new-btn-label {
    display: none;
  }

  .icon-btn.new-btn {
    padding-right: 0.75rem;
  }
}

/* See the same query in style.css: the dock stands beside the board. */
@media (min-width: 601px) and (max-height: 600px) {
  .toolbar {
    padding-top: 0.5rem;
  }

  .header-dock {
    /* The middle of what the header (60px) and the edges leave. */
    top: calc(50% + 30px + (var(--safe-top) - var(--safe-bottom)) / 2);
    right: calc(0.5rem + var(--safe-right));
    bottom: auto;
    left: auto;
    flex-direction: column;
    width: 68px;
    height: min(298px, 100% - 68px);
    transform: translateY(-50%);
  }

  .header-dock--short {
    height: 240px;
  }
}

/* Keep in sync with the 600px in style.css. */
@media (max-width: 600px) {
  .toolbar {
    flex-wrap: nowrap;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.75rem 0.75rem 0.25rem;
    /* MobileSidebarMenu.vue's button is in the top left corner. */
    padding-left: calc(0.75rem + 3rem + 0.5rem);
  }

  .header-dock,
  .sidebar-toggle,
  .toolbar-group--end {
    display: none;
  }

  .toolbar-group--start {
    flex: none;
    order: 1;
  }

  .capsule {
    height: 3rem;
    padding: 0;
  }

  .icon-btn.new-btn {
    width: 3rem;
    height: 3rem;
    justify-content: center;
    padding: 0;
  }

  .stats {
    flex: 0 1 16rem;
    justify-content: space-between;
    gap: 0.5rem;
    margin-inline: auto;
    padding: 0 clamp(0.75rem, 5vw, 1.5rem);
  }

  .stats > div {
    min-width: 2.25rem;
  }

  dd {
    font-size: 1rem;
  }
}

@media (max-width: 360px) {
  .stats {
    gap: 0.375rem;
    padding: 0 0.625rem;
  }

  dd {
    font-size: 0.9375rem;
  }
}
</style>
