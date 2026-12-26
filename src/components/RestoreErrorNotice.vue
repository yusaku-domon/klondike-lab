<script setup lang="ts">
import { ref } from 'vue'
import { useGameStore } from '../stores/game'
import NoticeBar from './NoticeBar.vue'

const store = useGameStore()
// Restoring only ever happens once, at startup, so unlike
// SaveErrorNotice.vue there is no later failure to bring this back for.
const dismissed = ref(false)
</script>

<template>
  <NoticeBar :show="store.restoreFailed && !dismissed" @dismiss="dismissed = true">
    <strong>Your saved game couldn't be restored.</strong>
    A new game has been started instead.
  </NoticeBar>
</template>
