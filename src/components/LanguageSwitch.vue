<script setup lang="ts">
import { useGuideLanguage } from '../composables/useGuideLanguage'
import { GUIDE_LANGUAGES, type GuideLanguage } from '../persistence/settingsStorage'
import { useSettingsStore } from '../stores/settings'

// For the texts that come in both languages: How to Play, About, practice.
const settings = useSettingsStore()
const language = useGuideLanguage()
/** Each in its own language, for those who can't read the other one. */
const LANGUAGE_NAMES: Record<GuideLanguage, string> = { en: 'English', ja: '日本語' }
</script>

<template>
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
</template>

<style scoped>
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

/* The choice is shown by a background, which forced colors remove. */
@media (forced-colors: active) {
  .language:has(:checked) {
    outline: 3px solid Highlight;
    outline-offset: -3px;
  }
}
</style>
