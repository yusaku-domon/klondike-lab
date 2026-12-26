import { expect, it } from 'vitest'
import { formatElapsed } from './formatElapsed'

it.each([
  [0, '0:00'],
  [9, '0:09'],
  [60, '1:00'],
  [754, '12:34'],
  [3600, '60:00'],
])('formats %s seconds as %s', (seconds, text) => {
  expect(formatElapsed(seconds)).toBe(text)
})
