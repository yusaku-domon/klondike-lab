// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { storeCardImages } from '../cardImages'
import { useSettingsStore } from '../stores/settings'
import { useStoredCardImages } from './useStoredCardImages'

vi.mock('../cardImages', () => ({ storeCardImages: vi.fn(async () => true) }))

function mountUser() {
  return mount({ setup: () => useStoredCardImages(), template: '<div />' })
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.mocked(storeCardImages).mockClear()
})

describe('useStoredCardImages', () => {
  it('downloads nothing for players who never pick an image deck', () => {
    const wrapper = mountUser()
    window.dispatchEvent(new Event('online'))
    expect(storeCardImages).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('downloads nothing for Simple, which has no images', async () => {
    const wrapper = mountUser()
    useSettingsStore().setCardDesign('simple')
    await nextTick()
    window.dispatchEvent(new Event('online'))
    expect(storeCardImages).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('stores the deck as soon as it is picked', async () => {
    const wrapper = mountUser()
    useSettingsStore().setCardDesign('saulspatz')
    await nextTick()
    expect(storeCardImages).toHaveBeenCalledExactlyOnceWith('saulspatz')
    wrapper.unmount()
  })

  it('completes it on the next visit, and whenever the connection returns', () => {
    useSettingsStore().setCardDesign('saulspatz')
    const wrapper = mountUser()
    expect(storeCardImages).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new Event('online'))
    expect(storeCardImages).toHaveBeenCalledTimes(2)

    wrapper.unmount()
    window.dispatchEvent(new Event('online'))
    expect(storeCardImages).toHaveBeenCalledTimes(2)
  })
})
