import { Preferences } from '@capacitor/preferences'
import { copyWritesTo } from './persistence/storage'

/**
 * Only in the app. The system may clear the web storage of an app at any
 * time, so everything saved there is saved in the app's own preferences as
 * well, and comes back from there at the start. The game itself goes on
 * using localStorage, which it can read without waiting.
 *
 * Call it before anything reads localStorage. Never rejects: without it the
 * game still works.
 */
export async function useDeviceStorage(): Promise<void> {
  try {
    const { keys } = await Preferences.keys()
    const saved = await Promise.all(keys.map(async (key) => ({ key, ...(await Preferences.get({ key })) })))
    for (const { key, value } of saved) {
      if (value !== null) localStorage.setItem(key, value)
    }
  } catch (error) {
    console.error('Could not read what the device has saved.', error)
  }
  copyWritesTo((key, value) => {
    Preferences.set({ key, value }).catch((error: unknown) => {
      console.error(`Could not save ${key} on the device.`, error)
    })
  })
}
