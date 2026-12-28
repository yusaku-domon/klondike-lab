<script setup lang="ts">
import { ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useGuideLanguage } from '../composables/useGuideLanguage'
import AppIcon from './AppIcon.vue'
import LanguageSwitch from './LanguageSwitch.vue'

// A dialog with a longer text in English or Japanese: How to Play and About.
// `label` names it for screen readers and stays in English, like the menu.
defineProps<{ label: string; title: string }>()
const emit = defineEmits<{ close: [] }>()

const language = useGuideLanguage()

const dialogEl = ref<HTMLElement | null>(null)
const guideEl = ref<HTMLElement | null>(null)
useDialogFocus(dialogEl, () => emit('close'), guideEl)
</script>

<template>
  <div
    ref="dialogEl"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    :aria-label="label"
    tabindex="-1"
  >
    <div class="modal-card modal-card--scroll glass glass--deep">
      <button type="button" class="icon-btn modal-close" aria-label="Close" @click="emit('close')">
        <AppIcon name="close" />
      </button>
      <div class="modal-header guide-header">
        <h2 class="modal-title" :lang="language">{{ title }}</h2>
        <LanguageSwitch />
      </div>

      <!-- Focusable, so that the arrow keys can scroll it. -->
      <div ref="guideEl" class="modal-body guide selectable" tabindex="0" :lang="language">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-card {
  width: 32rem;
  max-height: min(100%, 44rem);
}

/* The languages go under the title where there is no room beside it. */
.guide-header {
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.guide {
  padding-top: 0.25rem;
  line-height: 1.5;
}

/* Characters without ascenders and descenders need more space between the
   lines, and lines that break between words rather than anywhere. */
.guide:lang(ja) {
  line-height: 1.7;
  line-break: strict;
  word-break: auto-phrase;
}

:slotted(section) {
  /* Keeps each example beside its own text. */
  display: flow-root;
  margin-top: 1rem;
}

:slotted(h3) {
  margin: 0 0 0.25rem;
  font-size: 1.0625rem;
  font-weight: 700;
}

:slotted(p) {
  margin: 0;
}

:slotted(ul) {
  margin: 0;
  padding-left: 1.125rem;
}

:slotted(li + li) {
  margin-top: 0.25rem;
}
</style>
