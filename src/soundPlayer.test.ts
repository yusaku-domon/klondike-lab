import { beforeEach, describe, expect, it, vi } from 'vitest'

const flush = () => new Promise((resolve) => setTimeout(resolve))

let contexts: FakeContext[] = []
let startState: AudioContextState = 'running'
let canResume = true

class FakeContext {
  state = startState
  currentTime = 10
  destination = {}
  starts: number[] = []
  finishResume = () => {}
  constructor() {
    contexts.push(this)
  }
  resume() {
    return new Promise<void>((resolve) => {
      this.finishResume = () => {
        this.state = 'running'
        resolve()
      }
      if (canResume) this.finishResume()
    })
  }
  decodeAudioData = vi.fn(async () => ({}))
  createBufferSource() {
    return { buffer: null, connect: () => {}, start: (when: number) => this.starts.push(when) }
  }
}

const fetchMock = vi.fn(async (_url: string) => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) }))

async function player() {
  return import('./soundPlayer')
}

beforeEach(() => {
  vi.resetModules()
  vi.unstubAllGlobals()
  contexts = []
  startState = 'running'
  canResume = true
  fetchMock.mockClear()
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('fetch', fetchMock)
})

describe('soundPlayer', () => {
  it('plays at once, and downloads each sound only once', async () => {
    const { playSound } = await player()
    await playSound('move')
    await playSound('move')

    expect(contexts).toHaveLength(1)
    expect(contexts[0]!.starts).toEqual([10, 10])
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('downloads ahead without starting the audio, which browsers would block', async () => {
    const { preloadSounds } = await player()
    preloadSounds()
    await flush()
    expect(fetchMock).toHaveBeenCalledTimes(5)
    expect(contexts).toHaveLength(0)
  })

  it('lets the last card land before the win', async () => {
    const { playSound } = await player()
    await playSound('win')
    expect(contexts[0]!.starts[0]).toBeGreaterThan(10)
  })

  it('wakes audio that the browser has suspended', async () => {
    startState = 'suspended'
    const { playSound } = await player()
    await playSound('move')
    expect(contexts[0]!.starts).toHaveLength(1)
  })

  it('drops a sound that would come too late to belong to its action', async () => {
    startState = 'suspended'
    canResume = false
    const now = vi.spyOn(performance, 'now').mockReturnValue(0)
    const { playSound } = await player()
    const playing = playSound('move')
    now.mockReturnValue(5000)
    contexts[0]!.finishResume()
    await playing
    now.mockRestore()
    expect(contexts[0]!.starts).toEqual([])
  })

  it('tries a failed download again the next time', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const { playSound } = await player()
    await playSound('move')
    expect(contexts[0]!.starts).toEqual([])
    await playSound('move')
    expect(contexts[0]!.starts).toHaveLength(1)
  })

  it('does nothing, and does not throw, where there is no Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const { playSound, wakeSound } = await player()
    expect(() => wakeSound()).not.toThrow()
    await expect(playSound('move')).resolves.toBeUndefined()
  })
})
