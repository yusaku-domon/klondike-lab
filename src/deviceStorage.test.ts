// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const device = new Map<string, string>()
const failing = { read: false, write: false }

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    keys: async () => {
      if (failing.read) throw new Error('unavailable')
      return { keys: [...device.keys()] }
    },
    get: async ({ key }: { key: string }) => ({ value: device.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      if (failing.write) throw new Error('unavailable')
      device.set(key, value)
    },
  },
}))

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  device.clear()
  failing.read = failing.write = false
})

afterEach(() => vi.restoreAllMocks())

const load = async () => ({
  ...(await import('./deviceStorage')),
  ...(await import('./persistence/storage')),
})

describe('useDeviceStorage', () => {
  it('brings everything back after the system has cleared the web storage', async () => {
    const first = await load()
    await first.useDeviceStorage()
    first.writeItem('klondike-lab.settings', '{"a":1}')
    first.writeItem('klondike-lab.dailyDeal', '{"b":2}')
    await vi.waitFor(() => expect(device.size).toBe(2))

    localStorage.clear()
    vi.resetModules()
    const next = await load()
    await next.useDeviceStorage()
    expect(localStorage.getItem('klondike-lab.settings')).toBe('{"a":1}')
    expect(localStorage.getItem('klondike-lab.dailyDeal')).toBe('{"b":2}')
  })

  it('prefers what the device kept to an older copy in the web storage', async () => {
    localStorage.setItem('klondike-lab.game', 'old')
    device.set('klondike-lab.game', 'new')
    await (await load()).useDeviceStorage()
    expect(localStorage.getItem('klondike-lab.game')).toBe('new')
  })

  it('keeps the copy in the web storage where the device has none', async () => {
    localStorage.setItem('klondike-lab.game', 'only here')
    await (await load()).useDeviceStorage()
    expect(localStorage.getItem('klondike-lab.game')).toBe('only here')
  })

  it('keeps the order of the writes', async () => {
    const { useDeviceStorage, writeItem } = await load()
    await useDeviceStorage()
    for (const value of ['1', '2', '3']) writeItem('klondike-lab.game', value)
    await vi.waitFor(() => expect(device.get('klondike-lab.game')).toBe('3'))
  })

  it.each(['read', 'write'] as const)('lets the game go on if it fails to %s', async (step) => {
    failing[step] = true
    localStorage.setItem('klondike-lab.game', 'here')
    const { useDeviceStorage, writeItem } = await load()
    await expect(useDeviceStorage()).resolves.toBeUndefined()
    expect(localStorage.getItem('klondike-lab.game')).toBe('here')
    expect(() => writeItem('klondike-lab.game', 'next')).not.toThrow()
    expect(localStorage.getItem('klondike-lab.game')).toBe('next')
    await new Promise((resolve) => setTimeout(resolve)) // an unhandled rejection would fail the run
  })
})

describe('writeItem', () => {
  it('writes only to the web storage in a browser', async () => {
    const { writeItem } = await load()
    writeItem('klondike-lab.game', 'x')
    expect(localStorage.getItem('klondike-lab.game')).toBe('x')
    expect(device.size).toBe(0)
  })
})

describe('everything the game saves', () => {
  it('goes through writeItem, so that an app keeps it', () => {
    const sources = import.meta.glob<string>(['./**/*.{ts,vue}', '!./**/*.test.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    })
    const direct = Object.keys(sources).filter((file) => sources[file]!.includes('localStorage.setItem'))
    expect(direct.sort()).toEqual(['./deviceStorage.ts', './persistence/storage.ts'])
  })
})
