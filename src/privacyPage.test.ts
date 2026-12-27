// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import page from '../privacy.html?raw'
import { ABOUT_TEXT, PRIVACY_POLICY_URL } from './aboutText'

const doc = new DOMParser().parseFromString(page, 'text/html')
const part = (language: string) => doc.querySelector(`article[lang="${language}"]`)!
const textOf = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim()

describe('privacy.html', () => {
  it('has the address that About links to', () => {
    expect(doc.querySelector('link[rel="canonical"]')!.getAttribute('href')).toBe(PRIVACY_POLICY_URL)
  })

  it.each(['en', 'ja'] as const)('promises the same as About (%s)', (language) => {
    const { collects, hosting, contact } = ABOUT_TEXT[language].privacy
    const text = textOf(part(language))
    expect(text).toContain(collects)
    for (const { before, link, after } of [hosting, contact]) expect(text).toContain(before + link + after)
  })

  it('makes the same points in both languages, with the same links and date', () => {
    const shape = (language: string) => [
      [...part(language).querySelectorAll('h2, h3, p, li')].map((element) => element.tagName),
      [...part(language).querySelectorAll('a')].map((link) => link.getAttribute('href')),
      part(language).querySelector('time')!.getAttribute('datetime'),
    ]
    expect(shape('ja')).toEqual(shape('en'))
  })

  it('can be read without any script, and leads back to the game', () => {
    expect(doc.querySelector('script')).toBeNull()
    expect(doc.querySelector('a[href="./"]')).not.toBeNull()
  })
})
