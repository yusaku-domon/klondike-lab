import { afterEach, describe, expect, it, vi } from 'vitest'
import { CARD_IMAGE_CACHE, cardImageUrls, storeCardImages } from './cardImages'

const BASE = import.meta.env.BASE_URL

/** Just enough of the browser's Cache Storage, holding paths. */
function fakeCaches(stored: string[] = [], add: (url: string) => Promise<void> = async () => {}) {
  const added: string[] = []
  const open = vi.fn(async () => ({
    keys: async () => stored.map((path) => ({ url: `https://example.com${path}` })),
    add: async (url: string) => {
      await add(url)
      added.push(url)
    },
  }))
  vi.stubGlobal('caches', { open })
  return { added, open }
}

afterEach(() => vi.unstubAllGlobals())

describe('cardImageUrls', () => {
  it('lists exactly the images the deck ships with', () => {
    const shipped = Object.keys(import.meta.glob('/public/cards/saulspatz/*.svg'))
    expect(shipped).toHaveLength(53)
    expect(cardImageUrls('saulspatz').sort()).toEqual(shipped.map((path) => path.replace('/public/', BASE)).sort())
  })
})

describe('storeCardImages', () => {
  it('stores the whole deck, in the cache the service worker serves from', async () => {
    const { added, open } = fakeCaches()

    expect(await storeCardImages('saulspatz')).toBe(true)

    expect(open).toHaveBeenCalledWith(CARD_IMAGE_CACHE)
    expect(added.sort()).toEqual(cardImageUrls('saulspatz').sort())
  })

  it('downloads only what is missing', async () => {
    const [missing, ...stored] = cardImageUrls('saulspatz')
    const { added } = fakeCaches(stored)

    expect(await storeCardImages('saulspatz')).toBe(true)

    expect(added).toEqual([missing])
  })

  it('keeps the images it could get when others fail', async () => {
    const [unlucky, ...rest] = cardImageUrls('saulspatz')
    const { added } = fakeCaches([], async (url) => {
      if (url === unlucky) throw new TypeError('Failed to fetch')
    })

    expect(await storeCardImages('saulspatz')).toBe(false)

    expect(added.sort()).toEqual(rest.sort())
  })

  it('does nothing, harmlessly, where there is no Cache Storage', async () => {
    vi.stubGlobal('caches', undefined)
    expect(await storeCardImages('saulspatz')).toBe(false)

    vi.stubGlobal('caches', { open: () => Promise.reject(new DOMException('denied', 'SecurityError')) })
    expect(await storeCardImages('saulspatz')).toBe(false)
  })
})
