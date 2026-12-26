// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGameStore } from '../stores/game'
import SaveErrorNotice from './SaveErrorNotice.vue'

function mountNotice() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  const wrapper = mount(SaveErrorNotice, { global: { plugins: [pinia] } })
  return { wrapper, store }
}

function breakStorage() {
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('quota exceeded')
  })
}

const MESSAGE = "Couldn't save your progress"

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe('SaveErrorNotice', () => {
  it('shows nothing while saving works, but keeps its live region mounted', async () => {
    const { wrapper, store } = mountNotice()
    store.clickStock()
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[role="status"]').text()).toBe('')
  })

  it('appears when a save fails', async () => {
    const { wrapper, store } = mountNotice()
    breakStorage()
    store.clickStock()
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[role="status"]').text()).toContain(MESSAGE)
  })

  it('disappears by itself once a later save succeeds', async () => {
    const { wrapper, store } = mountNotice()
    const broken = breakStorage()
    store.clickStock()
    await wrapper.vm.$nextTick()

    broken.mockRestore()
    store.clickStock()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).not.toContain(MESSAGE)
  })

  it('stays dismissed through repeated failures, but returns for a new failure after a recovery', async () => {
    const { wrapper, store } = mountNotice()
    const broken = breakStorage()
    store.clickStock()
    await wrapper.vm.$nextTick()

    await wrapper.get('button[aria-label="Dismiss"]').trigger('click')
    expect(wrapper.text()).not.toContain(MESSAGE)

    store.clickStock()
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain(MESSAGE)

    broken.mockRestore()
    store.clickStock()
    await wrapper.vm.$nextTick()

    breakStorage()
    store.clickStock()
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain(MESSAGE)
  })
})
