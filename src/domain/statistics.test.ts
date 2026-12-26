import { describe, expect, it } from 'vitest'
import { addLoss, addWin, EMPTY_STATISTICS, winRatePercent, type Statistics } from './statistics'

const win = (elapsedSeconds: number, score: number, replayed = false) => ({ elapsedSeconds, score, replayed })

describe('addWin', () => {
  it('counts the win and sets the first records', () => {
    expect(addWin(EMPTY_STATISTICS, win(300, 500))).toEqual({
      wins: 1,
      losses: 0,
      currentStreak: 1,
      bestStreak: 1,
      bestSeconds: 300,
      highScore: 500,
    })
  })

  it('improves each record on its own', () => {
    const first = addWin(EMPTY_STATISTICS, win(300, 500))
    expect(addWin(first, win(200, 400))).toMatchObject({ bestSeconds: 200, highScore: 500 })
    expect(addWin(first, win(400, 600))).toMatchObject({ bestSeconds: 300, highScore: 600 })
  })

  it('counts a replayed deal as a win, but not toward the records', () => {
    expect(addWin(EMPTY_STATISTICS, win(10, 900, true))).toEqual({
      wins: 1,
      losses: 0,
      currentStreak: 1,
      bestStreak: 1,
      bestSeconds: null,
      highScore: null,
    })
  })

  it('does not change the statistics it was given', () => {
    addWin(EMPTY_STATISTICS, win(300, 500))
    expect(EMPTY_STATISTICS.wins).toBe(0)
  })
})

describe('addLoss', () => {
  it('ends the current streak and keeps everything else', () => {
    const before: Statistics = {
      wins: 3,
      losses: 1,
      currentStreak: 2,
      bestStreak: 2,
      bestSeconds: 200,
      highScore: 600,
    }
    expect(addLoss(before)).toEqual({ ...before, losses: 2, currentStreak: 0 })
  })
})

it('keeps the best streak until a longer one', () => {
  let statistics = EMPTY_STATISTICS
  const streaks: number[][] = []
  for (const result of ['win', 'win', 'lose', 'win', 'win', 'win']) {
    statistics = result === 'win' ? addWin(statistics, win(300, 500)) : addLoss(statistics)
    streaks.push([statistics.currentStreak, statistics.bestStreak])
  }
  expect(streaks).toEqual([
    [1, 1],
    [2, 2],
    [0, 2],
    [1, 2],
    [2, 2],
    [3, 3],
  ])
})

describe('winRatePercent', () => {
  it.each([
    [0, 0, null],
    [1, 0, 100],
    [0, 4, 0],
    [1, 2, 33],
    [2, 1, 67],
  ])('%i won, %i lost: %s', (wins, losses, expected) => {
    expect(winRatePercent({ ...EMPTY_STATISTICS, wins, losses })).toBe(expected)
  })
})
