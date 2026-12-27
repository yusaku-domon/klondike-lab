import { describe, expect, it } from 'vitest'
import {
  addGame,
  EMPTY_GAME_HISTORY,
  hasPlayed,
  recentGames,
  withKnownBests,
  type GameHistory,
  type PlayedGame,
} from './gameHistory'
import { EMPTY_STATISTICS } from './statistics'

const game = (endedAt: number, values: Partial<PlayedGame> = {}): PlayedGame => ({
  result: 'win',
  endedAt,
  seed: endedAt,
  score: 500,
  seconds: 300,
  moves: 120,
  ...values,
})

const play = (games: PlayedGame[], history: GameHistory = EMPTY_GAME_HISTORY) =>
  games.reduce((before, next) => addGame(before, next, false), history)

const values = (entries: readonly { value: number }[]) => entries.map((entry) => entry.value)

describe('addGame', () => {
  it('keeps the last ten wins and the last ten losses, newest first', () => {
    const games = Array.from({ length: 24 }, (_, i) => game(i, { result: i % 2 === 0 ? 'win' : 'lose' }))
    const { wins, losses } = play(games)
    expect(wins.map((win) => win.endedAt)).toEqual([22, 20, 18, 16, 14, 12, 10, 8, 6, 4])
    expect(losses.map((loss) => loss.endedAt)).toEqual([23, 21, 19, 17, 15, 13, 11, 9, 7, 5])
  })

  it('ranks the ten best of each kind, whenever they were played', () => {
    const { best } = play(Array.from({ length: 12 }, (_, i) => game(i, { score: i, seconds: 100 + i, moves: 90 + i })))
    expect(values(best.score)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
    expect(values(best.time)).toEqual([100, 101, 102, 103, 104, 105, 106, 107, 108, 109])
    expect(values(best.moves)).toEqual([90, 91, 92, 93, 94, 95, 96, 97, 98, 99])
    expect(best.time[0]!.game).toMatchObject({ endedAt: 0, score: 0 })
  })

  it('puts an equal result below the one that was there first', () => {
    const { best } = play([game(1), game(2)])
    expect(best.time.map((entry) => entry.game?.endedAt)).toEqual([1, 2])
  })

  it('ranks neither a loss nor a replayed deal', () => {
    const lost = addGame(EMPTY_GAME_HISTORY, game(1, { result: 'lose' }), false)
    expect(lost.best).toEqual(EMPTY_GAME_HISTORY.best)
    const replayed = addGame(EMPTY_GAME_HISTORY, game(1), true)
    expect(replayed.wins).toHaveLength(1)
    expect(replayed.best).toEqual(EMPTY_GAME_HISTORY.best)
  })
})

describe('recentGames', () => {
  it('merges wins and losses into the last ten games', () => {
    const history = play([
      ...Array.from({ length: 9 }, (_, i) => game(i, { result: 'lose' })),
      game(9),
      game(10, { result: 'lose' }),
      game(11),
    ])
    expect(recentGames(history).map(({ endedAt, result }) => [endedAt, result])).toEqual([
      [11, 'win'],
      [10, 'lose'],
      [9, 'win'],
      ...[8, 7, 6, 5, 4, 3, 2].map((endedAt) => [endedAt, 'lose']),
    ])
  })
})

describe('hasPlayed', () => {
  it('knows the seeds of every listed game, also of a best one from long ago', () => {
    const history = play([
      game(1, { seconds: 10 }),
      ...Array.from({ length: 12 }, (_, i) => game(100 + i)),
      game(200, { result: 'lose' }),
    ])
    expect(history.wins.some((win) => win.seed === 1)).toBe(false)
    expect([1, 111, 200].map((seed) => hasPlayed(history, seed))).toEqual([true, true, true])
    expect(hasPlayed(history, 999)).toBe(false)
  })
})

describe('withKnownBests', () => {
  const statistics = { ...EMPTY_STATISTICS, wins: 3, bestSeconds: 200, highScore: 700, fewestMoves: 110 }

  it('lists the records from before the history existed, without a game', () => {
    expect(withKnownBests(EMPTY_GAME_HISTORY, statistics).best).toEqual({
      time: [{ value: 200, game: null }],
      score: [{ value: 700, game: null }],
      moves: [{ value: 110, game: null }],
    })
  })

  it('keeps such a record in the list once it is beaten', () => {
    const { best } = play([game(1, { seconds: 150 })], withKnownBests(EMPTY_GAME_HISTORY, statistics))
    expect(values(best.time)).toEqual([150, 200])
    expect(values(best.score)).toEqual([700, 500])
  })

  it('adds nothing when the list already has the record, or there is none', () => {
    const history = play([game(1, { seconds: 200, score: 700, moves: 110 })])
    expect(withKnownBests(history, statistics)).toEqual(history)
    expect(withKnownBests(EMPTY_GAME_HISTORY, EMPTY_STATISTICS)).toEqual(EMPTY_GAME_HISTORY)
  })
})
