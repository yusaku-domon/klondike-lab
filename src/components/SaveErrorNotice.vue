<script setup lang="ts">
import { ref, watch } from 'vue'
import { useGameStore } from '../stores/game'
import NoticeBar from './NoticeBar.vue'

const store = useGameStore()
const dismissed = ref(false)

// Saving is retried on every move and every few seconds while the clock
// runs, so a dismissal has to outlast those repeated failures. It's only
// forgotten once saving has recovered, so a later, new failure is reported.
watch(
  () => store.saveFailed,
  (failed) => {
    if (!failed) dismissed.value = false
  },
)
</script>

<template>
  <NoticeBar :show="store.saveFailed && !dismissed" @dismiss="dismissed = true">
    <strong>Couldn't save your progress.</strong>
    You can keep playing, but it may be lost if you close this page.
  </NoticeBar>
</template>
