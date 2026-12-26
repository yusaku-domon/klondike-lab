<script setup lang="ts">
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { useGameStore } from '../stores/game'
import NoticeBar from './NoticeBar.vue'

const store = useGameStore()

// registerType: 'prompt' — never swap in a new service worker while the
// user might be mid-game; only do it once they ask for it here. A dismissed
// notice comes back the next time the app is opened, if still needed.
const { needRefresh, updateServiceWorker } = useRegisterSW({
  immediate: false,
  onOfflineReady() {
    console.info('Klondike Lab is ready to play offline.')
  },
})

async function update() {
  if (!navigator.serviceWorker.controller) {
    // This tab was opened before the app was first installed, so no service
    // worker serves it. updateServiceWorker() only reloads tabs that one
    // does, and would seem to do nothing here.
    const waiting = (await navigator.serviceWorker.getRegistration())?.waiting
    if (!waiting) {
      // Another tab has already switched to the new version.
      location.reload()
      return
    }
    waiting.addEventListener('statechange', () => {
      if (waiting.state === 'activated') location.reload()
    })
  }
  await updateServiceWorker()
}
</script>

<template>
  <NoticeBar :show="needRefresh" @dismiss="needRefresh = false">
    <strong>A new version is available.</strong>
    {{ store.saveFailed ? '' : 'Updating keeps your game.' }}
    <template #action>
      <button type="button" class="notice-action" @click="update">Update</button>
    </template>
  </NoticeBar>
</template>
