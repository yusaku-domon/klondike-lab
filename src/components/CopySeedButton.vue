<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ seed: number; label: string }>()

const NOTICE_MS = 2000

const result = ref<'copied' | 'failed' | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
let isClosed = false

async function copy() {
  // Emptied first, so that copying again is announced again.
  clearTimeout(timer)
  result.value = null
  let outcome: 'copied' | 'failed' = 'copied'
  try {
    await navigator.clipboard.writeText(String(props.seed))
  } catch {
    // Permissions, an insecure context, an unsupported browser: the seed is
    // still on screen to copy by hand.
    outcome = 'failed'
  }
  if (isClosed) return
  result.value = outcome
  clearTimeout(timer)
  timer = setTimeout(() => (result.value = null), NOTICE_MS)
}

onBeforeUnmount(() => {
  isClosed = true
  clearTimeout(timer)
})
</script>

<template>
  <span class="copy-seed">
    <button type="button" class="icon-btn" :aria-label="label" @click="copy">
      <AppIcon :name="result === 'copied' ? 'check' : 'copy'" />
    </button>
    <!-- Always there: screen readers announce only what changes inside. -->
    <span role="status">
      <span v-if="result" class="notice" :class="result">
        {{ result === 'copied' ? 'Copied' : "Couldn't copy" }}
      </span>
    </span>
  </span>
</template>

<style scoped>
.copy-seed {
  position: relative;
}

/* Above the button rather than beside it, where the narrowest phones have no
   room left. Extends to the left, away from the edge of the dialog. */
.notice {
  position: absolute;
  right: 0;
  bottom: calc(100% - 0.25rem);
  z-index: 1;
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  background: #7df0d2;
  box-shadow: 0 4px 12px rgba(0, 20, 14, 0.4);
  color: var(--color-ink);
  font-size: 0.875rem;
  font-weight: 700;
  white-space: nowrap;
  /* Never in the way of the row it covers. */
  pointer-events: none;
}

.notice.failed {
  background: #ffa79c;
}
</style>
