// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shortcutFor } from '../keyboardShortcuts'
import { useSettingsStore } from '../stores/settings'
import HowToPlayModal from './HowToPlayModal.vue'

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => vi.restoreAllMocks())

function mountModal() {
  return mount(HowToPlayModal, { attachTo: document.body })
}

const languages = (wrapper: ReturnType<typeof mountModal>) =>
  wrapper.findAll<HTMLInputElement>('input[type="radio"][name="guide-language"]')
const headingsOf = (wrapper: ReturnType<typeof mountModal>) => wrapper.findAll('h3').map((heading) => heading.text())

describe('HowToPlayModal', () => {
  it('covers the goal, the moves, the controls, the score and some tips', () => {
    const headings = mountModal().findAll('h3').map((heading) => heading.text())
    expect(headings).toEqual(['Goal', 'Columns', 'Deck', 'Controls', 'Keyboard', 'Score', 'Tips'])
  })

  it('lists the points the game really gives', () => {
    const points = mountModal()
      .findAll('.score-row')
      .map((row) => row.get('dd').text())
    expect(points).toEqual(['+10', '+5', '+5', '−15', '−100', '−20'])
  })

  it('lists the keys that really work', () => {
    const keys = mountModal()
      .findAll('.key-row')
      .map((row) => row.get('kbd').text())
    expect(keys).toEqual(['Z', 'Y', 'D', 'P', 'H', 'A', 'Esc'])
    const shortcuts = keys.map((key) =>
      shortcutFor({
        key: key === 'Esc' ? 'Escape' : key.toLowerCase(),
        code: '',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
      }),
    )
    expect(shortcuts).toEqual(['undo', 'redo', 'draw', 'pause', 'hint', 'auto', 'deselect'])
  })

  it('keeps the example cards from being read out as if they were on the board', () => {
    const wrapper = mountModal()
    expect(wrapper.findAll('.example')).toHaveLength(2)
    for (const example of wrapper.findAll('.example')) {
      expect(example.attributes('aria-hidden')).toBe('true')
    }
    expect(wrapper.find('[data-testid^="card-"]').exists()).toBe(false)
  })

  it('offers the practice before anything else', async () => {
    const wrapper = mountModal()
    const start = wrapper.get('.guide button')
    expect(start.text()).toBe('Start Practice')
    expect(start.element.compareDocumentPosition(wrapper.get('h3').element)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    await start.trigger('click')
    expect(wrapper.emitted('practice')).toHaveLength(1)
  })

  it('focuses the text on open, so that the arrow keys scroll it', async () => {
    const wrapper = mountModal()
    await wrapper.vm.$nextTick()
    expect(document.activeElement).toBe(wrapper.get('.guide').element)
  })

  it('emits close for the × button and for Escape', async () => {
    const wrapper = mountModal()
    await wrapper.get('[aria-label="Close"]').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  describe('language', () => {
    it('is English unless the device is set to Japanese', () => {
      const wrapper = mountModal()
      expect(languages(wrapper).map((radio) => radio.element.checked)).toEqual([true, false])
      expect(wrapper.get('.guide').attributes('lang')).toBe('en')
    })

    it.each(['ja', 'ja-JP'])('is Japanese on a device set to %s', (language) => {
      vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
      const wrapper = mountModal()
      expect(languages(wrapper).map((radio) => radio.element.checked)).toEqual([false, true])
      expect(wrapper.get('.guide').attributes('lang')).toBe('ja')
      expect(wrapper.get('h2').text()).toBe('遊び方')
      expect(headingsOf(wrapper)).toEqual(['目標', '場札', '山札', '操作', 'キーボード', '得点', 'コツ'])
    })

    it('switches at once, and the choice outweighs the device from then on', async () => {
      const wrapper = mountModal()
      await languages(wrapper)[1]!.setValue()
      expect(headingsOf(wrapper)[0]).toBe('目標')
      expect(useSettingsStore().guideLanguage).toBe('ja')
      wrapper.unmount()

      const reopened = mountModal()
      expect(headingsOf(reopened)[0]).toBe('目標')
      await languages(reopened)[0]!.setValue()
      reopened.unmount()

      vi.spyOn(navigator, 'language', 'get').mockReturnValue('ja')
      expect(headingsOf(mountModal())[0]).toBe('Goal')
    })

    it('says the same in both: as many points, and the same scores', async () => {
      const wrapper = mountModal()
      const shape = () => [
        wrapper.findAll('section').map((section) => [section.findAll('li').length, section.findAll('p').length]),
        wrapper.findAll('.score-row dd, .key-row dd').map((detail) => detail.text()),
      ]
      const english = shape()
      await languages(wrapper)[1]!.setValue()
      expect(shape()).toEqual(english)
    })
  })
})
