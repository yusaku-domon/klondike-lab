import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatDay } from './formatDay'

afterEach(() => vi.unstubAllEnvs())

describe('formatDay', () => {
  it.each(['Asia/Tokyo', 'America/Los_Angeles', 'Pacific/Kiritimati'])('names the same day in %s', (timeZone) => {
    vi.stubEnv('TZ', timeZone)
    expect(formatDay('2027-01-01', { weekday: 'long', month: 'long', day: 'numeric' })).toBe('Friday, January 1')
    expect(formatDay('2027-01-01', { month: 'long', year: 'numeric' })).toBe('January 2027')
  })
})
