// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { randomWinnableSeed } from '../domain/winnableDeals'
import { BACKGROUNDS } from '../persistence/settingsStorage'
import { playSound } from '../soundPlayer'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import SettingsModal from './SettingsModal.vue'

vi.mock('../soundPlayer', () => ({ playSound: vi.fn() }))

function mountModal() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const settings = useSettingsStore()
  const wrapper = mount(SettingsModal, { global: { plugins: [pinia] } })
  return { wrapper, settings }
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('SettingsModal', () => {
  it('emits close when the × button is clicked', async () => {
    const { wrapper } = mountModal()

    await wrapper.get('[aria-label="Close"]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('toggles winnableDeals via its own checkbox', async () => {
    const { wrapper, settings } = mountModal()

    const row = wrapper.findAll('.setting-row').find((label) => label.text() === 'Winnable Deals')!
    expect(row.get<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(true)
    await row.get('input[type="checkbox"]').setValue(false)

    expect(settings.winnableDeals).toBe(false)
    expect(settings.moveNavigationEnabled).toBe(true)
  })

  describe('winnable deals, compared with the game on the board', () => {
    const NOTE = 'From the next New Game'
    const winnableRow = (wrapper: ReturnType<typeof mountModal>['wrapper']) =>
      wrapper.findAll('.setting-row').find((label) => label.text().startsWith('Winnable Deals'))!

    it('says when a switch starts, until a new game or a switch back', async () => {
      const { wrapper } = mountModal()
      const row = winnableRow(wrapper)
      const toggle = row.get('input[type="checkbox"]')
      expect(row.text()).toBe('Winnable Deals')

      await toggle.setValue(false)
      expect(row.text()).toContain(NOTE)
      await toggle.setValue(true)
      expect(row.text()).toBe('Winnable Deals')

      await toggle.setValue(false)
      useGameStore().newGame()
      await wrapper.vm.$nextTick()
      expect(row.text()).toBe('Winnable Deals')

      await toggle.setValue(true)
      expect(row.text()).toContain(NOTE)
      expect(wrapper.findAll('.setting-note')).toHaveLength(1)
    })

    it('goes by the list for as many cards as the game on the board draws', async () => {
      const { wrapper, settings } = mountModal()
      settings.setDrawThree(true)
      await wrapper.vm.$nextTick()
      // Still a winnable deal: only the other switch waits.
      expect(winnableRow(wrapper).text()).toBe('Winnable Deals')

      useGameStore().newGame()
      await wrapper.vm.$nextTick()
      expect(winnableRow(wrapper).text()).toBe('Winnable Deals')

      // Winnable when drawing one card, unknown when drawing three.
      useGameStore().newGame(randomWinnableSeed(1))
      await wrapper.vm.$nextTick()
      expect(winnableRow(wrapper).text()).toContain(NOTE)
    })

    it('takes a daily deal for a winnable one', async () => {
      const { wrapper } = mountModal()
      useGameStore().playDailyDeal()
      await wrapper.vm.$nextTick()
      expect(winnableRow(wrapper).text()).toBe('Winnable Deals')

      await winnableRow(wrapper).get('input[type="checkbox"]').setValue(false)
      expect(winnableRow(wrapper).text()).toContain(NOTE)
    })
  })

  it('toggles drawThree via its own checkbox, and says when it starts', async () => {
    const { wrapper, settings } = mountModal()
    const row = wrapper.findAll('.setting-row').find((label) => label.text().startsWith('Draw 3 Cards'))!
    expect(row.text()).toBe('Draw 3 Cards')
    expect(row.get<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(false)

    await row.get('input[type="checkbox"]').setValue(true)
    expect(settings.drawThree).toBe(true)
    expect(row.text()).toContain('From the next New Game')

    useGameStore().newGame()
    await wrapper.vm.$nextTick()
    expect(row.text()).toBe('Draw 3 Cards')

    await row.get('input[type="checkbox"]').setValue(false)
    expect(row.text()).toContain('From the next New Game')
  })

  it('toggles moveNavigationEnabled via its own checkbox', async () => {
    const { wrapper, settings } = mountModal()
    expect(settings.moveNavigationEnabled).toBe(true)

    const row = wrapper.findAll('.setting-row').find((label) => label.text() === 'Move Navigation')!
    await row.get('input[type="checkbox"]').setValue(false)

    expect(settings.moveNavigationEnabled).toBe(false)
    expect(settings.winnableDeals).toBe(true)
  })

  it('toggles oneTapMove via its own checkbox, off at first', async () => {
    const { wrapper, settings } = mountModal()

    const row = wrapper.findAll('.setting-row').find((label) => label.text() === 'One-Tap Move')!
    expect(row.get<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(false)
    await row.get('input[type="checkbox"]').setValue(true)

    expect(settings.oneTapMove).toBe(true)
    expect(settings.moveNavigationEnabled).toBe(true)
  })

  it('toggles hints via its own checkbox, on at first', async () => {
    const { wrapper, settings } = mountModal()

    const row = wrapper.findAll('.setting-row').find((label) => label.text() === 'Hints')!
    expect(row.get<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(true)
    await row.get('input[type="checkbox"]').setValue(false)

    expect(settings.hints).toBe(false)
    expect(settings.moveNavigationEnabled).toBe(true)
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

  describe('volume', () => {
    const slider = (wrapper: ReturnType<typeof mountModal>['wrapper']) => wrapper.find<HTMLInputElement>('input[type="range"]')

    it('is offered only while sound is on, and turning sound on stays silent', async () => {
      const { wrapper } = mountModal()
      expect(slider(wrapper).exists()).toBe(false)

      await wrapper.get('#sound-toggle').setValue(true)

      expect(slider(wrapper).attributes()).toMatchObject({ min: '10', max: '100', step: '10', 'aria-label': 'Sound volume' })
      expect(slider(wrapper).element.value).toBe('100')
      expect(playSound).not.toHaveBeenCalled()
    })

    it('follows the slider, and plays a card once it is let go', async () => {
      const { wrapper, settings } = mountModal()
      settings.setSoundEnabled(true)
      await wrapper.vm.$nextTick()

      slider(wrapper).element.value = '60'
      await slider(wrapper).trigger('input')
      slider(wrapper).element.value = '40'
      await slider(wrapper).trigger('input')
      expect(settings.soundVolume).toBe(40)
      expect(slider(wrapper).attributes('aria-valuetext')).toBe('40%')
      expect(playSound).not.toHaveBeenCalled()

      await slider(wrapper).trigger('change')
      expect(playSound).toHaveBeenCalledExactlyOnceWith('move', 0, 40)
    })
  })

  it('toggles keyboardShortcutsEnabled via its own checkbox', async () => {
    const { wrapper, settings } = mountModal()

    const row = wrapper.findAll('.setting-row').find((label) => label.text() === 'Keyboard Shortcuts')!
    await row.get('input[type="checkbox"]').setValue(false)

    expect(settings.keyboardShortcutsEnabled).toBe(false)
    expect(settings.moveNavigationEnabled).toBe(true)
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
        wrapper.findAll('.backs .playing-card').map((card) => card.classes().find((c) => c.startsWith('back-'))),
      ).toEqual(['back-lattice', 'back-diamonds', 'back-dotted-lattice', 'back-chevrons'])
    })

    it('changes cardBack when another one is picked', async () => {
      const { wrapper, settings } = mountModal()

      await backs(wrapper)[1]!.setValue()

      expect(settings.cardBack).toBe('diamonds')
      expect(backs(wrapper).map((radio) => radio.element.checked)).toEqual([false, true, false, false])
    })

    it('names each back right below its sample', () => {
      const { wrapper } = mountModal()
      expect(wrapper.findAll('.backs .option-name').map((name) => name.text())).toEqual([
        'Lattice',
        'Diamonds',
        'Dotted lattice',
        'Chevrons',
      ])
      // Said once there, not again beside the heading.
      expect(wrapper.find('.back-row .choice-name').exists()).toBe(false)
    })

    it('marks the chosen back with a check', async () => {
      const { wrapper } = mountModal()
      const marked = () =>
        wrapper.findAll('.backs .choice').map((back) => back.find('[data-icon="check"]').exists())
      expect(marked()).toEqual([false, false, true, false])

      await backs(wrapper)[0]!.setValue()

      expect(marked()).toEqual([true, false, false, false])
    })

    it('offers Saul Spatz its own backs, and remembers both choices', async () => {
      const { wrapper, settings } = mountModal()
      const samples = () =>
        wrapper.findAll('.backs .playing-card').map((card) => card.classes().filter((c) => /^(design|back)-/.test(c)).sort())
      const names = () => wrapper.findAll('.backs .option-name').map((name) => name.text())
      const checked = () => backs(wrapper).map((radio) => radio.element.checked)
      const marked = () =>
        wrapper.findAll('.backs .choice').map((back) => back.find('[data-icon="check"]').exists())
      await backs(wrapper)[3]!.setValue()

      settings.setCardDesign('saulspatz')
      await wrapper.vm.$nextTick()
      expect(names()).toEqual(['Lattice', 'Rings', 'Stars'])
      expect(backs(wrapper).map((radio) => radio.attributes('aria-label'))).toEqual(names())
      expect(samples()).toEqual([
        ['back-blue-lattice', 'design-saulspatz'],
        ['back-blue-rings', 'design-saulspatz'],
        ['back-blue-stars', 'design-saulspatz'],
      ])
      expect(checked()).toEqual([true, false, false])

      await backs(wrapper)[2]!.setValue()
      expect(settings.spatzBack).toBe('blue-stars')
      expect(settings.cardBack).toBe('chevrons')
      // The other samples show it as well.
      expect(wrapper.get('.preview .face-down').classes()).toContain('back-blue-stars')
      expect(wrapper.get('.designs .design-saulspatz.face-down').classes()).toContain('back-blue-stars')
      expect(checked()).toEqual([false, false, true])
      expect(marked()).toEqual([false, false, true])

      for (const design of ['classic', 'simple'] as const) {
        settings.setCardDesign(design)
        await wrapper.vm.$nextTick()
        expect(names()).toEqual(['Lattice', 'Diamonds', 'Dotted lattice', 'Chevrons'])
        expect(checked()).toEqual([false, false, false, true])
      }
    })
  })

  describe('background', () => {
    const backgrounds = (wrapper: ReturnType<typeof mountModal>['wrapper']) =>
      wrapper.findAll<HTMLInputElement>('input[type="radio"][name="background"]')

    it('shows each background, with the current one chosen', () => {
      const { wrapper } = mountModal()

      expect(backgrounds(wrapper).map((radio) => radio.attributes('aria-label'))).toEqual([
        'Aurora',
        'Green',
        'Navy',
        'Burgundy',
        'Charcoal',
      ])
      expect(backgrounds(wrapper).map((radio) => radio.element.checked)).toEqual([true, false, false, false, false])
      const samples = wrapper.findAll('.background-sample').map((sample) => sample.classes().at(-1))
      expect(samples).toEqual(BACKGROUNDS.map((name) => `background-${name}`))
    })

    it('changes, names and marks the one that is picked, and leaves the card back alone', async () => {
      const { wrapper, settings } = mountModal()

      await backgrounds(wrapper)[3]!.setValue()

      expect(settings.background).toBe('burgundy')
      expect(settings.cardBack).toBe('dotted-lattice')
      const row = wrapper.get('.background-row')
      expect(row.get('.choice-name').text()).toBe('Burgundy')
      expect(row.findAll('.choice').map((choice) => choice.find('[data-icon="check"]').exists())).toEqual([
        false,
        false,
        false,
        true,
        false,
      ])
    })

    it('is offered with every card design', async () => {
      const { wrapper, settings } = mountModal()
      settings.setCardDesign('saulspatz')
      await wrapper.vm.$nextTick()
      expect(backgrounds(wrapper)).toHaveLength(5)
    })
  })

  describe('card design', () => {
    const designs = (wrapper: ReturnType<typeof mountModal>['wrapper']) =>
      wrapper.findAll<HTMLInputElement>('input[type="radio"][name="card-design"]')
    /** What each card in there looks like: its design, and its back if that shows. */
    const looks = (wrapper: ReturnType<typeof mountModal>['wrapper'], selector: string) =>
      wrapper
        .findAll(`${selector} .playing-card`)
        .map((card) => card.classes().filter((name) => /^(design|back)-/.test(name)).sort().reverse().join(' '))

    it('shows a back and a face of every design, with the current one chosen', () => {
      const { wrapper } = mountModal()

      expect(designs(wrapper).map((radio) => radio.attributes('aria-label'))).toEqual([
        'Simple',
        'Classic',
        'Saul Spatz',
      ])
      expect(designs(wrapper).map((radio) => radio.element.checked)).toEqual([false, true, false])
      expect(looks(wrapper, '.designs')).toEqual([
        'design-simple back-dotted-lattice',
        'design-simple',
        'design-classic back-dotted-lattice',
        'design-classic',
        'design-saulspatz back-blue-lattice',
        'design-saulspatz',
      ])
      expect(wrapper.findAll('.designs img').map((image) => image.attributes('src')?.split('/').pop())).toEqual([
        'hearts-7.svg',
      ])
    })

    it('names each design right below its sample', () => {
      const { wrapper } = mountModal()
      expect(
        wrapper.findAll('.designs .option').map((design) => [
          design.get('input').attributes('aria-label'),
          design.get('.option-name').text(),
        ]),
      ).toEqual([
        ['Simple', 'Simple'],
        ['Classic', 'Classic'],
        ['Saul Spatz', 'Saul Spatz'],
      ])
      // Said once there, not again beside the heading.
      expect(wrapper.find('.design-row .choice-name').exists()).toBe(false)
    })

    it('changes and marks the one that is picked', async () => {
      const { wrapper, settings } = mountModal()
      await designs(wrapper)[2]!.setValue()

      expect(settings.cardDesign).toBe('saulspatz')
      expect(
        wrapper.findAll('.designs .choice').map((choice) => choice.find('[data-icon="check"]').exists()),
      ).toEqual([false, false, true])

      await designs(wrapper)[0]!.setValue()
      expect(settings.cardDesign).toBe('simple')
    })

    it('previews everything that is chosen together', async () => {
      const { wrapper, settings } = mountModal()
      expect(looks(wrapper, '.preview')).toEqual([
        'design-classic back-dotted-lattice',
        'design-classic',
        'design-classic',
      ])
      expect(wrapper.get('.preview').classes()).toContain('background-aurora')

      settings.setCardDesign('simple')
      settings.setCardBack('chevrons')
      settings.setBackground('green')
      await wrapper.vm.$nextTick()

      expect(looks(wrapper, '.preview')).toEqual(['design-simple back-chevrons', 'design-simple', 'design-simple'])
      expect(wrapper.get('.preview').classes()).toContain('background-green')
      expect(looks(wrapper, '.designs').slice(0, 3)).toEqual([
        'design-simple back-chevrons',
        'design-simple',
        'design-classic back-chevrons',
      ])
    })

    it('hides the samples from screen readers, which have the names', () => {
      const { wrapper } = mountModal()
      expect(wrapper.get('.preview').attributes('aria-hidden')).toBe('true')
      expect(wrapper.findAll('.pair').every((pair) => pair.attributes('aria-hidden') === 'true')).toBe(true)
    })
  })
})
