// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LICENSES } from '../licenses'
import { useSettingsStore } from '../stores/settings'
import AboutModal from './AboutModal.vue'

vi.mock('../platform', () => ({ IS_APP: true }))

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

describe('AboutModal in the app', () => {
  it.each([
    ['en', /this browser|GitHub Pages|IP address/, 'Deleting the app'],
    ['ja', /ブラウザ|GitHub Pages|IPアドレス/, 'アプリを削除'],
  ] as const)('says what is true there, not on the website (%s)', (language, website, app) => {
    useSettingsStore().setGuideLanguage(language)
    const text = mount(AboutModal, { attachTo: document.body }).get('.guide').text()
    expect(text).not.toMatch(website)
    expect(text).toContain(app)
  })

  it('names the libraries of the app instead of those of the website', () => {
    const names = LICENSES.map(({ name }) => name)
    expect(names).toContain('Capacitor')
    expect(names).not.toContain('Workbox')
    expect(LICENSES.find(({ name }) => name === 'Capacitor')!.text).toContain('Permission is hereby granted')
  })
})
