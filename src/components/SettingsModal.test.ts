// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSettingsStore } from '../stores/settings'
import SettingsModal from './SettingsModal.vue'

function mountModal() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const settings = useSettingsStore()
  const wrapper = mount(SettingsModal, { global: { plugins: [pinia] } })
  return { wrapper, settings }
}

beforeEach(() => {
  localStorage.clear()
})

describe('SettingsModal', () => {
  it('emits close when the × button is clicked', async () => {
    const { wrapper } = mountModal()

    await wrapper.get('[aria-label="Close"]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('toggles moveNavigationEnabled via the checkbox', async () => {
    const { wrapper, settings } = mountModal()
    expect(settings.moveNavigationEnabled).toBe(true)

    await wrapper.get('.setting-row input[type="checkbox"]').setValue(false)

    expect(settings.moveNavigationEnabled).toBe(false)
  })

  it('toggles deckOnRight via its own checkbox', async () => {
    const { wrapper, settings } = mountModal()
    expect(settings.deckOnRight).toBe(false)

    const row = wrapper.findAll('.setting-row').find((label) => label.text() === 'Deck on Right')!
    await row.get('input[type="checkbox"]').setValue(true)

    expect(settings.deckOnRight).toBe(true)
    expect(settings.moveNavigationEnabled).toBe(true)
  })

  it('toggles soundEnabled via its own checkbox', async () => {
    const { wrapper, settings } = mountModal()
    expect(settings.soundEnabled).toBe(false)

    const row = wrapper.findAll('.setting-row').find((label) => label.text() === 'Sound')!
    await row.get('input[type="checkbox"]').setValue(true)

    expect(settings.soundEnabled).toBe(true)
    expect(settings.deckOnRight).toBe(false)
  })

  describe('card back', () => {
    const backs = (wrapper: ReturnType<typeof mountModal>['wrapper']) =>
      wrapper.findAll<HTMLInputElement>('input[type="radio"][name="card-back"]')

    it('shows every back as a card, with the current one chosen', () => {
      const { wrapper } = mountModal()

      expect(backs(wrapper).map((radio) => radio.attributes('aria-label'))).toEqual([
        'Lattice',
        'Diamonds',
        'Dotted lattice',
        'Chevrons',
      ])
      expect(backs(wrapper).map((radio) => radio.element.checked)).toEqual([false, false, true, false])
      expect(
        wrapper.findAll('.playing-card').map((card) => card.classes().find((c) => c.startsWith('back-'))),
      ).toEqual(['back-lattice', 'back-diamonds', 'back-dotted-lattice', 'back-chevrons'])
    })

    it('changes cardBack when another one is picked', async () => {
      const { wrapper, settings } = mountModal()

      await backs(wrapper)[1]!.setValue()

      expect(settings.cardBack).toBe('diamonds')
      expect(backs(wrapper).map((radio) => radio.element.checked)).toEqual([false, true, false, false])
    })

    it('marks the chosen back with a check and shows its name', async () => {
      const { wrapper } = mountModal()
      const marked = () =>
        wrapper.findAll('.backs .choice').map((back) => back.find('[data-icon="check"]').exists())
      expect(marked()).toEqual([false, false, true, false])
      expect(wrapper.get('.back-row .choice-name').text()).toBe('Dotted lattice')

      await backs(wrapper)[0]!.setValue()

      expect(marked()).toEqual([true, false, false, false])
      expect(wrapper.get('.back-row .choice-name').text()).toBe('Lattice')
    })

    it('is offered for every design that has no back of its own', async () => {
      const { wrapper, settings } = mountModal()

      settings.setCardDesign('saulspatz')
      await wrapper.vm.$nextTick()
      expect(backs(wrapper)).toHaveLength(0)

      for (const design of ['classic', 'simple'] as const) {
        settings.setCardDesign(design)
        await wrapper.vm.$nextTick()
        expect(backs(wrapper)).toHaveLength(4)
      }
    })
  })

  describe('background', () => {
    const backgrounds = (wrapper: ReturnType<typeof mountModal>['wrapper']) =>
      wrapper.findAll<HTMLInputElement>('input[type="radio"][name="background"]')

    it('shows each background, with the current one chosen', () => {
      const { wrapper } = mountModal()

      expect(backgrounds(wrapper).map((radio) => radio.attributes('aria-label'))).toEqual(['Aurora', 'Green'])
      expect(backgrounds(wrapper).map((radio) => radio.element.checked)).toEqual([true, false])
      expect(wrapper.find('.background-aurora').exists()).toBe(true)
      expect(wrapper.find('.background-green').exists()).toBe(true)
    })

    it('changes, names and marks the one that is picked, and leaves the card back alone', async () => {
      const { wrapper, settings } = mountModal()

      await backgrounds(wrapper)[1]!.setValue()

      expect(settings.background).toBe('green')
      expect(settings.cardBack).toBe('dotted-lattice')
      const row = wrapper.get('.background-row')
      expect(row.get('.choice-name').text()).toBe('Green')
      expect(row.findAll('.choice').map((choice) => choice.find('[data-icon="check"]').exists())).toEqual([
        false,
        true,
      ])
    })

    it('is offered with every card design', async () => {
      const { wrapper, settings } = mountModal()
      settings.setCardDesign('saulspatz')
      await wrapper.vm.$nextTick()
      expect(backgrounds(wrapper)).toHaveLength(2)
    })
  })

  it('changes cardDesign via the select', async () => {
    const { wrapper, settings } = mountModal()

    const select = wrapper.get('.setting-row select')
    expect(select.findAll('option').map((option) => option.text())).toEqual(['Simple', 'Classic', 'Saul Spatz'])

    await select.setValue('saulspatz')
    expect(settings.cardDesign).toBe('saulspatz')

    await select.setValue('simple')
    expect(settings.cardDesign).toBe('simple')
  })
})
