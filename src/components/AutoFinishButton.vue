<script setup lang="ts">
import { useGameStore } from '../stores/game'
import AppIcon from './AppIcon.vue'

// Same prop/reasoning as MobilePlayBar.vue's own sidebarOpen — the sidebar
// is a left-anchored panel, not a full-viewport overlay, so it's the one
// case that needs an explicit disable here rather than relying on layering
// alone. Modals/confirmation dialogs need no equivalent prop: they're
// already position: fixed; inset: 0 at a higher z-index than this button
// (see .auto-finish-btn below), so they already cover and intercept clicks
// meant for it with no extra wiring.
const props = defineProps<{ sidebarOpen: boolean }>()

const store = useGameStore()

// Mirrors GameToolbar.vue's own handleAutoComplete exactly (both just call
// through to the store) rather than sharing a literal function reference —
// same relationship MobilePlayBar.vue already has with the header's
// Undo/Redo/Pause handlers. The store, not either handler, is the single
// source of truth this duplicates nothing from.
function handleAutoComplete() {
  if (store.isAnimating) return
  store.autoComplete()
}
</script>

<template>
  <Transition name="auto-finish-fade">
    <!-- Unlike GameToolbar.vue's own Auto button (always visible, disabled
         until canAutoComplete), this one only ever mounts once auto-complete
         is actually available — and unmounts the instant a cascade starts
         (isAnimating), rather than staying present-but-disabled, so a
         second click can never queue up behind the first. store.autoComplete()
         itself already no-ops on a re-entrant call regardless — this is
         belt-and-suspenders at the UI layer on top of that. -->
    <button
      v-if="store.canAutoComplete && !store.isAnimating"
      type="button"
      class="auto-finish-btn glass glass--deep"
      :class="{ 'auto-finish-btn--inert': sidebarOpen }"
      aria-label="Auto Finish"
      :disabled="props.sidebarOpen"
      @click="handleAutoComplete"
    >
      <AppIcon name="auto" class="auto-finish-icon" />
      <span>Auto Finish</span>
    </button>
  </Transition>
</template>

<style scoped>
/* Only on a phone: wider screens have Auto in GameToolbar.vue's dock. Keep
   this 600px in sync with style.css. */
.auto-finish-btn {
  display: none;
}

@media (max-width: 600px) {
  .auto-finish-btn {
    position: fixed;
    /* Above the cards. Unlike the play bar it never has to rise above the
       pause overlay: auto-complete isn't available while paused. */
    z-index: var(--z-card-layer);
    bottom: calc(var(--dock-clearance) - var(--dock-offset) + var(--auto-finish-gap));
    left: 50%;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    min-height: var(--auto-finish-height);
    padding: 0 1.25rem 0 1rem;
    appearance: none;
    border: none;
    border-radius: 999px;
    font: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transform: translateX(-50%);
  }
}

.auto-finish-btn--inert {
  opacity: 0.6;
  pointer-events: none;
}

.auto-finish-btn:focus-visible {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 2px;
}

.auto-finish-btn:active:not(:disabled) {
  background-image: linear-gradient(rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.12));
}

.auto-finish-icon {
  width: 1.125rem;
  height: 1.125rem;
}

.auto-finish-fade-enter-active {
  transition: opacity 180ms ease-out;
}

.auto-finish-fade-enter-from {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .auto-finish-fade-enter-active {
    transition: none;
  }
}
</style>
