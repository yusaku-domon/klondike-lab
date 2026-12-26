import { defineStore } from 'pinia'
import { ref } from 'vue'
import { loadSettings, saveSettings, type CardDesign } from '../persistence/settingsStorage'

export const useSettingsStore = defineStore('settings', () => {
  const initial = loadSettings()
  const moveNavigationEnabled = ref(initial.moveNavigationEnabled)
  const deckOnRight = ref(initial.deckOnRight)
  const cardDesign = ref<CardDesign>(initial.cardDesign)

  function save() {
    saveSettings({
      moveNavigationEnabled: moveNavigationEnabled.value,
      deckOnRight: deckOnRight.value,
      cardDesign: cardDesign.value,
    })
  }

  function setMoveNavigationEnabled(value: boolean) {
    moveNavigationEnabled.value = value
    save()
  }

  function setDeckOnRight(value: boolean) {
    deckOnRight.value = value
    save()
  }

  function setCardDesign(value: CardDesign) {
    cardDesign.value = value
    save()
  }

  return {
    moveNavigationEnabled,
    setMoveNavigationEnabled,
    deckOnRight,
    setDeckOnRight,
    cardDesign,
    setCardDesign,
  }
})
