// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../stores/game'
import AboutModal from './AboutModal.vue'
import DailyDealModal from './DailyDealModal.vue'
import HowToPlayModal from './HowToPlayModal.vue'
import SeedModal from './SeedModal.vue'
import SettingsModal from './SettingsModal.vue'
import StatisticsModal from './StatisticsModal.vue'

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

const MODALS = {
  Settings: SettingsModal,
  Statistics: StatisticsModal,
  Seed: SeedModal,
  'Daily Deal': DailyDealModal,
  'How to Play': HowToPlayModal,
  About: AboutModal,
}

function mountModal(name: keyof typeof MODALS) {
  return mount(MODALS[name] as typeof SettingsModal, { attachTo: document.body })
}

/** The close button and the title stay in place because they are outside the
 * one element that scrolls; everything else has to be inside it. */
function expectFixedHeader(wrapper: ReturnType<typeof mountModal>, hasFooter = false) {
  const card = wrapper.get('.modal-card')
  expect(card.classes()).toContain('modal-card--scroll')
  expect([...card.element.children].map((child) => child.classList[0])).toEqual([
    'icon-btn',
    'modal-header',
    'modal-body',
    ...(hasFooter ? ['modal-footer'] : []),
  ])
  expect(card.element.children[0]!.getAttribute('aria-label')).toBe('Close')
  expect(wrapper.findAll('.modal-header .modal-title')).toHaveLength(1)
}

describe('the dialogs opened from the menu', () => {
  it.each(Object.keys(MODALS) as (keyof typeof MODALS)[])('%s scrolls below its close button', (name) => {
    // Play has to be in sight on a small screen, too.
    expectFixedHeader(mountModal(name), name === 'Daily Deal')
  })

  it('keeps the button in the lists of Statistics', async () => {
    const wrapper = mountModal('Statistics')
    await wrapper.get('[data-list="played"]').trigger('click')
    expectFixedHeader(wrapper)
  })

  it('keeps the button when Seed asks before discarding a game', async () => {
    const wrapper = mountModal('Seed')
    useGameStore().clickStock()
    await wrapper.get('input').setValue('5')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.text()).toContain('Start a new game?')
    expectFixedHeader(wrapper)
  })

  it('keeps the button when Daily Deal asks before discarding a game', async () => {
    const wrapper = mountModal('Daily Deal')
    useGameStore().clickStock()
    await wrapper.get('.play').trigger('click')
    expect(wrapper.text()).toContain('Start a new game?')
    expectFixedHeader(wrapper)
  })

  // jsdom has no layout: this only makes sure that the classes above do it.
  it('scrolls the body, not the card', () => {
    const css = readFileSync('src/style.css', 'utf8')
    const rule = (selector: string) => css.split(`\n${selector} {`)[1]?.split('}')[0]
    expect(rule('.modal-card--scroll')).toContain('overflow: hidden')
    expect(rule('.modal-body')).toContain('overflow-y: auto')
  })
})
