// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import HowToPlayModal from './HowToPlayModal.vue'

enableAutoUnmount(afterEach)

function mountModal() {
  return mount(HowToPlayModal, { attachTo: document.body })
}

describe('HowToPlayModal', () => {
  it('covers the goal, the moves, the controls, the score and some tips', () => {
    const headings = mountModal().findAll('h3').map((heading) => heading.text())
    expect(headings).toEqual(['Goal', 'Columns', 'Deck', 'Controls', 'Score', 'Tips'])
  })

  it('lists the points the game really gives', () => {
    const points = mountModal()
      .findAll('.score-row')
      .map((row) => row.get('dd').text())
    expect(points).toEqual(['+10', '+5', '+5', '−15', '−100'])
  })

  it('keeps the example cards from being read out as if they were on the board', () => {
    const wrapper = mountModal()
    expect(wrapper.findAll('.example')).toHaveLength(2)
    for (const example of wrapper.findAll('.example')) {
      expect(example.attributes('aria-hidden')).toBe('true')
    }
    expect(wrapper.find('[data-testid^="card-"]').exists()).toBe(false)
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
})
