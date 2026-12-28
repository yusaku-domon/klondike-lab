/** Short enough for a frame to be drawn in between. */
const SLICE_MS = 10

/** Runs a long calculation without the page standing still: it stops at a
 * `yield` whenever its time is up, and goes on a moment later. Undefined if it
 * was given up. */
export async function runInSlices<T>(
  work: Generator<undefined, T>,
  isGivenUp: () => boolean = () => false,
): Promise<T | undefined> {
  let sliceEnd = performance.now() + SLICE_MS
  for (let step = work.next(); ; step = work.next()) {
    if (step.done) return step.value
    if (performance.now() < sliceEnd) continue
    await new Promise((resolve) => setTimeout(resolve))
    if (isGivenUp()) return undefined
    sliceEnd = performance.now() + SLICE_MS
  }
}
