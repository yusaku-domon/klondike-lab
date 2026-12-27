import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  loadSettings,
  saveSettings,
  type Background,
  type CardBack,
  type CardDesign,
  type GuideLanguage,
} from '../persistence/settingsStorage'

export const useSettingsStore = defineStore('settings', () => {
  const initial = loadSettings()
  const moveNavigationEnabled = ref(initial.moveNavigationEnabled)
  const deckOnRight = ref(initial.deckOnRight)
  const soundEnabled = ref(initial.soundEnabled)
  const soundVolume = ref(initial.soundVolume)
  const keyboardShortcutsEnabled = ref(initial.keyboardShortcutsEnabled)
  const cardDesign = ref<CardDesign>(initial.cardDesign)
  const cardBack = ref<CardBack>(initial.cardBack)
  const background = ref<Background>(initial.background)
  const guideLanguage = ref<GuideLanguage | null>(initial.guideLanguage)

  function save() {
    saveSettings({
      moveNavigationEnabled: moveNavigationEnabled.value,
      deckOnRight: deckOnRight.value,
      soundEnabled: soundEnabled.value,
      soundVolume: soundVolume.value,
      keyboardShortcutsEnabled: keyboardShortcutsEnabled.value,
      cardDesign: cardDesign.value,
      cardBack: cardBack.value,
      background: background.value,
      guideLanguage: guideLanguage.value,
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

  function setSoundEnabled(value: boolean) {
    soundEnabled.value = value
    save()
  }

  function setSoundVolume(value: number) {
    soundVolume.value = value
    save()
  }

  function setKeyboardShortcutsEnabled(value: boolean) {
    keyboardShortcutsEnabled.value = value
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

  function setBackground(value: Background) {
    background.value = value
    save()
  }

  function setGuideLanguage(value: GuideLanguage) {
    guideLanguage.value = value
    save()
  }

  return {
    moveNavigationEnabled,
    setMoveNavigationEnabled,
    deckOnRight,
    setDeckOnRight,
    soundEnabled,
    setSoundEnabled,
    soundVolume,
    setSoundVolume,
    keyboardShortcutsEnabled,
    setKeyboardShortcutsEnabled,
    cardDesign,
    setCardDesign,
    cardBack,
    setCardBack,
    background,
    setBackground,
    guideLanguage,
    setGuideLanguage,
  }
})
