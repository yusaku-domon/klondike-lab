<script lang="ts">
// One set of outline icons for every control, so that a menu, a dock button
// and a dialog's close button all look like parts of the same app. Drawn on
// a 24x24 grid in the current text color; the label always comes from the
// button around it.
const ICONS = {
  menu: 'M4 7h16M4 12h16M4 17h10',
  check: 'm5 12.5 5 5L19 7.5',
  back: 'M19 12H5M11 6l-6 6 6 6',
  previous: 'm15 6-6 6 6 6',
  forward: 'm9 6 6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  pause: 'M9 5v14M15 5v14',
  play: 'M8 5v14l11-7z',
  hint: 'M9 17.5c0-2-3-3.2-3-7a6 6 0 0 1 12 0c0 3.8-3 5-3 7ZM10 21h4',
  auto: 'M13 2 4 14h7l-1 8 9-12h-7z',
  recycle: 'M20 12a8 8 0 1 1-2.6-5.9L20 8.5M20 3.5v5h-5',
  daily: 'M6 5.5h12a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2ZM4 10.5h16M8.5 3v4M15.5 3v4',
  trophy: 'M8 4h8v6a4 4 0 0 1-8 0ZM8 5.5H4.5c0 3 1.3 4.8 3.8 5M16 5.5h3.5c0 3-1.3 4.8-3.8 5M12 14v3.5M8.5 20.5c0-2 1.5-3 3.5-3s3.5 1 3.5 3Z',
  restart: 'M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 3.5v5h5',
  statistics: 'M5 20v-7M12 20V4M19 20V9',
  settings: 'M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8 13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  seed: 'M12 21v-9M12 12c0-4.5-3-7-8-7 0 5 3 7 8 7ZM12 15c0-3.5 2.5-6 8-6 0 4.5-3 6-8 6Z',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2.9-1.2 1.8M12 16.8v.01',
  about: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 11.5v5M12 7.8v.01',
  copy: 'M10 9h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM5 15H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h9a1 1 0 0 1 1 1v1',
} as const

export type IconName = keyof typeof ICONS
</script>

<script setup lang="ts">
defineProps<{ name: IconName }>()
</script>

<template>
  <svg class="app-icon" :data-icon="name" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path :d="ICONS[name]" />
  </svg>
</template>

<style scoped>
.app-icon {
  display: block;
  flex: none;
  width: 1.375rem;
  height: 1.375rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
