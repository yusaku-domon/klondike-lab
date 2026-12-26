<script setup lang="ts">
import { ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'

const emit = defineEmits<{ confirm: []; cancel: [] }>()

const dialogEl = ref<HTMLElement | null>(null)
useDialogFocus(dialogEl, () => emit('cancel'))
</script>

<template>
  <div
    ref="dialogEl"
    class="modal-overlay"
    role="alertdialog"
    aria-modal="true"
    aria-label="Restart this game?"
    tabindex="-1"
  >
    <div class="modal-card modal-card--message glass glass--deep">
      <p class="prompt-title">Restart this game? Your current progress will be lost.</p>
      <div class="prompt-actions">
        <button type="button" class="btn" @click="emit('confirm')">YES</button>
        <button type="button" class="btn btn--quiet" @click="emit('cancel')">NO</button>
      </div>
    </div>
  </div>
</template>
