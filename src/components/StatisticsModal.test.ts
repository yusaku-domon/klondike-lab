// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Statistics } from '../domain/statistics'
import { saveStatistics } from '../persistence/statisticsStorage'
import StatisticsModal from './StatisticsModal.vue'

function mountModal(statistics?: Statistics) {
  if (statistics) saveStatistics(statistics)
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(StatisticsModal, { global: { plugins: [pinia] } })
}

function shown(wrapper: ReturnType<typeof mountModal>) {
  return Object.fromEntries(
    wrapper.findAll('dl > div').map((row) => [row.get('dt').text(), row.get('dd').text()]),
  )
}

beforeEach(() => {
  localStorage.clear()
})

describe('StatisticsModal', () => {
  it('shows the saved results', () => {
    const wrapper = mountModal({
      wins: 5,
      losses: 7,
      currentStreak: 2,
      bestStreak: 3,
      bestSeconds: 4500,
      highScore: 640,
      fewestMoves: 121,
    })

    expect(shown(wrapper)).toEqual({
      Played: '12',
      'Win rate': '42%',
      Wins: '5',
      Losses: '7',
      'Current streak': '2',
      'Best streak': '3',
      'Best time': '1:15:00',
      'High score': '640',
      'Fewest moves': '121',
    })
  })

  it('shows a dash for what does not exist yet', () => {
    const wrapper = mountModal()

    expect(shown(wrapper)).toMatchObject({
      Played: '0',
      'Win rate': '–',
      'Best time': '–',
      'High score': '–',
      'Fewest moves': '–',
    })
  })

  it('says which games count toward the records', () => {
    expect(mountModal().text()).toContain('Best time, high score and fewest moves count only the first try at a deal.')
  })

  it('emits close when the × button is clicked', async () => {
    const wrapper = mountModal()
    await wrapper.get('[aria-label="Close"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
