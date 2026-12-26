import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  loadSettings,
  saveSettings,
  type CardBack,
  type CardDesign,
} from '../persistence/settingsStorage'

export const useSettingsStore = defineStore('settings', () => {
  const initial = loadSettings()
  const moveNavigationEnabled = ref(initial.moveNavigationEnabled)
  const deckOnRight = ref(initial.deckOnRight)
  const cardDesign = ref<CardDesign>(initial.cardDesign)
  const cardBack = ref<CardBack>(initial.cardBack)

  function save() {
    saveSettings({
      moveNavigationEnabled: moveNavigationEnabled.value,
      deckOnRight: deckOnRight.value,
      cardDesign: cardDesign.value,
      cardBack: cardBack.value,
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

  function setCardBack(value: CardBack) {
    cardBack.value = value
    save()
  }

  return {
    moveNavigationEnabled,
    setMoveNavigationEnabled,
    deckOnRight,
    setDeckOnRight,
    cardDesign,
    setCardDesign,
    cardBack,
    setCardBack,
  }
})
