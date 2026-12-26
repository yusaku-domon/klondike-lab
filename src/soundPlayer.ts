import recycleUrl from './assets/sounds/card-fan-1.wav'
import placeUrl from './assets/sounds/card-place-2.wav'
import drawUrl from './assets/sounds/card-shuffle-first.wav'
import winUrl from './assets/sounds/jingles_PIZZA10.wav'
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

/** Past this, a sound no longer seems to belong to what the player did. */
const MAX_LATE_MS = 300

// Web Audio rather than <audio>: it starts without a noticeable delay on
// phones, and lets quick moves overlap.
let context: AudioContext | null = null
const files = new Map<GameSound, Promise<ArrayBuffer>>()
const buffers = new Map<GameSound, AudioBuffer>()

/** Only ever called for something the player did: browsers block, and warn
 * about, audio that is started before that. */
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
      if (!response.ok) throw new Error(`${response.status} for ${sound}`)
      return response.arrayBuffer()
    })
    file.catch(() => files.delete(sound)) // to try again the next time
    files.set(sound, file)
  }
  return file
}

async function loadBuffer(audio: AudioContext, sound: GameSound): Promise<AudioBuffer> {
  let buffer = buffers.get(sound)
  if (!buffer) {
    // A copy, since decoding empties what it is given.
    buffer = await audio.decodeAudioData((await loadFile(sound)).slice(0))
    buffers.set(sound, buffer)
  }
  return buffer
}

export function preloadSounds() {
  for (const sound of Object.keys(SOUND_URLS) as GameSound[]) loadFile(sound).catch(() => {})
}

/** Browsers keep audio suspended until the player touches the page, and
 * phones suspend it again after a call or a stay in another app. */
export function wakeSound() {
  try {
    const audio = getContext()
    if (audio && audio.state !== 'running') audio.resume().catch(() => {})
  } catch {
    // No sound, then.
  }
}

/** `landsAfterMs` is when the last card of the move lands.
 * Never throws: the game is just as playable without the sound. */
export async function playSound(sound: GameSound, landsAfterMs: number): Promise<void> {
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
    if (skipped === 0) {
      source.connect(audio.destination)
    } else {
      const fade = audio.createGain()
      fade.gain.setValueAtTime(0, start)
      fade.gain.linearRampToValueAtTime(1, start + FADE_IN_SECONDS)
      source.connect(fade)
      fade.connect(audio.destination)
    }
    source.start(start, skipped)
  } catch {
    // Missing file, or no audio device: play on in silence.
  }
}
