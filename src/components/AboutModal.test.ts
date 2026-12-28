// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import xcodeProject from '../../ios/App/App.xcodeproj/project.pbxproj?raw'
import packageLock from '../../package-lock.json?raw'
import packageJson from '../../package.json?raw'
import notices from '../../THIRD_PARTY_NOTICES.md?raw'
import { PRIVACY_POLICY_URL } from '../aboutText'
import pluginVueLicense from '../../node_modules/@vitejs/plugin-vue/LICENSE?raw'
import viteLicense from '../../node_modules/vite/LICENSE.md?raw'
import vitePwaLicense from '../../node_modules/vite-plugin-pwa/LICENSE?raw'
import { LICENSES } from '../licenses'
import { useSettingsStore } from '../stores/settings'
import AboutModal from './AboutModal.vue'

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => vi.restoreAllMocks())

const mountModal = () => mount(AboutModal, { attachTo: document.body })

describe('AboutModal', () => {
  it('says who holds the rights, what is kept, and whose work is used', () => {
    const wrapper = mountModal()
    expect(wrapper.text()).toContain('© 2026 Yusaku Domon')
    expect(wrapper.findAll('h3').map((heading) => heading.text())).toEqual(['Privacy', 'Licenses'])
  })

  it.each([
    ['en', 'Version'],
    ['ja', 'バージョン'],
  ] as const)('ends with the version, for reports of problems (%s)', (language, word) => {
    useSettingsStore().setGuideLanguage(language)
    const { version } = JSON.parse(packageJson)
    expect(version).toMatch(/^[1-9]\d*\.\d+\.\d+$/)
    expect(mountModal().get('.guide').element.lastElementChild!.textContent).toBe(`${word} ${version}`)
  })

  it('opens links beside the game, without telling the other site where from', () => {
    const links = mountModal().findAll('a')
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) {
      expect(link.attributes('href')).toMatch(/^https:\/\//)
      expect(link.attributes('target')).toBe('_blank')
      expect(link.attributes('rel')).toBe('noopener noreferrer')
    }
  })

  it('links to the privacy policy in its language, as the App Store wants it within reach', async () => {
    const wrapper = mountModal()
    const hrefs = () => wrapper.findAll('a').map((link) => link.attributes('href'))
    expect(hrefs()).toContain(`${PRIVACY_POLICY_URL}#en`)

    useSettingsStore().setGuideLanguage('ja')
    await wrapper.vm.$nextTick()
    expect(hrefs()).toContain(`${PRIVACY_POLICY_URL}#ja`)
  })

  it('shows each license in full, folded up at first', () => {
    const items = mountModal().findAll('details')
    expect(items).toHaveLength(LICENSES.length)
    items.forEach((item, index) => {
      expect(item.attributes('open')).toBeUndefined()
      expect(item.get('summary').text()).toContain(LICENSES[index]!.name)
      const { text } = LICENSES[index]!
      expect(item.findAll('.license-text').map((full) => full.text())).toEqual(text ? [text] : [])
      expect(item.findAll('p').length).toBeGreaterThan(0)
    })
  })

  it('focuses the text on open, so that the arrow keys scroll it', async () => {
    const wrapper = mountModal()
    await wrapper.vm.$nextTick()
    expect(document.activeElement).toBe(wrapper.get('.guide').element)
  })

  it('keeps Tab inside, from the last license back to the first control', async () => {
    const wrapper = mountModal()
    await wrapper.vm.$nextTick()
    const last = wrapper.findAll('summary').at(-1)!.element as HTMLElement
    const close = wrapper.get('[aria-label="Close"]').element as HTMLElement

    last.focus()
    last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(close)

    close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(last)
  })

  it('emits close for the × button and for Escape', async () => {
    const wrapper = mountModal()
    await wrapper.vm.$nextTick()
    await wrapper.get('[aria-label="Close"]').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    expect(wrapper.emitted('close')).toHaveLength(2)
  })
})

