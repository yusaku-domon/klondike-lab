// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createCard } from '../domain/cards'
import PlayingCard from './PlayingCard.vue'

describe('PlayingCard', () => {
  describe('cardDesign: classic (default)', () => {
    it('shows the rank and suit together in the top edge, and the suit once more', () => {
      const wrapper = mount(PlayingCard, { props: { card: createCard('hearts', 7, true) } })

      const index = wrapper.get('.index')
      expect(index.text()).toBe('7')
      expect(index.find('[data-suit="hearts"]').exists()).toBe(true)
      expect(wrapper.findAll('[data-suit]').map((mark) => mark.attributes('data-suit'))).toEqual([
        'hearts',
        'hearts',
      ])
      expect(wrapper.find('img').exists()).toBe(false)
    })

    it('renders nothing inside a face-down card (the CSS back shows instead)', () => {
      const wrapper = mount(PlayingCard, { props: { card: createCard('spades', 5, false) } })

      expect(wrapper.find('.index').exists()).toBe(false)
      expect(wrapper.find('img').exists()).toBe(false)
      expect(wrapper.classes()).toContain('face-down')
    })
  })

  describe('cardDesign: simple', () => {
    const mountCard = (faceUp = true) =>
      mount(PlayingCard, { props: { card: createCard('spades', 10, faceUp), cardDesign: 'simple' } })

    it('shows the rank and suit together in the top edge, and the suit once more', () => {
      const wrapper = mountCard()

      expect(wrapper.findAll('.simple-face text').map((text) => text.text())).toEqual(['10', '♠', '♠'])
      expect(wrapper.find('.index').exists()).toBe(false)
      expect(wrapper.find('img').exists()).toBe(false)
    })

    it.each([
      ['hearts', '♥'],
      ['diamonds', '♦'],
      ['spades', '♠'],
      ['clubs', '♣'],
    ] as const)('has its own mark for %s', (suit, mark) => {
      const wrapper = mount(PlayingCard, { props: { card: createCard(suit, 1, true), cardDesign: 'simple' } })
      expect(wrapper.findAll('.simple-face text').map((text) => text.text())).toEqual(['A', mark, mark])
    })

    it('has the chosen back', () => {
      const wrapper = mountCard(false)

      expect(wrapper.find('.simple-face').exists()).toBe(false)
      expect(wrapper.classes()).toEqual(expect.arrayContaining(['face-down', 'back-dotted-lattice']))
    })
  })

  describe('cardBack', () => {
    it.each(['lattice', 'diamonds', 'dotted-lattice', 'chevrons'] as const)('draws the %s back on a face-down card', (cardBack) => {
      const wrapper = mount(PlayingCard, { props: { card: createCard('spades', 5, false), cardBack } })
      expect(wrapper.classes()).toContain(`back-${cardBack}`)
    })

    it('has the dotted lattice unless told otherwise', () => {
      const wrapper = mount(PlayingCard, { props: { card: createCard('spades', 5, false) } })
      expect(wrapper.classes()).toContain('back-dotted-lattice')
    })

    it('leaves a face-up card alone', () => {
      const wrapper = mount(PlayingCard, { props: { card: createCard('spades', 5, true), cardBack: 'diamonds' } })
      expect(wrapper.classes().some((name) => name.startsWith('back-'))).toBe(false)
    })
  })

  describe('an image that cannot be loaded', () => {
    const mountCard = () =>
      mount(PlayingCard, { props: { card: createCard('spades', 12, true), cardDesign: 'saulspatz' } })

    it('shows the classic face instead, so the card can still be told apart', async () => {
      const wrapper = mountCard()
      await wrapper.get('img').trigger('error')

      expect(wrapper.find('img').exists()).toBe(false)
      expect(wrapper.get('.index').text()).toBe('Q')
      expect(wrapper.find('.index [data-suit="spades"]').exists()).toBe(true)
      expect(wrapper.classes()).not.toContain('image-backed')
    })

    it('tries again once the card is turned over', async () => {
      const wrapper = mountCard()
      await wrapper.get('img').trigger('error')
      await wrapper.setProps({ card: createCard('spades', 12, false) })
      await wrapper.setProps({ card: createCard('spades', 12, true) })

      expect(wrapper.get('img').attributes('src')).toContain('spades-12.svg')
    })
  })

  describe('cardDesign: saulspatz', () => {
    it('renders the front image for a face-up card, with no classic markup', () => {
      const wrapper = mount(PlayingCard, {
        props: { card: createCard('diamonds', 10, true), cardDesign: 'saulspatz' },
      })

      expect(wrapper.find('.index').exists()).toBe(false)
      expect(wrapper.find('[data-suit]').exists()).toBe(false)
      expect(wrapper.get('img').attributes('src')).toBe(
        `${import.meta.env.BASE_URL}cards/saulspatz/diamonds-10.svg`,
      )
    })

    const backOf = (props: Partial<InstanceType<typeof PlayingCard>['$props']>) => {
      const wrapper = mount(PlayingCard, { props: { card: createCard('clubs', 3, false), ...props } })
      return { wrapper, back: wrapper.classes().filter((name) => name.startsWith('back-')) }
    }

    it.each(['blue-lattice', 'blue-rings', 'blue-stars'] as const)('has the %s back, with nothing to download', (spatzBack) => {
      const { wrapper, back } = backOf({ cardDesign: 'saulspatz', spatzBack, cardBack: 'chevrons' })

      expect(back).toEqual([`back-${spatzBack}`])
      expect(wrapper.classes()).toContain('image-backed')
      expect(wrapper.find('img').exists()).toBe(false)
    })

    it('has the blue lattice unless told otherwise', () => {
      expect(backOf({ cardDesign: 'saulspatz' }).back).toEqual(['back-blue-lattice'])
    })

    it.each(['classic', 'simple'] as const)('keeps its backs to itself: %s has its own', (cardDesign) => {
      const { wrapper, back } = backOf({ cardDesign, spatzBack: 'blue-stars', cardBack: 'chevrons' })

      expect(back).toEqual(['back-chevrons'])
      expect(wrapper.classes()).not.toContain('image-backed')
    })
  })

  describe('accessibility semantics stay consistent across designs', () => {
    it.each(['classic', 'simple', 'saulspatz'] as const)(
      'reports the same aria-label and data-testid under %s',
      (deck) => {
        const wrapper = mount(PlayingCard, {
          props: {
            card: createCard('hearts', 12, true),
            interactive: true,
            selected: true,
            cardDesign: deck,
          },
        })

        expect(wrapper.attributes('aria-label')).toBe('Q of Hearts, selected')
        expect(wrapper.attributes('data-testid')).toBe('card-hearts-12')
      },
    )
  })
})
