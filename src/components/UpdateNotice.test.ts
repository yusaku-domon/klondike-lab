// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useGameStore } from '../stores/game'
import UpdateNotice from './UpdateNotice.vue'

const needRefresh = ref(false)
const updateServiceWorker = vi.fn()
vi.mock('virtual:pwa-register/vue', () => ({
  useRegisterSW: () => ({ needRefresh, offlineReady: ref(false), updateServiceWorker }),
}))

const MESSAGE = 'A new version is available'

/** What the browser says about the service worker: whether it serves this
 * page, and the new version waiting to replace it, if any. */
function stubServiceWorker(isServingPage: boolean, waiting: EventTarget | null = new EventTarget()) {
  const serviceWorker = {
    controller: isServingPage ? {} : null,
    getRegistration: async () => ({ waiting }),
  }
  Object.defineProperty(navigator, 'serviceWorker', { value: serviceWorker, configurable: true })
}

const reload = vi.fn()

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  stubServiceWorker(true)
  vi.stubGlobal('location', { reload })
  reload.mockClear()
  needRefresh.value = false
  updateServiceWorker.mockClear()
})
enableAutoUnmount(afterEach)
afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('UpdateNotice', () => {
  it('shows nothing until there is a new version, but keeps its live region mounted', () => {
    const wrapper = mount(UpdateNotice)
    expect(wrapper.get('[role="status"]').text()).toBe('')
  })

  it('offers a new version without asking through a blocking dialog or updating by itself', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const wrapper = mount(UpdateNotice)
    needRefresh.value = true
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[role="status"]').text()).toContain(MESSAGE)
    expect(confirm).not.toHaveBeenCalled()
    expect(updateServiceWorker).not.toHaveBeenCalled()
    confirm.mockRestore()
  })

  it('updates when the player chooses to', async () => {
    const wrapper = mount(UpdateNotice)
    needRefresh.value = true
    await wrapper.vm.$nextTick()

    await wrapper.get('.notice-action').trigger('click')
    await flushPromises()

    expect(wrapper.get('.notice-action').text()).toBe('Update')
    expect(updateServiceWorker).toHaveBeenCalledOnce()
  })

  // As in a tab still open from the very first visit: it was loaded before
  // there was a service worker, so replacing that doesn't reload the page.
  describe('in a page the service worker does not serve', () => {
    async function update() {
      const wrapper = mount(UpdateNotice)
      needRefresh.value = true
      await wrapper.vm.$nextTick()
      await wrapper.get('.notice-action').trigger('click')
      await flushPromises()
    }

    it('reloads by itself, but only once the new version is in charge', async () => {
      const waiting = Object.assign(new EventTarget(), { state: 'installed' })
      stubServiceWorker(false, waiting)
      await update()
      expect(updateServiceWorker).toHaveBeenCalledOnce()

      waiting.state = 'activating'
      waiting.dispatchEvent(new Event('statechange'))
      expect(reload).not.toHaveBeenCalled()

      waiting.state = 'activated'
      waiting.dispatchEvent(new Event('statechange'))
      expect(reload).toHaveBeenCalledOnce()
    })

    it('reloads right away if another tab has already updated', async () => {
      stubServiceWorker(false, null)
      await update()
      expect(reload).toHaveBeenCalledOnce()
    })
  })

  it('does not promise to keep a game that could not be saved', async () => {
    const wrapper = mount(UpdateNotice)
    needRefresh.value = true
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('available. Updating keeps your game')

    useGameStore().saveFailed = true
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain(MESSAGE)
    expect(wrapper.text()).not.toContain('Updating keeps your game')
  })

  it('can be dismissed, which does not update', async () => {
    const wrapper = mount(UpdateNotice)
    needRefresh.value = true
    await wrapper.vm.$nextTick()

    await wrapper.get('[aria-label="Dismiss"]').trigger('click')

    expect(wrapper.text()).not.toContain(MESSAGE)
    expect(updateServiceWorker).not.toHaveBeenCalled()
  })
})
