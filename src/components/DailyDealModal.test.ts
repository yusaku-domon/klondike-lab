// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { daysOfMonth } from '../domain/dailyDeal'
import { LATE_DAILY_DEAL_STORAGE_KEY, saveWonDays } from '../persistence/dailyDealStorage'
import { useGameStore } from '../stores/game'
import DailyDealModal from './DailyDealModal.vue'

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 28, 12))
})

afterEach(() => vi.useRealTimers())

function mountModal(prepare?: (store: ReturnType<typeof useGameStore>) => void) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useGameStore()
  prepare?.(store)
  const wrapper = mount(DailyDealModal, { attachTo: document.body, global: { plugins: [pinia] } })
  const button = (label: string) => wrapper.findAll('button').find((item) => item.text() === label)
  const day = (date: string) => wrapper.get(`[data-day="${date}"]`)
  const month = () => wrapper.get('.month-name').text()
  return { wrapper, store, button, day, month }
}

describe('DailyDealModal', () => {
  it('names the day and offers to play', async () => {
    const { wrapper, button } = mountModal()
    expect(wrapper.get('time').text()).toBe('Monday, December 28')
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-28')
    expect(wrapper.text()).toContain('Not cleared yet')
    await button('Play')!.trigger('click')
    expect(wrapper.emitted('play')).toEqual([['2026-12-28']])
  })

  it('shows the streaks, in days', () => {
    saveWonDays(['2026-12-20', '2026-12-21', '2026-12-27'])
    const { wrapper } = mountModal()
    expect(wrapper.findAll('dd').map((value) => value.text())).toEqual(['1 day', '2 days'])
  })

  it('says when today is done, and lets the player go again', () => {
    saveWonDays(['2026-12-28'])
    const { wrapper, button } = mountModal()
    expect(wrapper.text()).toContain('Cleared today')
    expect(button('Play Again')).toBeDefined()
  })

  it("offers to continue today's game, without asking", async () => {
    const { wrapper, button } = mountModal((store) => {
      store.playDailyDeal()
      store.clickStock()
    })
    await button('Continue')!.trigger('click')
    expect(wrapper.emitted('play')).toHaveLength(1)
  })

  it('asks before giving up another game', async () => {
    const { wrapper, button } = mountModal((store) => {
      store.newGame(1)
      store.clickStock()
    })
    await button('Play')!.trigger('click')
    expect(wrapper.emitted('play')).toBeUndefined()
    expect(wrapper.text()).toContain('Your current progress will be lost.')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('close')).toBeUndefined()
    await button('Play')!.trigger('click')
    await button('YES')!.trigger('click')
    expect(wrapper.emitted('play')).toHaveLength(1)
  })

  it('emits close for the × button and for Escape', async () => {
    const { wrapper } = mountModal()
    await wrapper.vm.$nextTick()
    await wrapper.get('[aria-label="Close"]').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    expect(wrapper.emitted('close')).toHaveLength(2)
  })
})

