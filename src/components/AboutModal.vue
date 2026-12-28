<script setup lang="ts">
import { computed } from 'vue'
import { version } from '../../package.json'
import { ABOUT_TEXT, PRIVACY_POLICY_URL } from '../aboutText'
import { useGuideLanguage } from '../composables/useGuideLanguage'
import { LICENSES } from '../licenses'
import { IS_APP } from '../platform'
import AppIcon from './AppIcon.vue'
import GuideDialog from './GuideDialog.vue'

const emit = defineEmits<{ close: [] }>()

const language = useGuideLanguage()
const text = computed(() => ABOUT_TEXT[language.value])

const links = computed(() => [
  ...(IS_APP
    ? []
    : [
        {
          ...text.value.privacy.hosting,
          href: 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement',
        },
      ]),
  { ...text.value.privacy.policy, href: `${PRIVACY_POLICY_URL}#${language.value}` },
  { ...text.value.privacy.contact, href: 'https://github.com/yusaku-domon/klondike-lab/issues' },
])

const licenses = computed(() =>
  LICENSES.map(({ name, use, license, note, text }) => ({
    name,
    use: use[language.value],
    license: typeof license === 'string' ? license : license[language.value],
    note: note?.[language.value],
    text,
  })),
)
</script>

<template>
  <GuideDialog label="About" :title="text.title" @close="emit('close')">
    <section>
      <p class="name">Klondike Lab</p>
      <p>© 2026 Yusaku Domon. All rights reserved.</p>
    </section>

    <section>
      <h3>{{ text.privacy.heading }}</h3>
      <ul>
        <li>{{ text.privacy.collects }}</li>
        <li>{{ IS_APP ? text.privacy.keepsInApp : text.privacy.keeps }}</li>
        <li v-for="{ before, link, after, href } in links" :key="href">
          {{ before }}<a :href="href" target="_blank" rel="noopener noreferrer">{{ link }}</a>{{ after }}
        </li>
      </ul>
    </section>

    <section>
      <h3>{{ text.licenses.heading }}</h3>
      <p>{{ text.licenses.intro }}</p>
      <details v-for="item in licenses" :key="item.name" class="license">
        <summary>
          <span class="license-title">
            <span class="license-name">{{ item.name }}</span>
            <span class="license-use">{{ item.use }} · {{ item.license }}</span>
          </span>
          <AppIcon name="forward" />
        </summary>
        <p v-if="item.note" class="license-note">{{ item.note }}</p>
        <p v-if="item.text" class="license-text" lang="en">{{ item.text }}</p>
      </details>
    </section>

    <p class="version">{{ text.version }} {{ version }}</p>
  </GuideDialog>
</template>

<style scoped>
.name {
  font-size: 1.0625rem;
  font-weight: 700;
}

a {
  color: inherit;
  font-weight: 600;
  text-underline-offset: 0.15em;
}

a:focus-visible,
summary:focus-visible {
  border-radius: 0.25rem;
  outline: 2px solid var(--color-text-on-dark);
  outline-offset: 2px;
}

.license {
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

section > p + .license {
  margin-top: 0.5rem;
}

summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 2.75rem;
  padding: 0.375rem 0;
  list-style: none;
  cursor: pointer;
}

/* Safari's own triangle. */
summary::-webkit-details-marker {
  display: none;
}

.license[open] .app-icon {
  transform: rotate(90deg);
}

.license-title {
  display: flex;
  flex-direction: column;
  line-height: 1.35;
}

.license-name {
  font-weight: 600;
}

.license-use {
  font-size: 0.875rem;
  opacity: 0.85;
}

.license-note,
.license-text {
  padding: 0.375rem 0 1rem;
  font-size: 0.875rem;
}

.license-text {
  line-height: 1.5;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.version {
  margin-top: 1.5rem;
  font-size: 0.875rem;
  opacity: 0.85;
}
</style>
