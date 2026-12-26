import { expect, it } from 'vitest'
import { formatElapsed } from './formatElapsed'

it.each([
  [0, '0:00'],
  [9, '0:09'],
  [60, '1:00'],
  [754, '12:34'],
  [3599, '59:59'],
  [3600, '1:00:00'],
  [3661, '1:01:01'],
  [4500, '1:15:00'],
  [36_000, '10:00:00'],
])('formats %s seconds as %s', (seconds, text) => {
  expect(formatElapsed(seconds)).toBe(text)
})
