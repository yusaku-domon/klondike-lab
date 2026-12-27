/** Whether this is the phone app (`npm run build:app`) rather than the
 * website. Known when building, so each leaves out what only the other
 * needs. */
export const IS_APP = import.meta.env.MODE === 'app'
