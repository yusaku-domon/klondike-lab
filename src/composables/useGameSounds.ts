import { onBeforeUnmount, onMounted, watch } from 'vue'
import { stepAnimationMs } from '../animationTiming'
import type { BoardGame } from '../components/boardGame'
import { soundCues } from '../soundCues'
import { playSound, preloadSounds, wakeSound } from '../soundPlayer'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'

/** Plays the sound of whatever happens on the board, if the player has
 * turned sound on. */
export function useGameSounds(
  store: Pick<BoardGame, 'state' | 'gameEpoch' | 'isAutoCompleting'> = useGameStore(),
) {
  const settings = useSettingsStore()

  watch(
    () => [store.state, store.gameEpoch] as const,
    ([state, epoch], [previousState, previousEpoch]) => {
      // Another epoch is another board (a new deal, or another tab's
      // progress), not something that happened on this one.
      if (!settings.soundEnabled || epoch !== previousEpoch || document.hidden) return
      const landsAfterMs = stepAnimationMs(previousState, state, store.isAutoCompleting)
      for (const sound of soundCues(previousState, state)) {
        void playSound(sound, landsAfterMs, settings.soundVolume)
      }
    },
  )

  watch(
    () => settings.soundEnabled,
    (enabled) => {
      if (enabled) preloadSounds()
    },
  )

  function wake() {
    if (settings.soundEnabled) wakeSound()
  }

  onMounted(() => {
    if (settings.soundEnabled) preloadSounds()
    document.addEventListener('pointerup', wake, true)
    document.addEventListener('keydown', wake, true)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('pointerup', wake, true)
    document.removeEventListener('keydown', wake, true)
  })
}