describe('AboutModal in Japanese', () => {
  const headingsOf = (wrapper: ReturnType<typeof mountModal>) => wrapper.findAll('h3').map((heading) => heading.text())

  it('is shown on a device set to Japanese', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ja-JP')
    const wrapper = mountModal()
    expect(wrapper.get('h2').text()).toBe('アプリについて')
    expect(headingsOf(wrapper)).toEqual(['プライバシー', 'ライセンス'])
    expect(wrapper.get('.guide').attributes('lang')).toBe('ja')
  })

  it('shares the language chosen in How to Play', async () => {
    const wrapper = mountModal()
    useSettingsStore().setGuideLanguage('ja')
    await wrapper.vm.$nextTick()
    expect(headingsOf(wrapper)[0]).toBe('プライバシー')

    await wrapper.findAll('input[type="radio"]')[0]!.setValue()
    expect(headingsOf(wrapper)[0]).toBe('Privacy')
    expect(useSettingsStore().guideLanguage).toBe('en')
  })

  it('makes the same points, with the same links and licenses, whose texts stay in English', async () => {
    const wrapper = mountModal()
    const shape = () => [
      wrapper.findAll('section').map((section) => [section.findAll('li').length, section.findAll('p').length]),
      wrapper.findAll('a').map((link) => link.attributes('href')!.replace(/#(en|ja)$/, '')),
      wrapper.findAll('.license-name').map((name) => name.text()),
      wrapper.findAll('.license-text').map((text) => [text.attributes('lang'), text.text()]),
    ]
    const english = shape()
    useSettingsStore().setGuideLanguage('ja')
    await wrapper.vm.$nextTick()
    expect(headingsOf(wrapper)[0]).toBe('プライバシー')
    expect(shape()).toEqual(english)
    expect(wrapper.get('.license-text').attributes('lang')).toBe('en')
  })
})

describe('the version', () => {
  it('is the same wherever it is written', () => {
    const { version } = JSON.parse(packageJson)
    const lock = JSON.parse(packageLock)
    expect([lock.version, lock.packages[''].version]).toEqual([version, version])
    // One for debugging, one for the release.
    const inXcode = [...xcodeProject.matchAll(/MARKETING_VERSION = (.+?);/g)].map((match) => match[1])
    expect(inXcode).toEqual([version, version])
  })
})

describe('LICENSES', () => {
  const names = LICENSES.map((license) => license.name)

  it('covers everything in THIRD_PARTY_NOTICES.md', () => {
    const headings = [...notices.matchAll(/^## (.+?)(?: \(.*\))?$/gm)].map((match) => match[1])
    expect(headings.length).toBeGreaterThan(0)
    expect(names).toEqual(expect.arrayContaining(headings))
  })

  it('covers the libraries built into the website', () => {
    // Capacitor is only in the app: see AboutModal.app.test.ts.
    const libraries = Object.keys(JSON.parse(packageJson).dependencies).filter((name) => !name.startsWith('@capacitor/'))
    expect(names).not.toContain('Capacitor')
    expect(names.map((name) => name.toLowerCase())).toEqual(expect.arrayContaining(libraries))
  })

  it('covers what the build tools add to the game, in the words of the installed versions', () => {
    const text = LICENSES.find(({ name }) => name === 'Vite and Vite PWA')!.text!
    const sameWords = (license: string) => license.replace(/\s+/g, ' ').trim()
    const vite = viteLicense.slice(viteLicense.indexOf('MIT License'), viteLicense.indexOf('\n# Licenses of bundled'))
    expect(vite).toContain('Vite contributors')
    for (const license of [vite, pluginVueLicense, vitePwaLicense]) {
      expect(sameWords(text)).toContain(sameWords(license))
    }
  })

  it('has the copyright notice and the terms of each license that asks for them', () => {
    for (const { name, license, text } of LICENSES) {
      if (license === 'MIT License') {
        expect(text, name).toMatch(/Copyright .*\d{4}/)
        expect(text, name).toContain('Permission is hereby granted, free of charge')
        expect(text, name).toContain('THE SOFTWARE IS PROVIDED "AS IS"')
      } else if (license === 'SIL Open Font License 1.1') {
        expect(text, name).toMatch(/^Copyright \d{4} The .* Project Authors/)
        expect(text, name).toContain('PERMISSION & CONDITIONS')
        expect(text, name).toContain('DISCLAIMER')
      } else {
        expect(['SVGCards', 'Casino Audio and Short music jingles']).toContain(name)
      }
    }
  })

  it('breaks lines only where a paragraph or an entry ends', () => {
    const mit = LICENSES.find((license) => license.name === 'Vue')!.text
    expect(mit).toContain('any person obtaining a copy of this software and associated documentation files')
    expect(mit).toContain('\n\nPermission is hereby granted')
  })
})
