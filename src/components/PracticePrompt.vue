<script setup lang="ts">
import { ref } from 'vue'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useGuideLanguage } from '../composables/useGuideLanguage'

// The question before the practice, and the one after it. `label` names it
// for screen readers and stays in English, like in GuideDialog.vue.
defineProps<{ label: string; title: string; text: string; acceptLabel: string; declineLabel: string }>()
const emit = defineEmits<{ accept: []; decline: []; close: [] }>()

const language = useGuideLanguage()
const dialogEl = ref<HTMLElement | null>(null)
useDialogFocus(dialogEl, () => emit('close'))
</script>

<template>
  <div
    ref="dialogEl"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    :aria-label="label"
    tabindex="-1"
    :lang="language"
  >
    <div class="modal-card modal-card--message glass glass--deep">
      <p class="prompt-title">{{ title }}</p>
      <p class="text">{{ text }}</p>
      <div class="prompt-actions">
        <button type="button" class="btn" @click="emit('accept')">{{ acceptLabel }}</button>
        <button type="button" class="btn btn--quiet" @click="emit('decline')">{{ declineLabel }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.text {
  line-height: 1.5;
}

.text:lang(ja) {
  line-height: 1.7;
  line-break: strict;
  word-break: auto-phrase;
}
</style>
