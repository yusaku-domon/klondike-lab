import { defineStore } from 'pinia'
import { onScopeDispose, ref } from 'vue'
import {
  loadSettings,
  readRawSettings,
  saveSettings,
  STORAGE_KEY,
  type Background,
  type CardBack,
  type CardDesign,
  type GuideLanguage,
  type SpatzBack,
} from '../persistence/settingsStorage'

export const useSettingsStore = defineStore('settings', () => {
  let lastSeen = readRawSettings()
  const initial = loadSettings()
  const winnableDeals = ref(initial.winnableDeals)
  const drawThree = ref(initial.drawThree)
  const moveNavigationEnabled = ref(initial.moveNavigationEnabled)
  const oneTapMove = ref(initial.oneTapMove)
  const hints = ref(initial.hints)
  const deckOnRight = ref(initial.deckOnRight)
  const soundEnabled = ref(initial.soundEnabled)
  const soundVolume = ref(initial.soundVolume)
  const keyboardShortcutsEnabled = ref(initial.keyboardShortcutsEnabled)
  const cardDesign = ref<CardDesign>(initial.cardDesign)
  const cardBack = ref<CardBack>(initial.cardBack)
  const spatzBack = ref<SpatzBack>(initial.spatzBack)
  const background = ref<Background>(initial.background)
  const guideLanguage = ref<GuideLanguage | null>(initial.guideLanguage)
  const practiceOffered = ref(initial.practiceOffered)

  function save() {
    saveSettings({
      winnableDeals: winnableDeals.value,
      drawThree: drawThree.value,
      moveNavigationEnabled: moveNavigationEnabled.value,
      oneTapMove: oneTapMove.value,
      hints: hints.value,
      deckOnRight: deckOnRight.value,
      soundEnabled: soundEnabled.value,
      soundVolume: soundVolume.value,
      keyboardShortcutsEnabled: keyboardShortcutsEnabled.value,
      cardDesign: cardDesign.value,
      cardBack: cardBack.value,
      spatzBack: spatzBack.value,
      background: background.value,
      guideLanguage: guideLanguage.value,
      practiceOffered: practiceOffered.value,
    })
    lastSeen = readRawSettings()
  }

  /** Takes over what another tab has saved, if anything. */
  function adoptNewerSettings() {
    const raw = readRawSettings()
    if (raw === null || raw === lastSeen) return
    lastSeen = raw
    const saved = loadSettings()
    winnableDeals.value = saved.winnableDeals
    drawThree.value = saved.drawThree
    moveNavigationEnabled.value = saved.moveNavigationEnabled
    oneTapMove.value = saved.oneTapMove
    hints.value = saved.hints
    deckOnRight.value = saved.deckOnRight
    soundEnabled.value = saved.soundEnabled
    soundVolume.value = saved.soundVolume
    keyboardShortcutsEnabled.value = saved.keyboardShortcutsEnabled
    cardDesign.value = saved.cardDesign
    cardBack.value = saved.cardBack
    spatzBack.value = saved.spatzBack
    background.value = saved.background
    guideLanguage.value = saved.guideLanguage
    practiceOffered.value = saved.practiceOffered
  }

  /** All settings are saved together, so one changed here must not take the
   * others back to what they were before another tab changed them: this one
   * may have been frozen and not know about it yet. */
  function change(apply: () => void) {
    adoptNewerSettings()
    apply()
    save()
  }

  // Fired only by changes made in other tabs.
  function handleStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY) adoptNewerSettings()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage)
    onScopeDispose(() => window.removeEventListener('storage', handleStorage))
  }

  function setWinnableDeals(value: boolean) {
    change(() => (winnableDeals.value = value))
  }

  function setDrawThree(value: boolean) {
    change(() => (drawThree.value = value))
  }

  function setMoveNavigationEnabled(value: boolean) {
    change(() => (moveNavigationEnabled.value = value))
  }

  function setOneTapMove(value: boolean) {
    change(() => (oneTapMove.value = value))
  }

  function setHints(value: boolean) {
    change(() => (hints.value = value))
  }

  function setDeckOnRight(value: boolean) {
    change(() => (deckOnRight.value = value))
  }

  function setSoundEnabled(value: boolean) {
    change(() => (soundEnabled.value = value))
  }

  function setSoundVolume(value: number) {
    change(() => (soundVolume.value = value))
  }

  function setKeyboardShortcutsEnabled(value: boolean) {
    change(() => (keyboardShortcutsEnabled.value = value))
  }

  function setCardDesign(value: CardDesign) {
    change(() => (cardDesign.value = value))
  }

  function setCardBack(value: CardBack) {
    change(() => (cardBack.value = value))
  }

  function setSpatzBack(value: SpatzBack) {
    change(() => (spatzBack.value = value))
  }

  function setBackground(value: Background) {
    change(() => (background.value = value))
  }

  function setGuideLanguage(value: GuideLanguage) {
    change(() => (guideLanguage.value = value))
  }

  function setPracticeOffered(value: boolean) {
    change(() => (practiceOffered.value = value))
  }

  return {
    winnableDeals,
    setWinnableDeals,
    drawThree,
    setDrawThree,
    moveNavigationEnabled,
    setMoveNavigationEnabled,
    oneTapMove,
    setOneTapMove,
    hints,
    setHints,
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
    spatzBack,
    setSpatzBack,
    background,
    setBackground,
    guideLanguage,
    setGuideLanguage,
    practiceOffered,
    setPracticeOffered,
  }
})
