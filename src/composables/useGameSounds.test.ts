// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CARD_MOVE_ANIMATION_MS, RECYCLE_STAGGER_MS } from '../animationTiming'
import { createCard } from '../domain/cards'
import { playSound, preloadSounds, wakeSound } from '../soundPlayer'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import { emptyState } from '../testFixtures'
import { useGameSounds } from './useGameSounds'

vi.mock('../soundPlayer', () => ({ playSound: vi.fn(), preloadSounds: vi.fn(), wakeSound: vi.fn() }))

function mountUser(soundEnabled = true) {
  useSettingsStore().setSoundEnabled(soundEnabled)
  return mount({ setup: () => useGameSounds(), template: '<div />' })
}

const played = () => vi.mocked(playSound).mock.calls.map(([sound]) => sound)

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  vi.clearAllMocks()
})
afterEach(() => vi.restoreAllMocks())

describe('useGameSounds', () => {
  it('neither plays nor loads anything while sound is off', async () => {
    mountUser(false)
    useGameStore().clickStock()
    await nextTick()
    document.dispatchEvent(new Event('pointerup'))

    expect(playSound).not.toHaveBeenCalled()
    expect(preloadSounds).not.toHaveBeenCalled()
    expect(wakeSound).not.toHaveBeenCalled()
  })

  it('plays a sound for each action, and for taking it back', async () => {
    mountUser()
    const store = useGameStore()
    store.clickStock()
    await nextTick()
    store.undo()
    await nextTick()
    store.redo()
    await nextTick()

    expect(played()).toEqual(['draw', 'move', 'draw'])
  })

  it('tells the player when the cards land', async () => {
    mountUser()
    const store = useGameStore()
    store.state = emptyState({ waste: [createCard('clubs', 1, true), createCard('clubs', 2, true)] })
    await nextTick()
    store.clickStock()
    await nextTick()
    store.clickStock()
    await nextTick()

    expect(vi.mocked(playSound).mock.calls).toEqual([
      ['recycle', CARD_MOVE_ANIMATION_MS + RECYCLE_STAGGER_MS, 100],
      ['draw', CARD_MOVE_ANIMATION_MS, 100],
    ])
  })

  it('plays at the volume chosen in Settings', async () => {
    mountUser()
    useSettingsStore().setSoundVolume(30)
    useGameStore().clickStock()
    await nextTick()
    expect(playSound).toHaveBeenCalledExactlyOnceWith('draw', CARD_MOVE_ANIMATION_MS, 30)
  })

  it('stays silent for a new game and a restart', async () => {
    mountUser()
    const store = useGameStore()
    store.clickStock()
    await nextTick()
    vi.mocked(playSound).mockClear()

    store.restart()
    await nextTick()
    store.newGame(5)
    await nextTick()

    expect(playSound).not.toHaveBeenCalled()
  })

  it('stays silent while the page is out of sight', async () => {
    mountUser()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    useGameStore().clickStock()
    await nextTick()
    expect(playSound).not.toHaveBeenCalled()
  })

  it('loads the sounds when turned on, without playing one', async () => {
    mountUser(false)
    const settings = useSettingsStore()
    settings.setSoundEnabled(true)
    await nextTick()
    expect(preloadSounds).toHaveBeenCalledOnce()
    expect(playSound).not.toHaveBeenCalled()

    settings.setSoundEnabled(false)
    await nextTick()
    expect(preloadSounds).toHaveBeenCalledOnce()
  })

  it('loads the sounds ahead and wakes the audio on the first touch or key', () => {
    const wrapper = mountUser()
    expect(preloadSounds).toHaveBeenCalledOnce()
    expect(playSound).not.toHaveBeenCalled()

    document.dispatchEvent(new Event('pointerup'))
    document.dispatchEvent(new Event('keydown'))
    expect(wakeSound).toHaveBeenCalledTimes(2)

    wrapper.unmount()
    document.dispatchEvent(new Event('pointerup'))
    expect(wakeSound).toHaveBeenCalledTimes(2)
  })
})
