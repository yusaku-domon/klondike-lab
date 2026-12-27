type Write = (key: string, value: string) => void

let copyTo: Write | null = null

/** For all that is saved. Throws like localStorage does, when it is full or
 * blocked. */
export const writeItem: Write = (key, value) => {
  localStorage.setItem(key, value)
  copyTo?.(key, value)
}

/** Has every write from now on repeated elsewhere: see deviceStorage.ts. */
export function copyWritesTo(write: Write) {
  copyTo = write
}
