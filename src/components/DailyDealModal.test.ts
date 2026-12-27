// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveWonDays } from '../persistence/dailyDealStorage'
import { useGameStore } from '../stores/game'
import DailyDealModal from './DailyDealModal.vue'

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 28, 12))
})

afterEach(() => vi.useRealTimers())

function mountModal(prepare?: (store: ReturnType<typeof useGameStore>) => void) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  prepare?.(store)
  const wrapper = mount(DailyDealModal, { attachTo: document.body, global: { plugins: [pinia] } })
  const button = (label: string) => wrapper.findAll('button').find((item) => item.text() === label)
  return { wrapper, store, button }
}

describe('DailyDealModal', () => {
  it('names the day and offers to play', async () => {
    const { wrapper, button } = mountModal()
    expect(wrapper.get('time').text()).toBe('Monday, December 28')
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-28')
    expect(wrapper.text()).toContain('Not cleared yet')
    await button('Play')!.trigger('click')
    expect(wrapper.emitted('play')).toHaveLength(1)
  })

  it('shows the streaks, in days', () => {
    saveWonDays(['2026-12-20', '2026-12-21', '2026-12-27'])
    const { wrapper } = mountModal()
    expect(wrapper.findAll('dd').map((value) => value.text())).toEqual(['1 day', '2 days'])
  })

  it('says when today is done, and lets the player go again', () => {
    saveWonDays(['2026-12-28'])
    const { wrapper, button } = mountModal()
    expect(wrapper.text()).toContain('Cleared today')
    expect(button('Play Again')).toBeDefined()
  })

  it("offers to continue today's game, without asking", async () => {
    const { wrapper, button } = mountModal((store) => {
      store.playDailyDeal()
      store.clickStock()
    })
    await button('Continue')!.trigger('click')
    expect(wrapper.emitted('play')).toHaveLength(1)
  })

  it('asks before giving up another game', async () => {
    const { wrapper, button } = mountModal((store) => {
      store.newGame(1)
      store.clickStock()
    })
    await button('Play')!.trigger('click')
    expect(wrapper.emitted('play')).toBeUndefined()
    expect(wrapper.text()).toContain('Your current progress will be lost.')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('close')).toBeUndefined()
    await button('Play')!.trigger('click')
    await button('YES')!.trigger('click')
    expect(wrapper.emitted('play')).toHaveLength(1)
  })

  it('emits close for the × button and for Escape', async () => {
    const { wrapper } = mountModal()
    await wrapper.vm.$nextTick()
    await wrapper.get('[aria-label="Close"]').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    expect(wrapper.emitted('close')).toHaveLength(2)
  })
})
