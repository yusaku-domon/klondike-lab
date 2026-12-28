import { describe, expect, it } from 'vitest'
import { shortcutFor } from './keyboardShortcuts'

type Keys = Parameters<typeof shortcutFor>[0]

const press = (key: string, modifiers: Partial<Keys> = {}): Keys => ({
  key,
  code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...modifiers,
})

describe('shortcutFor', () => {
  it.each([
    ['Z', press('z'), 'undo'],
    ['Ctrl+Z', press('z', { ctrlKey: true }), 'undo'],
    ['⌘Z', press('z', { metaKey: true }), 'undo'],
    ['Y', press('y'), 'redo'],
    ['Ctrl+Y', press('y', { ctrlKey: true }), 'redo'],
    ['Ctrl+Shift+Z', press('Z', { ctrlKey: true, shiftKey: true }), 'redo'],
    ['⇧⌘Z', press('z', { metaKey: true, shiftKey: true }), 'redo'],
    ['D', press('d'), 'draw'],
    ['P', press('p'), 'pause'],
    ['H', press('h'), 'hint'],
    ['A', press('a'), 'auto'],
    ['Escape', press('Escape'), 'deselect'],
    ['Z with Caps Lock on', press('Z'), 'undo'],
    ['Z on a keyboard without Latin letters', press('я', { code: 'KeyZ' }), 'undo'],
    // Another letter where Z is on most keyboards: the letter counts.
    ['Y on a German keyboard', press('y', { code: 'KeyZ' }), 'redo'],
  ])('%s', (_, event, expected) => {
    expect(shortcutFor(event)).toBe(expected)
  })

  it.each([
    ['printing', press('p', { ctrlKey: true })],
    ['bookmarking', press('d', { metaKey: true })],
    ['selecting all', press('a', { ctrlKey: true })],
    ['the history of Chrome on a Mac', press('y', { metaKey: true })],
    ['hiding the app on a Mac', press('h', { metaKey: true })],
    ['Alt combinations', press('z', { altKey: true })],
    ['AltGr combinations', press('z', { altKey: true, ctrlKey: true })],
    ['Shift with a letter', press('D', { shiftKey: true })],
    ['other keys', press('q')],
    ['Space, which presses the focused card', press(' ', { code: 'Space' })],
    ['Enter', press('Enter')],
  ])('leaves %s alone', (_, event) => {
    expect(shortcutFor(event)).toBeNull()
  })
})
