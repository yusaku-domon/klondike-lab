<script setup lang="ts">
import { ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useGuideLanguage } from '../composables/useGuideLanguage'
import { GUIDE_LANGUAGES, type GuideLanguage } from '../persistence/settingsStorage'
import { useSettingsStore } from '../stores/settings'
import AppIcon from './AppIcon.vue'

// A dialog with a longer text in English or Japanese: How to Play and About.
// `label` names it for screen readers and stays in English, like the menu.
defineProps<{ label: string; title: string }>()
const emit = defineEmits<{ close: [] }>()

const settings = useSettingsStore()
const language = useGuideLanguage()
/** Each in its own language, for those who can't read the other one. */
const LANGUAGE_NAMES: Record<GuideLanguage, string> = { en: 'English', ja: '日本語' }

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
    <div class="modal-card glass glass--deep">
      <button type="button" class="icon-btn modal-close" aria-label="Close" @click="emit('close')">
        <AppIcon name="close" />
      </button>
      <div class="guide-header">
        <h2 class="modal-title" :lang="language">{{ title }}</h2>
        <fieldset class="languages">
          <legend class="visually-hidden">Language</legend>
          <label v-for="option in GUIDE_LANGUAGES" :key="option" class="language" :lang="option">
            <input
              type="radio"
              name="guide-language"
              class="visually-hidden"
              :checked="language === option"
              @change="settings.setGuideLanguage(option)"
            />
            {{ LANGUAGE_NAMES[option] }}
          </label>
        </fieldset>
      </div>

      <!-- Focusable, so that the arrow keys can scroll it. -->
      <div ref="guideEl" class="guide selectable" tabindex="0" :lang="language">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* The title and the close button stay in place; only the text scrolls. */
.modal-card {
  display: flex;
  flex-direction: column;
  width: 32rem;
  max-height: min(100%, 44rem);
  padding: 0;
  overflow: hidden;
}

/* The languages go under the title where there is no room beside it. */
.guide-header {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.875rem 4.25rem 0.875rem 1.5rem;
}

.modal-title {
  margin: 0;
}

.languages {
  display: flex;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
}

.language {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  padding: 0 1rem;
  border-radius: 999px;
  font-size: 0.9375rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.language:has(:checked) {
  background: #7df0d2;
  color: var(--color-ink);
}

.language:has(:focus-visible) {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 2px;
}

.guide {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0.25rem 1.5rem 1.5rem;
  border-top: 1px solid rgba(255, 255, 255, 0.16);
  line-height: 1.5;
}

.guide:focus {
  outline: none;
}

/* Inside the card, which cuts off anything drawn outside it. */
.guide:focus-visible {
  border-radius: 0 0 1.75rem 1.75rem;
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: -3px;
}

/* The choice is shown by a background, which forced colors remove. */
@media (forced-colors: active) {
  .language:has(:checked) {
    outline: 3px solid Highlight;
    outline-offset: -3px;
  }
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
