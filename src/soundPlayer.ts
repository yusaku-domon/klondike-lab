import recycleUrl from './assets/sounds/card-fan-1.wav'
import placeUrl from './assets/sounds/card-place-2.wav'
import drawUrl from './assets/sounds/card-shuffle-first.wav'
import winUrl from './assets/sounds/sax-fanfare.wav'
import { IS_APP } from './platform'
import type { GameSound } from './soundCues'

const SOUND_URLS: Record<GameSound, string> = {
  move: placeUrl,
  draw: drawUrl,
  foundation: placeUrl,
  recycle: recycleUrl,
  win: winUrl,
}

/** Which moment of the recording belongs to the last card landing. The win
 * starts there; the cards going back build up to a snap. The other sounds
 * simply start with the move. */
const LANDING_SECONDS: Partial<Record<GameSound, number>> = { recycle: 0.558, win: 0 }

/** Softens a start in the middle of a recording, which would click. */
const FADE_IN_SECONDS = 0.015

const SOUNDS = Object.keys(SOUND_URLS) as GameSound[]

/** Past this, a sound no longer seems to belong to what the player did. */
const MAX_LATE_MS = 300

// Web Audio rather than <audio>: it starts without a noticeable delay on
// phones, and lets quick moves overlap.
let context: AudioContext | null = null
const files = new Map<GameSound, Promise<ArrayBuffer>>()
const buffers = new Map<GameSound, Promise<AudioBuffer>>()

/** On the website, only ever called for something the player did: browsers
 * block, and warn about, audio that is started before that. */
function getContext(): AudioContext | null {
  if (context === null && typeof AudioContext !== 'undefined') {
    context = new AudioContext()
    // Safari: play along with the player's own music, not instead of it.
    const { audioSession } = navigator as { audioSession?: { type: string } }
    if (audioSession) audioSession.type = 'ambient'
  }
  return context
}

function loadFile(sound: GameSound): Promise<ArrayBuffer> {
  let file = files.get(sound)
  if (!file) {
    file = fetch(SOUND_URLS[sound]).then((response) => {
      // The app hands over its sound files with status 0, which is not "ok";
      // there, a missing file already fails the fetch itself.
      if (!response.ok && !IS_APP) throw new Error(`${response.status} for ${sound}`)
      return response.arrayBuffer()
    })
    file.catch(() => files.delete(sound)) // to try again the next time
    files.set(sound, file)
  }
  return file
}

function loadBuffer(audio: AudioContext, sound: GameSound): Promise<AudioBuffer> {
  let buffer = buffers.get(sound)
  if (!buffer) {
    // A copy, since decoding empties what it is given.
    buffer = loadFile(sound).then((file) => audio.decodeAudioData(file.slice(0)))
    buffer.catch(() => buffers.delete(sound)) // to try again the next time
    buffers.set(sound, buffer)
  }
  return buffer
}

/** Gets as far as it may before the player touches anything. In the app that
 * is all the way: starting the audio takes a phone so long that the first
 * sound would come too late. */
export function preloadSounds() {
  for (const sound of SOUNDS) loadFile(sound).catch(() => {})
  if (IS_APP) wakeSound()
}

/** Browsers keep audio suspended until the player touches the page, and
 * phones suspend it again after a call or a stay in another app. The first
 * time, this also makes every sound ready to play. */
export function wakeSound() {
  try {
    const isFirst = context === null
    const audio = getContext()
    if (!audio) return
    if (audio.state !== 'running') audio.resume().catch(() => {})
    if (isFirst) for (const sound of SOUNDS) loadBuffer(audio, sound).catch(() => {})
  } catch {
    // No sound, then.
  }
}

/** `landsAfterMs` is when the last card of the move lands, `volume` a
 * percentage of how loud the recordings are.
 * Never throws: the game is just as playable without the sound. */
export async function playSound(sound: GameSound, landsAfterMs: number, volume: number): Promise<void> {
  const requestedAt = performance.now()
  try {
    const audio = getContext()
    if (!audio) return
    if (audio.state !== 'running') await audio.resume()
    const buffer = await loadBuffer(audio, sound)
    if (performance.now() - requestedAt > MAX_LATE_MS) return

    const source = audio.createBufferSource()
    source.buffer = buffer
    const landing = LANDING_SECONDS[sound]
    const wait = landing === undefined ? 0 : landsAfterMs / 1000 - landing
    const start = audio.currentTime + Math.max(0, wait)
    // Too little time for all of it: leave out the beginning.
    const skipped = Math.max(0, -wait)
    // Squared, because the ear hears half the amplitude as much more than
    // half as loud: the lower half of the slider would hardly do anything.
    const level = (volume / 100) ** 2
    const output = audio.createGain()
    if (skipped === 0) {
      output.gain.setValueAtTime(level, start)
    } else {
      output.gain.setValueAtTime(0, start)
      output.gain.linearRampToValueAtTime(level, start + FADE_IN_SECONDS)
    }
    source.connect(output)
    output.connect(audio.destination)
    source.start(start, skipped)
  } catch {
    // Missing file, or no audio device: play on in silence.
  }
}
