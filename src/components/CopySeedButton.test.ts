// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CopySeedButton from './CopySeedButton.vue'

const writeText = vi.fn<(text: string) => Promise<void>>()

beforeEach(() => {
  vi.useFakeTimers()
  writeText.mockReset().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const mountButton = () => mount(CopySeedButton, { props: { seed: 987654321, label: 'Copy seed 987654321' } })

async function press(wrapper: ReturnType<typeof mountButton>) {
  await wrapper.get('button').trigger('click')
  await flushPromises()
}

describe('CopySeedButton', () => {
  it('says nothing until it is pressed', () => {
    const wrapper = mountButton()
    expect(wrapper.get('button').attributes('aria-label')).toBe('Copy seed 987654321')
    // Already there: screen readers announce only changes inside it.
    expect(wrapper.get('[role="status"]').text()).toBe('')
    expect(wrapper.find('[data-icon="copy"]').exists()).toBe(true)
  })

  it('copies the seed and says so for two seconds', async () => {
    const wrapper = mountButton()
    await press(wrapper)

    expect(writeText).toHaveBeenCalledExactlyOnceWith('987654321')
    expect(wrapper.get('[role="status"]').text()).toBe('Copied')
    expect(wrapper.find('[data-icon="check"]').exists()).toBe(true)

    await vi.advanceTimersByTimeAsync(1900)
    expect(wrapper.get('[role="status"]').text()).toBe('Copied')
    await vi.advanceTimersByTimeAsync(200)
    expect(wrapper.get('[role="status"]').text()).toBe('')
    expect(wrapper.find('[data-icon="copy"]').exists()).toBe(true)
  })

  it('counts the two seconds from the last press', async () => {
    const wrapper = mountButton()
    await press(wrapper)
    await vi.advanceTimersByTimeAsync(1500)
    await press(wrapper)
    await vi.advanceTimersByTimeAsync(1500)
    expect(wrapper.get('[role="status"]').text()).toBe('Copied')
  })

  it('says that it failed instead of claiming a copy', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    const wrapper = mountButton()
    await press(wrapper)

    expect(wrapper.get('[role="status"]').text()).toBe("Couldn't copy")
    expect(wrapper.find('[data-icon="check"]').exists()).toBe(false)
  })

  it('says so as well where there is no clipboard at all', async () => {
    vi.stubGlobal('navigator', {})
    const wrapper = mountButton()
    await press(wrapper)
    expect(wrapper.get('[role="status"]').text()).toBe("Couldn't copy")
  })

  it('leaves no timer behind when it is closed', async () => {
    const wrapper = mountButton()
    await press(wrapper)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('starts no timer when it is closed before the copy is done', async () => {
    let finish = () => {}
    writeText.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const wrapper = mountButton()
    await wrapper.get('button').trigger('click')
    wrapper.unmount()
    finish()
    await flushPromises()
    expect(vi.getTimerCount()).toBe(0)
  })
})
