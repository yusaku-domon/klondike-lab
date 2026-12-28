<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AboutModal from '../components/AboutModal.vue'
import AutoFinishButton from '../components/AutoFinishButton.vue'
import GameBoard from '../components/GameBoard.vue'
import GameToolbar from '../components/GameToolbar.vue'
import MobilePlayBar from '../components/MobilePlayBar.vue'
import MobileSidebarMenu from '../components/MobileSidebarMenu.vue'
import HowToPlayModal from '../components/HowToPlayModal.vue'
import DailyDealModal from '../components/DailyDealModal.vue'
import type { MenuItem } from '../components/menuItem'
import PracticePrompt from '../components/PracticePrompt.vue'
import PracticeView from '../components/PracticeView.vue'
import RestartConfirm from '../components/RestartConfirm.vue'
import RestoreErrorNotice from '../components/RestoreErrorNotice.vue'
import SaveErrorNotice from '../components/SaveErrorNotice.vue'
import SeedModal from '../components/SeedModal.vue'
import SettingsModal from '../components/SettingsModal.vue'
import Sidebar from '../components/Sidebar.vue'
import StatisticsModal from '../components/StatisticsModal.vue'
import UpdateNotice from '../components/UpdateNotice.vue'
import { useGameSounds } from '../composables/useGameSounds'
import { useGuideLanguage } from '../composables/useGuideLanguage'
import { usePageColor } from '../composables/usePageColor'
import { useStoredCardImages } from '../composables/useStoredCardImages'
import type { Day } from '../domain/dailyDeal'
import { PRACTICE_TEXT } from '../practiceText'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'

usePageColor()
useStoredCardImages()
useGameSounds()

const store = useGameStore()
const settings = useSettingsStore()

const sidebarOpen = ref(false)
// Owned here, not by Sidebar.vue, so both the PC sidebar and
// MobileSidebarMenu.vue's own mobile capsule can open the same
// dialogs through the same code path — see each component's own @select
// handler below.
const activeModal = ref<MenuItem | 'invitation' | 'practice' | null>(null)

// Asked once, and only of someone who hasn't played here before.
if (store.isNewPlayer && !settings.practiceOffered) activeModal.value = 'invitation'
const language = useGuideLanguage()
const invitation = computed(() => PRACTICE_TEXT[language.value].invitation)

// Not for the question before a restart: it is about the cards on the board.
watch(activeModal, (item) => {
  if (item === null || item === 'restart') store.resumeAfterDialog()
  else store.pauseForDialog()
})

function openSidebar() {
  store.refreshToday()
  sidebarOpen.value = true
}

function closeSidebar() {
  sidebarOpen.value = false
  // Closing the panel shouldn't leave a modal opened from it behind.
  // (Escape doesn't get here while a modal is open: it closes the modal
  // first, see useDialogFocus.ts.)
  activeModal.value = null
}

function handleSelect(item: MenuItem) {
  if (item === 'restart' && !store.hasUnfinishedProgress) {
    restart()
    return
  }
  activeModal.value = item
}

function restart() {
  store.restart()
  // Unlike the other items, this is done once chosen: show the board.
  closeSidebar()
}

function playDailyDeal(day: Day) {
  store.playDailyDeal(day)
  closeSidebar()
}

function answerInvitation(isAccepted: boolean) {
  settings.setPracticeOffered(true)
  activeModal.value = isAccepted ? 'practice' : null
}

function closeModal() {
  activeModal.value = null
}
</script>

<template>
  <div class="game-view" :class="`background-${settings.background}`">
    <Sidebar
      :open="sidebarOpen"
      :daily-pending="!store.isDailyWon"
      @close="closeSidebar"
      @select="handleSelect"
    />
    <GameToolbar :sidebar-open="sidebarOpen" @open-sidebar="openSidebar" />
    <RestoreErrorNotice />
    <SaveErrorNotice />
    <UpdateNotice />
    <GameBoard />
    <AutoFinishButton :sidebar-open="sidebarOpen" />
    <MobilePlayBar :sidebar-open="sidebarOpen" />
    <MobileSidebarMenu
      :daily-pending="!store.isDailyWon"
      @open="store.refreshToday"
      @select="handleSelect"
    />

    <DailyDealModal v-if="activeModal === 'daily'" @play="playDailyDeal" @close="closeModal" />
    <RestartConfirm v-if="activeModal === 'restart'" @confirm="restart" @cancel="closeModal" />
    <StatisticsModal v-if="activeModal === 'statistics'" @close="closeModal" />
    <SettingsModal v-if="activeModal === 'settings'" @close="closeModal" />
    <SeedModal v-if="activeModal === 'seed'" @close="closeModal" />
    <HowToPlayModal v-if="activeModal === 'how-to-play'" @practice="activeModal = 'practice'" @close="closeModal" />
    <AboutModal v-if="activeModal === 'about'" @close="closeModal" />
    <PracticePrompt
      v-if="activeModal === 'invitation'"
      label="Practice"
      :title="invitation.title"
      :text="invitation.text"
      :accept-label="invitation.accept"
      :decline-label="invitation.decline"
      @accept="answerInvitation(true)"
      @decline="answerInvitation(false)"
      @close="answerInvitation(false)"
    />
    <PracticeView v-if="activeModal === 'practice'" :has-game="store.hasUnfinishedProgress" @close="closeSidebar" />
  </div>
</template>

<style scoped>
.game-view {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  height: 100%;
  /* Not at the bottom: the board scrolls behind the home bar and the dock,
     and leaves room for both itself (--board-bottom-space). */
  padding: var(--safe-top) var(--safe-right) 0 var(--safe-left);
  overflow: hidden;
  color: var(--color-text-on-dark);
}
</style>
