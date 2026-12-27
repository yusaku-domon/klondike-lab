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
  offsets: number[] = []
  gains: unknown[][] = []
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
    return { buffer: null, connect: () => {}, start: (when: number, offset = 0) => {
      this.starts.push(when)
      this.offsets.push(offset)
    } }
  }
  createGain() {
    const gain = {
      setValueAtTime: (...args: number[]) => this.gains.push(args),
      linearRampToValueAtTime: (...args: number[]) => this.gains.push(args),
    }
    return { gain, connect: () => {} }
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
    await playSound('move', 280, 100)
    await playSound('move', 280, 100)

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

  it('has every sound ready after the first touch, so that no move waits for one', async () => {
    const { playSound, wakeSound } = await player()
    wakeSound()
    wakeSound()
    await flush()
    expect(contexts[0]!.decodeAudioData).toHaveBeenCalledTimes(5)
    await playSound('move', 280, 100)
    expect(contexts[0]!.decodeAudioData).toHaveBeenCalledTimes(5)
    expect(contexts[0]!.starts).toEqual([10])
  })

  it('shares the work with a move made while the sounds are being made ready', async () => {
    const { playSound, wakeSound } = await player()
    wakeSound()
    await playSound('move', 280, 100)
    expect(fetchMock).toHaveBeenCalledTimes(5)
    expect(contexts[0]!.decodeAudioData).toHaveBeenCalledTimes(5)
    expect(contexts[0]!.starts).toEqual([10])
  })

  it('has everything ready before the first touch in the app, which may start the audio by itself', async () => {
    startState = 'suspended'
    vi.doMock('./platform', () => ({ IS_APP: true }))
    const { preloadSounds } = await player()
    preloadSounds()
    await flush()
    vi.doUnmock('./platform')
    expect(contexts).toHaveLength(1)
    expect(contexts[0]!.state).toBe('running')
    expect(contexts[0]!.decodeAudioData).toHaveBeenCalledTimes(5)
    expect(contexts[0]!.starts).toEqual([])
  })

  it('lets the last card land before the win', async () => {
    const { playSound } = await player()
    await playSound('win', 280, 100)
    expect(contexts[0]!.starts[0]).toBeCloseTo(10.28)
  })

  it('ends putting the waste back when the last card lands, by leaving out the beginning', async () => {
    const { playSound } = await player()
    await playSound('recycle', 280, 100)
    await playSound('recycle', 480, 100)
    const [few, many] = contexts[0]!.offsets as [number, number]
    // The same moment of the recording falls on the landing both times.
    expect(few + 0.28).toBeCloseTo(many + 0.48)
    expect(many).toBeGreaterThan(0)
    expect(contexts[0]!.starts).toEqual([10, 10])
    // Faded in, since it starts in the middle of a sound.
    expect(contexts[0]!.gains.slice(0, 2)).toEqual([[0, 10], [1, expect.closeTo(10.015)]])
  })

  it('starts it later rather than ending early when the cards take longer than the recording', async () => {
    const { playSound } = await player()
    await playSound('recycle', 1000, 100)
    expect(contexts[0]!.offsets).toEqual([0])
    expect(contexts[0]!.starts[0]).toBeGreaterThan(10.4)
  })

  it('leaves the recordings as they are at full volume', async () => {
    const { playSound } = await player()
    await playSound('move', 280, 100)
    expect(contexts[0]!.gains).toEqual([[1, 10]])
  })

  it('turns every sound down evenly to the ear, the faded-in one as well', async () => {
    const { playSound } = await player()
    await playSound('move', 280, 50)
    await playSound('recycle', 280, 50)
    // A quarter of the amplitude is heard as about half as loud.
    expect(contexts[0]!.gains).toEqual([[0.25, 10], [0, 10], [0.25, expect.closeTo(10.015)]])
  })

  it('wakes audio that the browser has suspended', async () => {
    startState = 'suspended'
    const { playSound } = await player()
    await playSound('move', 280, 100)
    expect(contexts[0]!.starts).toHaveLength(1)
  })

  it('drops a sound that would come too late to belong to its action', async () => {
    startState = 'suspended'
    canResume = false
    const now = vi.spyOn(performance, 'now').mockReturnValue(0)
    const { playSound } = await player()
    const playing = playSound('move', 280, 100)
    now.mockReturnValue(5000)
    contexts[0]!.finishResume()
    await playing
    now.mockRestore()
    expect(contexts[0]!.starts).toEqual([])
  })

  it('tries a failed download again the next time', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    const { playSound } = await player()
    await playSound('move', 280, 100)
    expect(contexts[0]!.starts).toEqual([])
    await playSound('move', 280, 100)
    expect(contexts[0]!.starts).toHaveLength(1)
  })

  it.each([
    ['plays in the app, which hands over its own files without a status', true, 0, [10]],
    ['takes an error page of the website for a failed download', false, 404, []],
  ])('%s', async (_name, isApp, status, starts) => {
    vi.doMock('./platform', () => ({ IS_APP: isApp }))
    fetchMock.mockResolvedValueOnce({ ok: false, status, arrayBuffer: async () => new ArrayBuffer(4) } as never)
    const { playSound } = await player()
    await playSound('move', 280, 100)
    vi.doUnmock('./platform')
    expect(contexts[0]!.starts).toEqual(starts)
  })

  it('does nothing, and does not throw, where there is no Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const { playSound, wakeSound } = await player()
    expect(() => wakeSound()).not.toThrow()
    await expect(playSound('move', 280, 100)).resolves.toBeUndefined()
  })
})
