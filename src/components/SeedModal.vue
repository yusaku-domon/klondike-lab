<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useGameStore } from '../stores/game'
import AppIcon from './AppIcon.vue'

const store = useGameStore()
const seedInput = ref('')
// Shows a discard-confirmation in place of the form below, inside this same
// modal card, instead of stacking a second overlay on top — sidesteps any
// z-index ordering between the two entirely.
const pendingConfirm = ref(false)

const emit = defineEmits<{ close: [] }>()

const dialogEl = ref<HTMLElement | null>(null)
const focusDialog = useDialogFocus(dialogEl, () => {
  // From the confirmation, Escape is "NO": back to the form, not all the
  // way out.
  if (pendingConfirm.value) cancelDiscard()
  else emit('close')
})
// Swapping between the form and the confirmation removes whichever button
// was just pressed, and focus along with it.
watch(pendingConfirm, focusDialog, { flush: 'post' })

// v-model on a native <input type="number"> hands back a number once a
// value has been typed (not always a string, despite seedInput's type), so
// this must coerce before checking for blank rather than assuming string.
const canStartWithSeed = computed(() => String(seedInput.value).trim() !== '')

function needsDiscardConfirmation(): boolean {
  return store.state.moveCount > 0 && store.state.status !== 'won'
}

function performStartWithSeed() {
  // Defense in depth alongside the submit button's :disabled binding below —
  // Number('') is 0, a "valid" seed, so an empty field must be rejected
  // explicitly here too rather than relying only on the button being
  // disabled (e.g. pressing Enter in the field doesn't always respect it).
  if (!canStartWithSeed.value) return
  const seed = Number(seedInput.value)
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return
  store.newGame(seed)
  seedInput.value = ''
  // Clearing the field disables the submit button that likely has focus.
  focusDialog()
}

function startWithSeed() {
  if (!canStartWithSeed.value) return
  if (needsDiscardConfirmation()) {
    pendingConfirm.value = true
    return
  }
  performStartWithSeed()
}

function confirmDiscard() {
  performStartWithSeed()
  pendingConfirm.value = false
}

function cancelDiscard() {
  pendingConfirm.value = false
}

async function copySeed(seed: number) {
  try {
    await navigator.clipboard.writeText(String(seed))
  } catch {
    // Clipboard access can fail (permissions, insecure context, unsupported
    // browser) — non-fatal, the seed is still visible on screen to copy
    // manually.
  }
}
</script>

<template>
  <div ref="dialogEl" class="modal-overlay" role="dialog" aria-modal="true" aria-label="Seed" tabindex="-1">
    <div class="modal-card glass glass--deep">
      <button
        type="button"
        class="icon-btn modal-close"
        aria-label="Close"
        @click="$emit('close')"
      >
        <AppIcon name="close" />
      </button>

      <template v-if="pendingConfirm">
        <h2 class="modal-title">Start a new game?</h2>
        <p>Your current progress will be lost.</p>
        <div class="prompt-actions">
          <button type="button" class="btn" @click="confirmDiscard">YES</button>
          <button type="button" class="btn btn--quiet" @click="cancelDiscard">NO</button>
        </div>
      </template>

      <template v-else>
        <h2 class="modal-title">Seed</h2>
        <p class="current-seed">
          <span>This game</span>
          <strong>{{ store.state.seed }}</strong>
          <button
            type="button"
            class="icon-btn"
            :aria-label="`Copy seed ${store.state.seed} of this game`"
            @click="copySeed(store.state.seed)"
          >
            <AppIcon name="copy" />
          </button>
        </p>

        <form class="seed-form" @submit.prevent="startWithSeed">
          <label class="seed-label">
            Seed
            <input v-model="seedInput" type="number" min="0" :max="0xffffffff" />
          </label>
          <button type="submit" class="btn" :disabled="!canStartWithSeed">Start with This Seed</button>
        </form>

        <h3 class="history-title">History</h3>
        <ul v-if="store.seedHistory.length > 0" class="history-list">
          <li v-for="(entry, index) in store.seedHistory" :key="index" class="history-row">
            <span class="history-seed">{{ entry.seed }}</span>
            <button
              type="button"
              class="icon-btn"
              :aria-label="`Copy seed ${entry.seed}`"
              @click="copySeed(entry.seed)"
            >
              <AppIcon name="copy" />
            </button>
            <span class="history-result" :class="entry.result">
              {{ entry.result === 'win' ? 'Win' : 'Lose' }}
            </span>
          </li>
        </ul>
        <p v-else class="history-empty">No finished games yet.</p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.modal-card {
  width: 24rem;
}

.current-seed,
.history-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
}

.current-seed strong,
.history-seed {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.seed-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.75rem;
}

.seed-label {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.seed-form input {
  box-sizing: border-box;
  width: 9rem;
  min-height: 2.75rem;
  padding: 0 0.875rem;
  border: none;
  border-radius: 0.875rem;
  background: #fff;
  color: var(--color-ink);
  font: inherit;
  font-weight: 600;
}

.seed-form input:focus-visible {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 2px;
}

.history-title {
  margin: 1.5rem 0 0.25rem;
  font-size: 1rem;
  font-weight: 700;
}

.history-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.history-seed {
  min-width: 6.5rem;
}

.history-result {
  margin-left: auto;
  font-weight: 700;
}

.history-result.win {
  color: var(--color-selected);
}

/* Not var(--color-suit-red), which is meant for a white card and too dark
   on glass. */
.history-result.lose {
  color: #ffa79c;
}

.history-empty {
  margin: 0;
  color: var(--color-text-on-dark-soft);
}
</style>
