<script setup lang="ts">
import { useGuideLanguage } from '../composables/useGuideLanguage'
import { GUIDE_LANGUAGES, type GuideLanguage } from '../persistence/settingsStorage'
import { useSettingsStore } from '../stores/settings'
import ChoiceSwitch from './ChoiceSwitch.vue'

// For the texts that come in both languages: How to Play, About, practice.
const settings = useSettingsStore()
const language = useGuideLanguage()
/** Each in its own language, for those who can't read the other one. */
const LANGUAGE_NAMES: Record<GuideLanguage, string> = { en: 'English', ja: '日本語' }
const choices = GUIDE_LANGUAGES.map((value) => ({ value, label: LANGUAGE_NAMES[value], lang: value }))
</script>

<template>
  <ChoiceSwitch
    legend="Language"
    name="guide-language"
    :choices="choices"
    :chosen="language"
    @choose="settings.setGuideLanguage"
  />
</template>
