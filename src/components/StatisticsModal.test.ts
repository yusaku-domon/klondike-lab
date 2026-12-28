// @vitest-environment jsdom
import { type DOMWrapper, enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createInitialGameState } from '../domain/deal'
import { addGame, EMPTY_GAME_HISTORY, type PlayedGame } from '../domain/gameHistory'
import { EMPTY_STATISTICS, type Statistics } from '../domain/statistics'
import { saveGame } from '../persistence/gameStorage'
import { saveGameHistory } from '../persistence/gameHistoryStorage'
import { DEFAULT_SETTINGS, saveSettings } from '../persistence/settingsStorage'
import { saveStatistics } from '../persistence/statisticsStorage'
import StatisticsModal from './StatisticsModal.vue'

enableAutoUnmount(afterEach)

function mountModal(statistics?: Statistics, attachTo?: HTMLElement) {
  if (statistics) saveStatistics(1, statistics)
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(StatisticsModal, { global: { plugins: [pinia] }, attachTo })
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

  describe('with three cards at a time', () => {
    const played = { ...EMPTY_STATISTICS, wins: 3, losses: 1 }
    const switchOf = (wrapper: ReturnType<typeof mountModal>) => wrapper.findAll<HTMLInputElement>('fieldset input')

    it('is not mentioned to those who have never turned it on', () => {
      expect(switchOf(mountModal(played))).toHaveLength(0)
    })

    it('shows the results of either kind, first of the one on the board', async () => {
      saveStatistics(3, { ...EMPTY_STATISTICS, losses: 7 })
      const wrapper = mountModal(played)
      expect(switchOf(wrapper).map((input) => input.element.checked)).toEqual([true, false])
      expect(shown(wrapper)).toMatchObject({ Played: '4', Wins: '3' })

      await switchOf(wrapper)[1]!.setValue()
      expect(shown(wrapper)).toMatchObject({ Played: '7', Wins: '0' })

      wrapper.unmount()
      saveGame(createInitialGameState(5, 3))
      const later = mountModal()
      expect(switchOf(later).map((input) => input.element.checked)).toEqual([false, true])
      expect(shown(later)).toMatchObject({ Played: '7' })
    })

    it('can be looked at as soon as the setting is on', () => {
      saveSettings({ ...DEFAULT_SETTINGS, drawThree: true })
      saveGame(createInitialGameState(5))
      expect(switchOf(mountModal())).toHaveLength(2)
    })

    it('opens the lists of the same kind, and comes back to it', async () => {
      const lost: PlayedGame = { result: 'lose', endedAt: 1, seed: 33, score: 5, seconds: 6, moves: 7 }
      saveGameHistory(3, addGame(EMPTY_GAME_HISTORY, lost, false))
      saveStatistics(3, { ...EMPTY_STATISTICS, losses: 1 })
      const wrapper = mountModal(played)
      await switchOf(wrapper)[1]!.setValue()
      await wrapper.get('[data-list="losses"]').trigger('click')
      expect(wrapper.findAll('li .seed').map((seed) => seed.text())).toEqual([expect.stringContaining('33')])
      expect(wrapper.text()).not.toContain('Older games')
      expect(switchOf(wrapper)).toHaveLength(0)

      await wrapper.get('[aria-label="Back"]').trigger('click')
      expect(shown(wrapper)).toMatchObject({ Losses: '1' })
      expect(switchOf(wrapper)[1]!.element.checked).toBe(true)
    })
  })

  describe('lists of games', () => {
    const day = (n: number) => new Date(2026, 11, n, 12).getTime()
    const games: PlayedGame[] = [
      { result: 'win', endedAt: day(20), seed: 11, score: 640, seconds: 272, moves: 121 },
      { result: 'lose', endedAt: day(21), seed: 12, score: 35, seconds: 61, moves: 14 },
      { result: 'win', endedAt: day(22), seed: 13, score: 700, seconds: 3700, moves: 140 },
    ]
    const statistics: Statistics = {
      ...EMPTY_STATISTICS,
      wins: 2,
      losses: 1,
      bestSeconds: 272,
      highScore: 700,
      fewestMoves: 121,
    }

    async function open(label: string, totals = statistics, history = games) {
      saveGameHistory(1, history.reduce((before, game) => addGame(before, game, false), EMPTY_GAME_HISTORY))
      const wrapper = mountModal(totals, document.body)
      await wrapper.vm.$nextTick()
      const button = wrapper.findAll('dt button').find((candidate) => candidate.text() === label)!
      await button.trigger('click')
      await wrapper.vm.$nextTick()
      return wrapper
    }
    const rows = (wrapper: ReturnType<typeof mountModal>) =>
      wrapper.findAll('li').map((row) => row.get('.headline').text())
    const details = (row: Pick<DOMWrapper<Element>, 'findAll'>) => row.findAll('.details span').map((detail) => detail.text())
    const seeds = (wrapper: ReturnType<typeof mountModal>) => wrapper.findAll('li .seed').map((seed) => seed.text())

    it('opens from the six results that single games make up', () => {
      const wrapper = mountModal()
      expect(wrapper.findAll('dt button').map((button) => button.text())).toEqual([
        'Played',
        'Wins',
        'Losses',
        'Best time',
        'High score',
        'Fewest moves',
      ])
    })

    it.each([
      ['Played', 'Last 10 Games', ['Win', 'Lose', 'Win'], ['Seed 13', 'Seed 12', 'Seed 11']],
      ['Wins', 'Last 10 Wins', ['Win', 'Win'], ['Seed 13', 'Seed 11']],
      ['Losses', 'Last 10 Losses', ['Lose'], ['Seed 12']],
      ['Best time', 'Best Times', ['4:32', '1:01:40'], ['Seed 11', 'Seed 13']],
      ['High score', 'High Scores', ['700', '640'], ['Seed 13', 'Seed 11']],
      ['Fewest moves', 'Fewest Moves', ['121', '140'], ['Seed 11', 'Seed 13']],
    ])('%s lists its games', async (label, title, headlines, expectedSeeds) => {
      const wrapper = await open(label)
      expect(wrapper.get('h2').text()).toBe(title)
      expect(rows(wrapper)).toEqual(headlines)
      expect(seeds(wrapper)).toEqual(expectedSeeds)
    })

    it('shows when and how each game ended, and offers its seed', async () => {
      const wrapper = await open('Losses')
      const row = wrapper.get('li')
      expect(row.get('time').text()).toBe('Dec 21, 2026')
      expect(details(row)).toEqual(['Score 35', 'Time 1:01', 'Moves 14'])
      expect(row.find('[aria-label="Copy seed 12"]').exists()).toBe(true)
    })

    it.each([
      ['Best time', ['Score 640', 'Moves 121']],
      ['High score', ['Time 1:01:40', 'Moves 140']],
      ['Fewest moves', ['Score 640', 'Time 4:32']],
    ])('does not repeat under the headline what %s is ranked by', async (label, expected) => {
      const wrapper = await open(label)
      expect(details(wrapper.get('li'))).toEqual(expected)
    })

    it('shows a record from before the lists without the details it never had', async () => {
      const wrapper = await open('Best time', { ...statistics, bestSeconds: 200 })
      expect(rows(wrapper)).toEqual(['3:20', '4:32', '1:01:40'])
      const row = wrapper.findAll('li')[0]!
      expect(row.text()).toContain('Earlier record')
      expect(row.find('button').exists()).toBe(false)
    })

    it('explains why games are missing, and an empty list', async () => {
      const older = await open('Wins', { ...statistics, wins: 8 })
      expect(older.text()).toContain('Older games were not kept.')
      const complete = await open('Wins')
      expect(complete.text()).not.toContain('Older games were not kept.')
      const none = await open('Losses', EMPTY_STATISTICS, [])
      expect(none.text()).toContain('No games yet.')
    })

    it('goes back with the button or Escape, to the result it came from', async () => {
      const wrapper = await open('Wins')
      const focused = () => document.activeElement?.textContent?.trim()
      expect(wrapper.element.contains(document.activeElement)).toBe(true)

      await wrapper.get('[aria-label="Back"]').trigger('click')
      await wrapper.vm.$nextTick()
      expect(wrapper.get('h2').text()).toBe('Statistics')
      expect(focused()).toBe('Wins')

      await wrapper.findAll('dt button')[2]!.trigger('click')
      await wrapper.vm.$nextTick()
      const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      escape()
      await wrapper.vm.$nextTick()
      await wrapper.vm.$nextTick()
      expect(focused()).toBe('Losses')
      expect(wrapper.emitted('close')).toBeUndefined()
      escape()
      expect(wrapper.emitted('close')).toHaveLength(1)
    })
  })

  it('emits close when the × button is clicked', async () => {
    const wrapper = mountModal()
    await wrapper.get('[aria-label="Close"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
