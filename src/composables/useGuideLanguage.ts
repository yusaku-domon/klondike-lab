import { computed, type ComputedRef } from 'vue'
import type { GuideLanguage } from '../persistence/settingsStorage'
import { useSettingsStore } from '../stores/settings'

function deviceLanguage(): GuideLanguage {
  return /^ja\b/i.test(navigator.language) ? 'ja' : 'en'
}

/** The language of the texts in GuideDialog.vue: the device's, until the
 * player picks one. */
export function useGuideLanguage(): ComputedRef<GuideLanguage> {
  const settings = useSettingsStore()
  return computed(() => settings.guideLanguage ?? deviceLanguage())
}
