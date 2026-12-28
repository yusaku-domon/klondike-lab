import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BACKGROUNDS } from '../persistence/settingsStorage'
import { PAGE_COLORS } from './usePageColor'

/** The declarations of every rule for .background-<name>, alone or in a
 * list, outside of media queries. */
function rulesFor(name: string): string {
  const css = readFileSync('src/style.css', 'utf8')
  return [...css.matchAll(/^(\.background-[^{]*) \{([^}]*)\}/gm)]
    .filter(([, selectors]) => selectors!.split(/,\s*/).includes(`.background-${name}`))
    .map(([, , declarations]) => declarations)
    .join('')
}

// jsdom draws nothing, so a background without rules of its own would pass
// every other test and show up as no background at all.
describe.each(BACKGROUNDS)('the background %s', (name) => {
  it('is drawn in style.css', () => {
    expect(rulesFor(name)).toMatch(/\bbackground:/)
  })

  it('goes on behind the page in the color it is based on', () => {
    const backdrop = rulesFor(name).match(/--backdrop: (#[0-9a-f]{6});/)?.[1]
    if (name === 'green') expect(backdrop).toBeUndefined() // a plain gradient
    else expect(PAGE_COLORS[name].behind).toBe(backdrop)
  })
})
