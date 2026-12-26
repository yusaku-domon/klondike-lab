<script setup lang="ts">
import { ref } from 'vue'
import AutoFinishButton from '../components/AutoFinishButton.vue'
import GameBoard from '../components/GameBoard.vue'
import GameToolbar from '../components/GameToolbar.vue'
import MobilePlayBar from '../components/MobilePlayBar.vue'
import MobileSidebarMenu from '../components/MobileSidebarMenu.vue'
import HowToPlayModal from '../components/HowToPlayModal.vue'
import type { MenuItem } from '../components/menuItem'
import RestartConfirm from '../components/RestartConfirm.vue'
import RestoreErrorNotice from '../components/RestoreErrorNotice.vue'
import SaveErrorNotice from '../components/SaveErrorNotice.vue'
import SeedModal from '../components/SeedModal.vue'
import SettingsModal from '../components/SettingsModal.vue'
import Sidebar from '../components/Sidebar.vue'
import StatisticsModal from '../components/StatisticsModal.vue'
import UpdateNotice from '../components/UpdateNotice.vue'
import { useGameSounds } from '../composables/useGameSounds'
import { useStoredCardImages } from '../composables/useStoredCardImages'
import { useGameStore } from '../stores/game'

useStoredCardImages()
useGameSounds()

const store = useGameStore()

const sidebarOpen = ref(false)
// Owned here, not by Sidebar.vue, so both the PC sidebar and
// MobileSidebarMenu.vue's own mobile capsule can open the same
// dialogs through the same code path — see each component's own @select
// handler below.
const activeModal = ref<MenuItem | null>(null)

function openSidebar() {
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

function closeModal() {
  activeModal.value = null
}
</script>

<template>
  <div class="game-view">
    <Sidebar :open="sidebarOpen" @close="closeSidebar" @select="handleSelect" />
    <GameToolbar :sidebar-open="sidebarOpen" @open-sidebar="openSidebar" />
    <RestoreErrorNotice />
    <SaveErrorNotice />
    <UpdateNotice />
    <GameBoard />
    <AutoFinishButton :sidebar-open="sidebarOpen" />
    <MobilePlayBar :sidebar-open="sidebarOpen" />
    <MobileSidebarMenu @select="handleSelect" />

    <RestartConfirm v-if="activeModal === 'restart'" @confirm="restart" @cancel="closeModal" />
    <StatisticsModal v-if="activeModal === 'statistics'" @close="closeModal" />
    <SettingsModal v-if="activeModal === 'settings'" @close="closeModal" />
    <SeedModal v-if="activeModal === 'seed'" @close="closeModal" />
    <HowToPlayModal v-if="activeModal === 'how-to-play'" @close="closeModal" />
  </div>
</template>

<style scoped>
.game-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  /* The one surface behind everything: the header, the board and whatever
     floats over them are see-through. Plain gradients rather than blurred
     shapes, so that the browser paints it once and is done. */
  background:
    radial-gradient(ellipse 75vmax 60vmax at 8% 5%, rgba(23, 112, 84, 0.6), transparent 70%),
    radial-gradient(ellipse 70vmax 60vmax at 100% 95%, #0c5d68, transparent 72%),
    radial-gradient(ellipse 55vmax 32vmax at 42% 108%, #2f6d3f, transparent 72%),
    var(--color-background);
  color: var(--color-text-on-dark);
}
</style>