describe('the calendar in DailyDealModal', () => {
  const setDay = (year: number, month: number, day: number) => vi.setSystemTime(new Date(year, month - 1, day, 12))
  const press = (key: string) =>
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

  it('shows this month, each day below its weekday, with today chosen', () => {
    const { wrapper, day, month } = mountModal()
    expect(month()).toBe('December 2026')
    expect(wrapper.findAll('[data-day]').map((item) => item.text())).toEqual(daysOfMonth('2026-12').map((_, i) => `${i + 1}`))
    expect((day('2026-12-01').element as HTMLElement).style.gridColumnStart).toBe('3') // a Tuesday
    expect(day('2026-12-28').attributes()).toMatchObject({ 'aria-pressed': 'true', 'aria-current': 'date' })
    expect(wrapper.findAll('[aria-pressed="true"]')).toHaveLength(1)
  })

  it('tells days won in time from days won later', () => {
    saveWonDays(['2026-12-27'])
    saveWonDays(['2026-12-14', '2026-12-27'], LATE_DAILY_DEAL_STORAGE_KEY)
    const { day } = mountModal()
    expect(day('2026-12-27').attributes('aria-label')).toBe('December 27, cleared on the day')
    expect(day('2026-12-27').classes()).toContain('day--won')
    expect(day('2026-12-27').classes()).not.toContain('day--late')
    expect(day('2026-12-14').attributes('aria-label')).toBe('December 14, cleared later')
    expect(day('2026-12-14').classes()).toContain('day--late')
    expect(day('2026-12-13').attributes('aria-label')).toBe('December 13')
    expect(day('2026-12-28').attributes('aria-label')).toBe('December 28')
  })

  it('only chooses a day at first; Play starts it', async () => {
    const { wrapper, day, button } = mountModal()
    await day('2026-12-14').trigger('click')
    expect(wrapper.emitted('play')).toBeUndefined()
    expect(wrapper.get('time').text()).toBe('Monday, December 14')
    expect(day('2026-12-14').attributes('aria-pressed')).toBe('true')
    expect(day('2026-12-28').attributes('aria-pressed')).toBe('false')
    await button('Play')!.trigger('click')
    expect(wrapper.emitted('play')).toEqual([['2026-12-14']])
  })

  it('names the state of the chosen day', async () => {
    saveWonDays(['2026-12-27'])
    saveWonDays(['2026-12-14'], LATE_DAILY_DEAL_STORAGE_KEY)
    const { wrapper, day, button } = mountModal()
    const status = async (date: string) => {
      await day(date).trigger('click')
      return [wrapper.get('.status').text(), button('Play Again') !== undefined]
    }
    expect(await status('2026-12-27')).toEqual(['Cleared', true])
    expect(await status('2026-12-14')).toEqual(['Cleared later', true])
    expect(await status('2026-12-13')).toEqual(['Not cleared yet', false])
  })

  it('does not offer days to come', () => {
    const { day } = mountModal()
    expect(day('2026-12-29').attributes('disabled')).toBeDefined()
    expect(day('2026-12-01').attributes('disabled')).toBeUndefined()
  })

  it('goes back to the first month and no further than this one', async () => {
    setDay(2027, 2, 3)
    const { wrapper, month, day } = mountModal()
    const previous = wrapper.get('[aria-label="Previous month"]')
    const next = wrapper.get('[aria-label="Next month"]')
    expect(next.attributes('disabled')).toBeDefined()
    await previous.trigger('click')
    expect(month()).toBe('January 2027')
    expect(day('2027-01-01').attributes('disabled')).toBeUndefined()
    await previous.trigger('click')
    expect(month()).toBe('December 2026')
    expect(previous.attributes('disabled')).toBeDefined()
    await next.trigger('click')
    expect(month()).toBe('January 2027')
    expect(wrapper.get('time').text()).toBe('Wednesday, February 3')
  })

  it('copes with a clock that is set before the first day', () => {
    setDay(2020, 5, 5)
    const { wrapper, month, day } = mountModal()
    expect(month()).toBe('May 2020')
    expect(day('2020-05-05').attributes('disabled')).toBeUndefined()
    expect(day('2020-05-04').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[aria-label="Previous month"]').attributes('disabled')).toBeDefined()
  })

  it('puts a trophy on a complete month, and nothing on any other', async () => {
    setDay(2027, 1, 5)
    saveWonDays(daysOfMonth('2026-12').slice(26))
    saveWonDays(daysOfMonth('2026-12').slice(0, 26), LATE_DAILY_DEAL_STORAGE_KEY)
    const { wrapper, month } = mountModal()
    expect(wrapper.find('[data-icon="trophy"]').exists()).toBe(false)
    await wrapper.get('[aria-label="Previous month"]').trigger('click')
    expect(wrapper.find('.month-name [data-icon="trophy"]').exists()).toBe(true)
    expect(month()).toBe('December 2026, complete')
  })

  it("offers to continue an earlier day's game that is on the board", async () => {
    const { wrapper, day, button } = mountModal((store) => {
      store.playDailyDeal('2026-12-14')
      store.clickStock()
    })
    expect(button('Play')).toBeDefined()
    await day('2026-12-14').trigger('click')
    await button('Continue')!.trigger('click')
    expect(wrapper.emitted('play')).toEqual([['2026-12-14']])
  })

  it('asks before giving up a game for an earlier day, and keeps that day', async () => {
    const { wrapper, day, button } = mountModal((store) => {
      store.newGame(1)
      store.clickStock()
    })
    await day('2026-12-14').trigger('click')
    await button('Play')!.trigger('click')
    await button('NO')!.trigger('click')
    expect(wrapper.get('time').text()).toBe('Monday, December 14')
    await button('Play')!.trigger('click')
    await button('YES')!.trigger('click')
    expect(wrapper.emitted('play')).toEqual([['2026-12-14']])
  })

  it('follows the clock past midnight, unless a day was chosen', async () => {
    const { wrapper, store, day } = mountModal()
    vi.setSystemTime(new Date(2027, 0, 1, 0, 1))
    store.refreshToday()
    await wrapper.vm.$nextTick()
    expect(wrapper.get('time').attributes('datetime')).toBe('2027-01-01')
    expect(day('2027-01-01').attributes('aria-pressed')).toBe('true')
  })

  it('is one stop for Tab, and the arrow keys go from day to day', async () => {
    setDay(2027, 1, 5)
    const { wrapper, day, month } = mountModal()
    const stops = () => wrapper.findAll('[data-day][tabindex="0"]').map((item) => item.attributes('data-day'))
    expect(stops()).toEqual(['2027-01-05'])
    await wrapper.vm.$nextTick() // the dialog itself takes the focus first
    ;(day('2027-01-05').element as HTMLElement).focus()
    const go = async (key: string) => {
      press(key)
      await wrapper.vm.$nextTick()
      return (document.activeElement as HTMLElement).dataset.day
    }
    expect(await go('ArrowRight')).toBe('2027-01-05')
    expect(wrapper.get('time').text()).toBe('Tuesday, January 5') // tomorrow isn't there yet
    expect(await go('ArrowLeft')).toBe('2027-01-04')
    expect(await go('ArrowUp')).toBe('2026-12-28')
    expect(month()).toBe('December 2026')
    expect(stops()).toEqual(['2026-12-28'])
    expect(await go('ArrowDown')).toBe('2027-01-04')
    await wrapper.get('[aria-label="Previous month"]').trigger('click')
    expect(stops()).toEqual(['2026-12-31']) // the chosen day is out of sight
    ;(day('2026-12-31').element as HTMLElement).focus()
    expect(await go('ArrowRight')).toBe('2027-01-01')
    expect(month()).toBe('January 2027')
  })
})
