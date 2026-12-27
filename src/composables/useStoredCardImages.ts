import { onBeforeUnmount, onMounted, watch } from 'vue'
import { storeCardImages } from '../cardImages'
import { IS_APP } from '../platform'
import { useSettingsStore } from '../stores/settings'

/**
 * Keeps the chosen card design playable offline. Its images (5MB) aren't
 * part of the app's own offline files, since most players never pick it, so
 * they are stored once it is picked. An incomplete download is taken up
 * again on the next visit or as soon as the connection returns.
 */
export function useStoredCardImages() {
  if (IS_APP) return // which contains them all

  const settings = useSettingsStore()

  function store() {
    if (settings.cardDesign === 'saulspatz') void storeCardImages(settings.cardDesign)
  }

  watch(() => settings.cardDesign, store, { flush: 'post' })

  // Once mounted, so the cards already on the table are requested first.
  onMounted(() => {
    store()
    window.addEventListener('online', store)
  })
  onBeforeUnmount(() => window.removeEventListener('online', store))
}
