import { watch } from 'vue'
import type { Background } from '../persistence/settingsStorage'
import { useSettingsStore } from '../stores/settings'

interface PageColors {
  /** What the page itself is filled with, behind the game. The same as
   * --backdrop in style.css, where there is one. */
  behind: string
  /** For what the browser or the phone draws above the page: about the color
   * of the background's upper edge. */
  top: string
}

const GREEN: PageColors = { behind: '#0d5444', top: '#10604b' }

export const PAGE_COLORS: Record<Background, PageColors> = {
  aurora: GREEN,
  green: GREEN,
  navy: { behind: '#142c56', top: '#1f3e70' },
  burgundy: { behind: '#541a2c', top: '#652033' },
  charcoal: { behind: '#2a2f34', top: '#393f46' },
}

/** Carries the chosen background past the edges of the game, which would
 * otherwise stay green. */
export function usePageColor() {
  const settings = useSettingsStore()

  watch(
    () => settings.background,
    (background) => {
      const { behind, top } = PAGE_COLORS[background]
      document.documentElement.style.setProperty('--color-background', behind)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', top)
    },
    { immediate: true },
  )
}
