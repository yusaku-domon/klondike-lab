import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  // Can't change anymore once the app is in a store.
  appId: 'io.github.yusakudomon.klondikelab',
  appName: 'Klondike Lab',
  webDir: 'dist-app',
  // The top of the default background, for the moment before the game is drawn.
  backgroundColor: '#10604b',
  ios: {
    // Only the board and the dialogs scroll, not the page.
    scrollEnabled: false,
  },
  plugins: {
    // Light text for the clock, as every background is dark.
    SystemBars: { style: 'DARK' },
  },
}

export default config
