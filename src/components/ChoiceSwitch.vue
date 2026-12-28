<script setup lang="ts" generic="Value extends string | number">
// For a few short choices of which one always applies: they lie side by side.
defineProps<{
  legend: string
  /** Groups the radio buttons; no two switches on a page may share it. */
  name: string
  choices: readonly { value: Value; label: string; lang?: string }[]
  chosen: Value
}>()
defineEmits<{ choose: [value: Value] }>()
</script>

<template>
  <fieldset class="choices">
    <legend class="visually-hidden">{{ legend }}</legend>
    <label v-for="{ value, label, lang } in choices" :key="value" class="choice" :lang="lang">
      <input
        type="radio"
        :name="name"
        class="visually-hidden"
        :checked="value === chosen"
        @change="$emit('choose', value)"
      />
      {{ label }}
    </label>
  </fieldset>
</template>

<style scoped>
.choices {
  display: flex;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
}

.choice {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  padding: 0 1rem;
  border-radius: 999px;
  font-size: 0.9375rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.choice:has(:checked) {
  background: #7df0d2;
  color: var(--color-ink);
}

.choice:has(:focus-visible) {
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 2px;
}

/* The choice is shown by a background, which forced colors remove. */
@media (forced-colors: active) {
  .choice:has(:checked) {
    outline: 3px solid Highlight;
    outline-offset: -3px;
  }
}
</style>
