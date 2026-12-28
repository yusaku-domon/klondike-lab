// @vitest-environment jsdom
import { createPinia, disposePinia, type Pinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS,
  CARD_MOVE_ANIMATION_MS,
  RECYCLE_STAGGER_MS,
} from '../animationTiming'
import { emptyState } from '../testFixtures'
import { createCard, RANKS, type Rank, type Suit } from '../domain/cards'
import { createInitialGameState, type GameState } from '../domain/deal'
import { isCompleteUniqueDeck } from '../domain/invariants'
import type { MoveCommand } from '../domain/moves'
import { EMPTY_GAME_HISTORY } from '../domain/gameHistory'
import { EMPTY_STATISTICS } from '../domain/statistics'
import { FIRST_SEED, isListedAsWinnable, SEED_COUNT } from '../domain/winnableDeals'
import { loadGame, STORAGE_KEY } from '../persistence/gameStorage'
import { GAME_HISTORY_STORAGE_KEYS, saveGameHistory } from '../persistence/gameHistoryStorage'
import { SEED_HISTORY_STORAGE_KEY } from '../persistence/seedHistoryStorage'
import { saveStatistics, STATISTICS_STORAGE_KEYS } from '../persistence/statisticsStorage'
import { useGameStore } from './game'
import { useSettingsStore } from './settings'

function allCards(state: GameState) {
  return [
    ...state.stock,
    ...state.waste,
    ...state.tableau.flat(),
    ...Object.values(state.foundations).flat(),
  ]
}

// Reads the raw persisted payload without loadGame()'s strict 52-card
// validation, since several fixtures above intentionally use partial decks.
function readPersistedState(): GameState | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  return raw ? (JSON.parse(raw).state as GameState) : null
}

const pages: Pinia[] = []

/** The app started afresh: stores used from here on are new ones. */
function openPage() {
  const page = createPinia()
  pages.push(page)
  setActivePinia(page)
}

beforeEach(() => {
  localStorage.clear()
  openPage()
  vi.useFakeTimers()
})

afterEach(() => {
  // A store left behind acts as another tab in the tests that follow.
  for (const page of pages.splice(0)) disposePinia(page)
  vi.clearAllTimers()
  vi.useRealTimers()
})

function oneMoveFromWinning(): GameState {
  const full = (suit: Suit) => RANKS.map((rank) => createCard(suit, rank, true))
  return emptyState({
    seed: 111,
    moveCount: 40,
    foundations: {
      clubs: full('clubs'),
      diamonds: full('diamonds'),
      hearts: full('hearts').slice(0, 12),
      spades: full('spades'),
    },
    tableau: [[createCard('hearts', 13, true)], [], [], [], [], [], []],
  })
}
const winningMove: MoveCommand = {
  from: { type: 'tableau', column: 0, cardIndex: 0 },
  to: { type: 'foundation', suit: 'hearts' },
}

describe('useGameStore', () => {
  it('starts with a fresh, valid playing game and no undo history', () => {
    const store = useGameStore()

    expect(store.state.status).toBe('playing')
    expect(store.state.score).toBe(0)
    expect(store.state.moveCount).toBe(0)
    expect(isCompleteUniqueDeck(allCards(store.state))).toBe(true)
    expect(store.canUndo).toBe(false)
    expect(store.isWon).toBe(false)
  })

  it('newGame(seed) is deterministic', () => {
    const store = useGameStore()
    store.newGame(42)
    const first = store.state

    store.newGame(42)
    const second = store.state

    expect(second).toEqual(first)
  })

  it('newGame resets undo history', () => {
    const store = useGameStore()
    store.clickStock()
    expect(store.canUndo).toBe(true)

    store.newGame(1)
    expect(store.canUndo).toBe(false)
  })

  describe('restart', () => {
    it('deals the same seed again from the beginning', () => {
      const store = useGameStore()
      store.newGame(42)
      const dealt = store.state
      store.clickStock()
      vi.advanceTimersByTime(3000)
      expect(store.state.elapsedSeconds).toBe(3)

      store.restart()

      expect(store.state).toEqual({ ...dealt, replayed: true })
    })

    it('clears undo and redo, and starts a new epoch', () => {
      const store = useGameStore()
      store.clickStock()
      store.clickStock()
      store.undo()
      const epoch = store.gameEpoch

      store.restart()

      expect(store.canUndo).toBe(false)
      expect(store.canRedo).toBe(false)
      expect(store.gameEpoch).toBe(epoch + 1)
    })

    it('waits for the first move before the clock runs again', () => {
      const store = useGameStore()
      store.clickStock()
      store.restart()

      vi.advanceTimersByTime(3000)
      expect(store.state.elapsedSeconds).toBe(0)

      store.clickStock()
      vi.advanceTimersByTime(3000)
      expect(store.state.elapsedSeconds).toBe(3)
    })

    it('leaves a paused game playable', () => {
      const store = useGameStore()
      store.clickStock()
      store.pause()

      store.restart()

      expect(store.state.status).toBe('playing')
    })

    it('saves the restarted game', () => {
      const store = useGameStore()
      store.newGame(42)
      store.clickStock()

      store.restart()

      openPage()
      const reloaded = useGameStore()
      expect(reloaded.state.seed).toBe(42)
      expect(reloaded.state.moveCount).toBe(0)
    })
  })

  describe('hasUnfinishedProgress', () => {
    it.each([
      { moveCount: 0, status: 'playing', expected: false },
      { moveCount: 1, status: 'playing', expected: true },
      { moveCount: 1, status: 'paused', expected: true },
      { moveCount: 1, status: 'won', expected: false },
    ] as const)('is $expected after $moveCount moves while $status', ({ moveCount, status, expected }) => {
      const store = useGameStore()
      store.state = emptyState({ moveCount, status })
      expect(store.hasUnfinishedProgress).toBe(expected)
    })
  })

  describe('seed history recording', () => {
    it('does not count a restart as a loss', () => {
      const store = useGameStore()
      store.state = emptyState({ seed: 111, moveCount: 5, status: 'playing' })

      store.restart()

      expect(store.seedHistory).toEqual([])
    })

    it('records one loss when a restarted game is then given up', () => {
      const store = useGameStore()
      store.newGame(111)
      store.clickStock()
      store.restart()
      store.clickStock()

      store.newGame(222)

      expect(store.seedHistory).toEqual([{ seed: 111, result: 'lose' }])
    })

    it('records a loss for an unfinished game when a new one starts', () => {
      const store = useGameStore()
      store.state = emptyState({ seed: 111, moveCount: 5, status: 'playing' })

      store.newGame(222)

      expect(store.seedHistory).toEqual([{ seed: 111, result: 'lose' }])
    })

    it('records a loss for a paused game too', () => {
      const store = useGameStore()
      store.state = emptyState({ seed: 111, moveCount: 5, status: 'paused' })

      store.newGame(222)

      expect(store.seedHistory).toEqual([{ seed: 111, result: 'lose' }])
    })

    it('records a win the moment the game is won, and only once', () => {
      const store = useGameStore()
      store.state = oneMoveFromWinning()

      store.move(winningMove)
      expect(store.seedHistory).toEqual([{ seed: 111, result: 'win' }])

      store.newGame(222)
      expect(store.seedHistory).toEqual([{ seed: 111, result: 'win' }])
    })

    it('records a win by auto-complete once the last card has landed', async () => {
      const store = useGameStore()
      store.state = oneMoveFromWinning()

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(10 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      expect(store.seedHistory).toEqual([{ seed: 111, result: 'win' }])
    })

    it('still counts the win if a new game starts while the last card is landing', async () => {
      const store = useGameStore()
      store.state = oneMoveFromWinning()

      const done = store.autoComplete()
      expect(store.isWon).toBe(true)
      store.newGame(222)
      await vi.advanceTimersByTimeAsync(10 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      expect(store.seedHistory).toEqual([{ seed: 111, result: 'win' }])
    })

    it('keeps a win, recorded once, when the won game is restarted', () => {
      const store = useGameStore()
      store.state = oneMoveFromWinning()
      store.move(winningMove)

      store.restart()

      expect(store.seedHistory).toEqual([{ seed: 111, result: 'win' }])
    })

    it('still counts the win if the game is restarted while the last card is landing', async () => {
      const store = useGameStore()
      store.state = oneMoveFromWinning()

      const done = store.autoComplete()
      expect(store.isWon).toBe(true)
      store.restart()
      await vi.advanceTimersByTimeAsync(10 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      expect(store.seedHistory).toEqual([{ seed: 111, result: 'win' }])
      expect(store.state.moveCount).toBe(0)
      expect(store.state.status).toBe('playing')
    })

    it('records both wins when the same seed is won twice in a row', () => {
      const store = useGameStore()
      store.state = oneMoveFromWinning()
      store.move(winningMove)
      store.newGame(111)
      store.state = oneMoveFromWinning()
      store.move(winningMove)
      store.newGame(222)

      expect(store.seedHistory).toEqual([
        { seed: 111, result: 'win' },
        { seed: 111, result: 'win' },
      ])
    })

    // A game won in an earlier version, which recorded nothing until the
    // next game started, then reloaded into this one.
    it('records a win for a won game that is not in the history yet', () => {
      const store = useGameStore()
      store.state = emptyState({ seed: 111, moveCount: 40, status: 'won' })

      store.newGame(222)

      expect(store.seedHistory).toEqual([{ seed: 111, result: 'win' }])
    })

    it('does not record anything for a game that was never touched', () => {
      const store = useGameStore()
      store.state = emptyState({ seed: 111, moveCount: 0, status: 'playing' })

      store.newGame(222)

      expect(store.seedHistory).toEqual([])
    })

    describe('statistics', () => {
      function winNow(store: ReturnType<typeof useGameStore>, game: Partial<GameState> = {}) {
        store.state = { ...oneMoveFromWinning(), ...game }
        store.move(winningMove)
      }

      it('counts a win with its time and score, once', () => {
        const store = useGameStore()
        winNow(store, { elapsedSeconds: 240, score: 600 })

        const expected = {
          wins: 1,
          losses: 0,
          currentStreak: 1,
          bestStreak: 1,
          bestSeconds: 240,
          highScore: 610,
          fewestMoves: store.state.moveCount,
        }
        expect(store.statistics[1]).toEqual(expected)

        store.newGame(222)
        expect(store.statistics[1]).toEqual(expected)
      })

      it('counts a win by auto-complete', async () => {
        const store = useGameStore()
        store.state = { ...oneMoveFromWinning(), elapsedSeconds: 240 }

        const done = store.autoComplete()
        await vi.advanceTimersByTimeAsync(10 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
        await done

        expect(store.statistics[1]).toMatchObject({ wins: 1, bestSeconds: 240 })
      })

      describe('new records', () => {
        const beatable = { ...EMPTY_STATISTICS, wins: 1, bestSeconds: 300, highScore: 900, fewestMoves: 0 }

        it('names what a win has beaten, until the next deal', () => {
          saveStatistics(1, beatable)
          const store = useGameStore()
          expect(store.newRecords).toEqual([])
          winNow(store, { elapsedSeconds: 240, score: 600 })
          expect(store.newRecords).toEqual(['time'])

          store.newGame(222)
          expect(store.newRecords).toEqual([])
        })

        it('does so for a win by auto-complete as well', async () => {
          saveStatistics(1, beatable)
          const store = useGameStore()
          store.state = { ...oneMoveFromWinning(), elapsedSeconds: 240 }

          const done = store.autoComplete()
          await vi.advanceTimersByTimeAsync(10 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
          await done

          expect(store.newRecords).toEqual(['time'])
        })

        it('compares with a record set in another tab', () => {
          const store = useGameStore()
          saveStatistics(1, { ...beatable, bestSeconds: 200 })
          winNow(store, { elapsedSeconds: 240, score: 600 })
          expect(store.newRecords).toEqual([])
        })
      })

      it('counts an abandoned game as a loss, but not a restart or an untouched deal', () => {
        const store = useGameStore()
        store.newGame(1)
        store.clickStock()
        store.restart()
        expect(store.statistics[1].losses).toBe(0)

        store.newGame(2)
        expect(store.statistics[1].losses).toBe(0)

        store.clickStock()
        store.newGame(3)
        expect(store.statistics[1].losses).toBe(1)
      })

      it('survives a reload', () => {
        const store = useGameStore()
        store.clickStock()
        store.newGame(2)

        openPage()
        expect(useGameStore().statistics[1].losses).toBe(1)
      })

      it('counts more games than the seed history keeps', () => {
        const store = useGameStore()
        for (let seed = 1; seed <= 8; seed++) {
          store.clickStock()
          store.newGame(seed)
        }
        expect(store.statistics[1].losses).toBe(8)
      })

      it('follows results recorded in another tab', () => {
        const store = useGameStore()
        saveStatistics(1, { ...EMPTY_STATISTICS, losses: 4 })
        window.dispatchEvent(new StorageEvent('storage', { key: STATISTICS_STORAGE_KEYS[1] }))
        expect(store.statistics[1].losses).toBe(4)

        store.clickStock()
        store.newGame(2)
        expect(store.statistics[1].losses).toBe(5)
      })
    })

    describe('game history', () => {
      it('keeps how each game ended, once, also after a reload', () => {
        vi.setSystemTime(new Date(2026, 11, 28, 9))
        const store = useGameStore()
        store.state = { ...oneMoveFromWinning(), seed: 111, elapsedSeconds: 240, score: 600 }
        store.move(winningMove)
        const win = {
          result: 'win',
          endedAt: Date.now(),
          seed: 111,
          score: 610,
          seconds: 240,
          moves: store.state.moveCount,
        }
        expect(store.gameHistory[1].wins).toEqual([win])
        expect(store.gameHistory[1].best.time).toEqual([{ value: 240, game: win }])

        store.newGame(222)
        store.clickStock()
        store.newGame(333)
        expect(store.gameHistory[1].wins).toHaveLength(1)
        expect(store.gameHistory[1].losses).toMatchObject([{ result: 'lose', seed: 222, moves: 1 }])

        const before = store.gameHistory
        openPage()
        expect(useGameStore().gameHistory).toEqual(before)
      })

      it('does not rank a replayed deal', () => {
        const store = useGameStore()
        store.state = { ...oneMoveFromWinning(), replayed: true }
        store.move(winningMove)
        expect(store.gameHistory[1].wins).toHaveLength(1)
        expect(store.gameHistory[1].best.time).toEqual([])
      })

      it('starts from the records set before there was a history', () => {
        saveStatistics(1, { ...EMPTY_STATISTICS, wins: 1, bestSeconds: 200, highScore: 900, fewestMoves: 0 })
        const store = useGameStore()
        expect(store.gameHistory[1].best.time).toEqual([{ value: 200, game: null }])
        store.state = { ...oneMoveFromWinning(), elapsedSeconds: 150 }
        store.move(winningMove)
        expect(store.gameHistory[1].best.time.map((entry) => entry.value)).toEqual([150, 200])
      })

      it('follows a game finished in another tab', () => {
        const store = useGameStore()
        const game = { result: 'lose', endedAt: 1, seed: 5, score: 0, seconds: 3, moves: 2 } as const
        saveGameHistory(1, { ...EMPTY_GAME_HISTORY, losses: [game] })
        window.dispatchEvent(new StorageEvent('storage', { key: GAME_HISTORY_STORAGE_KEYS[1] }))
        expect(store.gameHistory[1].losses).toEqual([game])

        store.clickStock()
        store.newGame(2)
        expect(store.gameHistory[1].losses).toHaveLength(2)
      })
    })

    describe('replayed deals, which set no records', () => {
      it('marks a seed that is only in the statistics by now', () => {
        const store = useGameStore()
        for (let seed = 1; seed <= 9; seed++) {
          store.newGame(seed)
          store.clickStock()
        }
        store.newGame(100)
        expect(store.seedHistory.some((entry) => entry.seed === 2)).toBe(false)
        store.newGame(2)
        expect(store.state.replayed).toBe(true)
      })

      it('marks a restarted game, also after a reload', () => {
        const store = useGameStore()
        store.newGame(42)
        expect(store.state.replayed).toBeUndefined()
        store.clickStock()
        store.restart()
        expect(store.state.replayed).toBe(true)
        store.clickStock()
        expect(store.state.replayed).toBe(true)

        openPage()
        expect(useGameStore().state.replayed).toBe(true)
      })

      it('stays marked when restarted again before the first move', () => {
        const store = useGameStore()
        store.clickStock()
        store.restart()
        store.restart()
        expect(store.state.replayed).toBe(true)
      })

      it('does not mark a deal restarted before it was touched', () => {
        const store = useGameStore()
        store.restart()
        expect(store.state.replayed).toBeUndefined()
      })

      it('marks a game restarted after undoing back to the start', () => {
        const store = useGameStore()
        store.clickStock()
        vi.advanceTimersByTime(2000)
        store.undo()
        expect(store.state.moveCount).toBe(0)

        store.restart()

        expect(store.state.replayed).toBe(true)
      })

      it('marks a seed that is still in the history, and no other', () => {
        const store = useGameStore()
        store.newGame(1)
        store.clickStock()
        store.newGame(2)
        expect(store.state.replayed).toBeUndefined()
        store.newGame(1)
        expect(store.state.replayed).toBe(true)
        store.newGame(3)
        expect(store.state.replayed).toBeUndefined()
      })

      it('marks the same seed entered again while playing it', () => {
        const store = useGameStore()
        store.newGame(1)
        store.clickStock()
        store.newGame(1)
        expect(store.state.replayed).toBe(true)
      })

      it('counts the win without touching the records', () => {
        const store = useGameStore()
        store.state = { ...oneMoveFromWinning(), replayed: true, elapsedSeconds: 5 }
        store.move(winningMove)
        expect(store.statistics[1]).toMatchObject({ wins: 1, bestSeconds: null, highScore: null })
      })
    })

    it('accumulates entries newest-first across multiple games', () => {
      const store = useGameStore()
      store.state = emptyState({ seed: 1, moveCount: 3, status: 'won' })

      store.newGame(2)
      store.state = emptyState({ seed: 2, moveCount: 3, status: 'playing' })
      store.newGame(3)

      expect(store.seedHistory).toEqual([
        { seed: 2, result: 'lose' },
        { seed: 1, result: 'win' },
      ])
    })
  })

  it('clickStock draws a card and enables undo', () => {
    const store = useGameStore()
    const stockBefore = store.state.stock.length

    store.clickStock()

    expect(store.state.waste).toHaveLength(1)
    expect(store.state.stock).toHaveLength(stockBefore - 1)
    expect(store.canUndo).toBe(true)
  })

  it('clickStock is a no-op when stock and waste are both empty', () => {
    const store = useGameStore()
    store.state = emptyState()
    const before = store.state

    store.clickStock()

    expect(store.state).toBe(before)
    expect(store.canUndo).toBe(false)
  })

  it('move rejects an illegal command without touching undo history', () => {
    const store = useGameStore()
    const before = store.state

    const command: MoveCommand = { from: { type: 'waste' }, to: { type: 'tableau', column: 0 } }
    store.move(command)

    expect(store.state).toBe(before)
    expect(store.canUndo).toBe(false)
  })

  it('move applies a legal command and enables undo', () => {
    const store = useGameStore()
    store.state = emptyState({ waste: [createCard('spades', 13, true)] })

    const command: MoveCommand = { from: { type: 'waste' }, to: { type: 'tableau', column: 0 } }
    store.move(command)

    expect(store.state.tableau[0]).toEqual([createCard('spades', 13, true)])
    expect(store.state.waste).toEqual([])
    expect(store.canUndo).toBe(true)
  })

  it('undo restores the exact prior state and clears when exhausted', () => {
    const store = useGameStore()
    store.state = emptyState({ waste: [createCard('spades', 13, true)] })
    const original = store.state

    store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
    expect(store.state).not.toBe(original)

    store.undo()

    expect(store.state).toEqual(original)
    expect(store.canUndo).toBe(false)
  })

  it('undo unwinds multiple moves in LIFO order', () => {
    const store = useGameStore()
    store.state = emptyState({
      stock: [createCard('clubs', 1, false), createCard('clubs', 2, false)],
    })
    const original = store.state

    store.clickStock()
    store.clickStock()
    expect(store.state.waste).toHaveLength(2)

    store.undo()
    store.undo()

    expect(store.state).toEqual(original)
  })

  it('undo is a no-op once history is exhausted', () => {
    const store = useGameStore()
    const before = store.state

    store.undo()

    expect(store.state).toBe(before)
  })

  it('caps undo history at MAX_UNDO_HISTORY entries', () => {
    const store = useGameStore()

    for (let i = 0; i < 101; i++) {
      store.clickStock()
    }

    let undoCount = 0
    while (store.canUndo) {
      store.undo()
      undoCount++
    }

    expect(undoCount).toBe(100)
  })

  describe('redo', () => {
    it('starts with no redo history', () => {
      const store = useGameStore()
      expect(store.canRedo).toBe(false)
    })

    it('replays a single undone card move exactly', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })

      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      const afterMove = store.state

      store.undo()
      expect(store.canRedo).toBe(true)

      store.redo()

      expect(store.state).toEqual(afterMove)
      expect(store.canRedo).toBe(false)
      expect(store.canUndo).toBe(true)
    })

    it('replays an undone stock draw exactly', () => {
      const store = useGameStore()
      store.state = emptyState({ stock: [createCard('clubs', 1, false)] })

      store.clickStock()
      const afterDraw = store.state

      store.undo()
      store.redo()

      expect(store.state).toEqual(afterDraw)
    })

    it('replays an undone multi-card tableau move exactly', () => {
      const store = useGameStore()
      store.state = emptyState({
        tableau: [
          [createCard('hearts', 6, true), createCard('clubs', 5, true)],
          [createCard('spades', 7, true)],
          [],
          [],
          [],
          [],
          [],
        ],
      })

      store.move({ from: { type: 'tableau', column: 0, cardIndex: 0 }, to: { type: 'tableau', column: 1 } })
      const afterMove = store.state
      expect(afterMove.tableau[1]).toHaveLength(3)

      store.undo()
      store.redo()

      expect(store.state).toEqual(afterMove)
    })

    it('replays an undone stock recycle (waste back to stock) exactly', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('clubs', 1, true), createCard('clubs', 2, true)] })

      store.clickStock()
      const afterRecycle = store.state
      expect(afterRecycle.stock).toHaveLength(2)
      expect(afterRecycle.waste).toHaveLength(0)

      store.undo()
      store.redo()

      expect(store.state).toEqual(afterRecycle)
    })

    it('replays an undone tableau-flip (revealing the new top card) exactly', () => {
      const store = useGameStore()
      store.state = emptyState({
        tableau: [
          [createCard('clubs', 9, false), createCard('spades', 13, true)],
          [],
          [],
          [],
          [],
          [],
          [],
        ],
      })

      // Only an empty column accepts a King — moves it off column 0
      // entirely, exposing (and auto-flipping) clubs-9 underneath.
      store.move({ from: { type: 'tableau', column: 0, cardIndex: 1 }, to: { type: 'tableau', column: 1 } })
      const afterFlip = store.state
      expect(afterFlip.tableau[0]).toEqual([createCard('clubs', 9, true)])

      store.undo()
      store.redo()

      expect(store.state).toEqual(afterFlip)
    })

    it('replays an undone move to a foundation exactly', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('hearts', 1, true)] })

      store.move({ from: { type: 'waste' }, to: { type: 'foundation', suit: 'hearts' } })
      const afterMove = store.state
      expect(afterMove.foundations.hearts).toEqual([createCard('hearts', 1, true)])

      store.undo()
      store.redo()

      expect(store.state).toEqual(afterMove)
    })

    it('replays multiple undone moves in order across consecutive redos', () => {
      const store = useGameStore()
      store.state = emptyState({
        stock: [createCard('clubs', 1, false), createCard('clubs', 2, false), createCard('clubs', 3, false)],
      })

      store.clickStock()
      const afterFirst = store.state
      store.clickStock()
      const afterSecond = store.state
      store.clickStock()
      const afterThird = store.state

      store.undo()
      store.undo()
      store.undo()
      expect(store.canRedo).toBe(true)

      store.redo()
      expect(store.state).toEqual(afterFirst)
      store.redo()
      expect(store.state).toEqual(afterSecond)
      store.redo()
      expect(store.state).toEqual(afterThird)
      expect(store.canRedo).toBe(false)
    })

    it('allows undoing again after a redo', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })
      const original = store.state

      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      const afterMove = store.state

      store.undo()
      store.redo()
      expect(store.state).toEqual(afterMove)

      store.undo()

      expect(store.state).toEqual(original)
    })

    it('discards all redo history once a new move is made after an undo', () => {
      const store = useGameStore()
      store.state = emptyState({
        stock: [createCard('clubs', 1, false), createCard('clubs', 2, false)],
      })

      store.clickStock()
      store.undo()
      expect(store.canRedo).toBe(true)

      // A genuinely new forward action, not a redo.
      store.clickStock()

      expect(store.canRedo).toBe(false)
    })

    it('discards all redo history once a new auto-complete cascade runs after an undo', async () => {
      const store = useGameStore()
      store.state = emptyState({
        foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
        tableau: [[createCard('clubs', 5, true)], [], [], [], [], [], []],
      })

      store.move({ from: { type: 'tableau', column: 0, cardIndex: 0 }, to: { type: 'foundation', suit: 'clubs' } })
      store.undo()
      // Clears undo()'s own animation lock so autoComplete's isAnimating
      // guard doesn't reject it as a no-op immediately below.
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      expect(store.canRedo).toBe(true)
      expect(store.canAutoComplete).toBe(true)

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      expect(store.canRedo).toBe(false)
    })

    it('does not discard redo history across pause/resume', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })

      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      store.undo()
      expect(store.canRedo).toBe(true)

      store.pause()
      store.resume()

      expect(store.canRedo).toBe(true)
    })

    it('clears both undo and redo history on newGame', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })

      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      store.undo()
      expect(store.canUndo).toBe(false)
      expect(store.canRedo).toBe(true)

      store.newGame(1)

      expect(store.canUndo).toBe(false)
      expect(store.canRedo).toBe(false)
    })

    it('redo is a no-op once redo history is exhausted', () => {
      const store = useGameStore()
      const before = store.state

      store.redo()

      expect(store.state).toBe(before)
    })

    it('is unavailable while paused, even with redo history present', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })

      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      store.undo()
      expect(store.canRedo).toBe(true)

      store.pause()

      expect(store.canRedo).toBe(false)
    })

    it('does not double-count score or moveCount across an undo/redo round trip', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('hearts', 1, true)] })

      store.move({ from: { type: 'waste' }, to: { type: 'foundation', suit: 'hearts' } })
      const scoreAfterMove = store.state.score
      const movesAfterMove = store.state.moveCount

      store.undo()
      store.redo()

      expect(store.state.score).toBe(scoreAfterMove)
      expect(store.state.moveCount).toBe(movesAfterMove)
    })

    it('persists the redone state, and does not persist undo/redo history itself', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })

      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      const afterMove = store.state
      store.undo()
      store.redo()

      expect(readPersistedState()).toEqual(afterMove)
    })

    it('reload (a fresh store instance) always starts with empty undo and redo history', () => {
      const first = useGameStore()
      first.state = emptyState({ waste: [createCard('spades', 13, true)] })
      first.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      first.undo()
      expect(first.canRedo).toBe(true)

      // Simulates a reload: a brand-new store instance loading from
      // whatever was persisted, same as restoring a saved game elsewhere
      // in this file.
      openPage()
      const second = useGameStore()

      expect(second.canUndo).toBe(false)
      expect(second.canRedo).toBe(false)
    })

    it('does not register redo() itself as a new undoable action', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })
      const original = store.state

      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      store.undo()
      store.redo()

      // One undo step to get back to `original` — not two, which would
      // happen if redo() had pushed an extra, spurious history entry on
      // top of the one it legitimately pushes to make itself undoable.
      store.undo()
      expect(store.state).toEqual(original)
      expect(store.canUndo).toBe(false)
    })
  })

  it('restores a previously saved game on creation instead of starting fresh', () => {
    const saved = createInitialGameState(777)
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: saved, savedAt: 0 }))

    const store = useGameStore()

    expect(store.state).toEqual(saved)
  })

  it('starts a fresh game when there is nothing valid to restore', () => {
    const store = useGameStore()
    expect(isCompleteUniqueDeck(allCards(store.state))).toBe(true)
  })

  it('persists to localStorage after a successful move', () => {
    const store = useGameStore()
    store.state = emptyState({ waste: [createCard('spades', 13, true)] })

    store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })

    expect(readPersistedState()).toEqual(store.state)
  })

  it('persists a fresh newGame, overwriting any previous save', () => {
    const store = useGameStore()
    store.newGame(555)

    expect(loadGame()).toEqual({ status: 'restored', state: store.state })
  })

  it('persists the restored state after an undo', () => {
    const store = useGameStore()
    store.state = emptyState({ waste: [createCard('spades', 13, true)] })
    const original = store.state

    store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
    store.undo()

    expect(readPersistedState()).toEqual(original)
  })

  it('does not persist a rejected, no-op action', () => {
    const store = useGameStore()
    store.newGame(1)
    const savedAfterNewGame = loadGame()

    store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })

    expect(loadGame()).toEqual(savedAfterNewGame)
  })

  describe('restoreFailed', () => {
    it('is set when a broken save was replaced by a fresh, playable game', () => {
      localStorage.setItem(STORAGE_KEY, '{not valid json')

      const store = useGameStore()

      expect(store.restoreFailed).toBe(true)
      expect(store.state.moveCount).toBe(0)
      expect(isCompleteUniqueDeck(allCards(store.state))).toBe(true)
    })

    it('stays false on a first visit and after a successful restore', () => {
      const store = useGameStore()
      expect(store.restoreFailed).toBe(false)
      store.clickStock()

      openPage()
      const reloaded = useGameStore()
      expect(reloaded.state.moveCount).toBe(1)
      expect(reloaded.restoreFailed).toBe(false)
    })

    it('survives moves, and clears once the player starts another game', () => {
      localStorage.setItem(STORAGE_KEY, '{not valid json')
      const store = useGameStore()

      store.clickStock()
      expect(store.restoreFailed).toBe(true)

      store.newGame()
      expect(store.restoreFailed).toBe(false)
    })
  })

  describe('which deals come up', () => {
    const isWinnable = (seed: number) => isListedAsWinnable(seed, 1)
    // What Math.random() has to give for this seed to be picked.
    const chanceOf = (seed: number) => (seed - FIRST_SEED[1] + 0.5) / SEED_COUNT
    const winnable = Array.from({ length: 100 }, (_, index) => FIRST_SEED[1] + index).filter(isWinnable)

    function pickNext(...seeds: number[]) {
      const random = vi.spyOn(Math, 'random')
      for (const seed of seeds) random.mockReturnValueOnce(chanceOf(seed))
    }

    afterEach(() => vi.restoreAllMocks())

    function dealMany(store: ReturnType<typeof useGameStore>) {
      return Array.from({ length: 200 }, () => {
        store.newGame()
        return store.state.seed
      })
    }

    it('are winnable ones unless the player wants any', () => {
      const store = useGameStore()

      expect(isWinnable(store.state.seed)).toBe(true)
      expect(dealMany(store).every(isWinnable)).toBe(true)

      const onBoard = store.state
      useSettingsStore().setWinnableDeals(false)
      expect(store.state).toBe(onBoard)
      const seeds = dealMany(store)
      expect(seeds.filter(isWinnable).length).toBeLessThan(5)
      expect(Math.max(...seeds)).toBeGreaterThan(0x80000000)
    })

    it('are winnable ones again once switched back, without a reload', () => {
      const store = useGameStore()
      useSettingsStore().setWinnableDeals(false)
      store.newGame()
      useSettingsStore().setWinnableDeals(true)

      expect(dealMany(store).every(isWinnable)).toBe(true)
    })

    it('follow the setting from the first one on', () => {
      useSettingsStore().setWinnableDeals(false)
      const seeds = Array.from({ length: 20 }, () => {
        localStorage.removeItem(STORAGE_KEY)
        openPage()
        return useGameStore().state.seed
      })

      expect(seeds.filter(isWinnable).length).toBeLessThan(3)
    })

    it('are the ones asked for, winnable or not', () => {
      const store = useGameStore()
      store.newGame(5)
      expect(store.state.seed).toBe(5)
      store.clickStock()
      store.restart()
      expect(store.state.seed).toBe(5)
      store.playDailyDeal()
      expect(store.state.seed).toBeLessThan(FIRST_SEED[1])
      expect(store.state.daily).toBeDefined()
    })

    it('are not the one on the board, nor one that was played before', () => {
      const [first, second, third] = winnable
      const store = useGameStore()
      store.newGame(first)
      store.clickStock()
      store.newGame(second)

      pickNext(second, first, third)
      store.newGame()

      expect(store.state.seed).toBe(third)
      expect(store.state.replayed).toBeUndefined()
    })

    it('are not one that only the best results still know', () => {
      const [first, second] = winnable
      const game = { result: 'win' as const, endedAt: 1, seed: first, score: 1, seconds: 1, moves: 1 }
      saveGameHistory(1, { ...EMPTY_GAME_HISTORY, best: { ...EMPTY_GAME_HISTORY.best, score: [{ value: 1, game }] } })

      pickNext(first, second)
      // The very first deal too.
      expect(useGameStore().state.seed).toBe(second)
    })
  })

  describe('drawing three cards at a time', () => {
    const drawThree = (value = true) => useSettingsStore().setDrawThree(value)

    it('starts with the next new game, not on the board', () => {
      const store = useGameStore()
      const onBoard = store.state
      drawThree()
      expect(store.state).toBe(onBoard)
      store.clickStock()
      expect(store.state.waste).toHaveLength(1)

      store.newGame()
      store.clickStock()
      expect(store.state.waste).toHaveLength(3)

      drawThree(false)
      store.clickStock()
      expect(store.state.waste).toHaveLength(6)
      store.newGame()
      store.clickStock()
      expect(store.state.waste).toHaveLength(1)
    })

    it('goes for the very first deal and for a chosen seed too', () => {
      drawThree()
      const store = useGameStore()
      expect(store.state.drawCount).toBe(3)
      store.newGame(5)
      expect(store.state).toMatchObject({ seed: 5, drawCount: 3 })
    })

    it('deals what can be won that way', () => {
      drawThree()
      const store = useGameStore()
      for (let i = 0; i < 100; i++) {
        expect(isListedAsWinnable(store.state.seed, 3), String(store.state.seed)).toBe(true)
        store.newGame()
      }
    })

    it('stays as it is on a restart, an undo and a reload', () => {
      const store = useGameStore()
      drawThree()
      store.newGame()
      drawThree(false)
      store.clickStock()
      store.undo()
      store.clickStock()
      expect(store.state.waste).toHaveLength(3)
      store.restart()
      store.clickStock()
      expect(store.state.waste).toHaveLength(3)

      openPage()
      const reloaded = useGameStore()
      reloaded.clickStock()
      expect(reloaded.state.waste).toHaveLength(6)
    })

    it('never changes a daily deal, also when that is restarted', () => {
      drawThree()
      const store = useGameStore()
      store.playDailyDeal()
      store.clickStock()
      expect(store.state.waste).toHaveLength(1)
      store.restart()
      store.clickStock()
      expect(store.state.waste).toHaveLength(1)
    })

    it('keeps its results apart', () => {
      saveStatistics(1, { ...EMPTY_STATISTICS, wins: 4, currentStreak: 4, bestStreak: 4, highScore: 9000, fewestMoves: 1 })
      const store = useGameStore()
      const [statisticsOf1, historyOf1] = [store.statistics[1], store.gameHistory[1]]

      store.state = { ...oneMoveFromWinning(), drawCount: 3, seed: 77 }
      store.move(winningMove)
      // The first win: there is nothing to beat yet.
      expect(store.newRecords).toEqual([])
      expect(store.statistics[3]).toMatchObject({ wins: 1, bestStreak: 1 })
      expect(store.gameHistory[3].wins).toMatchObject([{ seed: 77 }])
      expect(store.statistics[1]).toEqual(statisticsOf1)
      expect(store.gameHistory[1]).toEqual(historyOf1)

      drawThree()
      store.newGame()
      store.clickStock()
      drawThree(false)
      store.newGame()
      expect(store.statistics[3].losses).toBe(1)
      expect(store.statistics[1].losses).toBe(0)

      const saved = [store.statistics, store.gameHistory]
      openPage()
      expect([useGameStore().statistics, useGameStore().gameHistory]).toEqual(saved)
    })

    it('knows a deal that was played with one card, and the other way round', () => {
      const store = useGameStore()
      store.newGame(5)
      store.clickStock()
      for (let seed = 100; seed < 107; seed++) {
        store.newGame(seed)
        store.clickStock()
      }
      drawThree()
      store.newGame(5) // off the list of recent seeds by now
      expect(store.state.replayed).toBe(true)
      store.newGame(6)
      store.clickStock()
      drawThree(false)
      for (let seed = 200; seed < 207; seed++) {
        store.newGame(seed)
        store.clickStock()
      }
      store.newGame(6)
      expect(store.state.replayed).toBe(true)
    })

    it('is no longer a new player who has only played like this', () => {
      saveStatistics(3, { ...EMPTY_STATISTICS, losses: 1 })
      expect(useGameStore().isNewPlayer).toBe(false)
    })

    it('follows the results of another tab', () => {
      const store = useGameStore()
      const game = { result: 'lose', endedAt: 1, seed: 5, score: 0, seconds: 3, moves: 2 } as const
      saveStatistics(3, { ...EMPTY_STATISTICS, losses: 4 })
      saveGameHistory(3, { ...EMPTY_GAME_HISTORY, losses: [game] })
      window.dispatchEvent(new StorageEvent('storage', { key: STATISTICS_STORAGE_KEYS[3] }))
      window.dispatchEvent(new StorageEvent('storage', { key: GAME_HISTORY_STORAGE_KEYS[3] }))
      expect(store.statistics[3].losses).toBe(4)
      expect(store.gameHistory[3].losses).toEqual([game])
      expect(store.statistics[1].losses).toBe(0)
      expect(store.gameHistory[1].losses).toEqual([])
    })

    it('only offers Auto on a board that it can win', async () => {
      const spades = (...ranks: Rank[]) => ranks.map((rank) => createCard('spades', rank, false))
      const complete = (suit: Suit) => RANKS.map((rank) => createCard(suit, rank, true))
      const foundations = { clubs: complete('clubs'), diamonds: complete('diamonds'), hearts: complete('hearts') }
      const board = (ranks: Rank[]) =>
        emptyState({
          drawCount: 3,
          stock: spades(...ranks),
          foundations: { ...foundations, spades: RANKS.slice(0, 13 - ranks.length).map((rank) => createCard('spades', rank, true)) },
        })
      const store = useGameStore()

      // From the top: jack, king, queen. No column takes the queen off them.
      store.state = board([12, 13, 11])
      expect(store.canAutoComplete).toBe(false)
      const before = store.state
      await store.autoComplete()
      expect(store.state).toBe(before)

      // From the top: king, queen, jack.
      store.state = board([11, 12, 13])
      expect(store.canAutoComplete).toBe(true)
      store.pause()
      expect(store.canAutoComplete).toBe(false)
      expect(store.isFinishable).toBe(true)
      store.resume()

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(10 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done
      expect(store.isWon).toBe(true)
      expect(store.statistics[3].wins).toBe(1)
    })
  })

  describe('saveFailed', () => {
    it('is false until a save fails, and clears once one succeeds again', () => {
      const store = useGameStore()
      store.clickStock()
      expect(store.saveFailed).toBe(false)

      const broken = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota exceeded')
      })
      store.clickStock()
      expect(store.saveFailed).toBe(true)
      // Non-fatal: the move itself still went through.
      expect(store.state.moveCount).toBe(2)

      broken.mockRestore()
      store.clickStock()
      expect(store.saveFailed).toBe(false)
    })
  })

  describe('timer and pause', () => {
    it('increments elapsedSeconds once per second once a move has been made', () => {
      const store = useGameStore()
      store.state = emptyState({ stock: [createCard('clubs', 1, false)] })
      store.clickStock()

      vi.advanceTimersByTime(3000)

      expect(store.state.elapsedSeconds).toBe(3)
    })

    it('does not start ticking until the first card actually moves', () => {
      const store = useGameStore()
      store.state = emptyState({ stock: [createCard('clubs', 1, false)] })
      expect(store.state.moveCount).toBe(0)

      vi.advanceTimersByTime(5000)
      expect(store.state.elapsedSeconds).toBe(0)

      store.clickStock()
      expect(store.state.moveCount).toBe(1)

      vi.advanceTimersByTime(2000)
      expect(store.state.elapsedSeconds).toBe(2)
    })

    it('pause stops the timer, sets status, and does not touch undo history', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })
      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      expect(store.canUndo).toBe(true)

      store.pause()
      const elapsedAtPause = store.state.elapsedSeconds

      expect(store.state.status).toBe('paused')
      expect(store.canUndo).toBe(false)

      vi.advanceTimersByTime(5000)

      expect(store.state.elapsedSeconds).toBe(elapsedAtPause)
    })

    it('resume restarts the timer and restores playing status', () => {
      const store = useGameStore()
      store.state = emptyState({ moveCount: 1 })
      store.pause()

      store.resume()
      expect(store.state.status).toBe('playing')

      vi.advanceTimersByTime(2000)
      expect(store.state.elapsedSeconds).toBe(2)
    })

    it('pause is a no-op when not playing, resume is a no-op when not paused', () => {
      const store = useGameStore()
      store.state = emptyState()

      store.resume()
      expect(store.state.status).toBe('playing')

      store.pause()
      const paused = store.state
      store.pause()
      expect(store.state).toBe(paused)
    })

    it('stops the timer once the game is won', () => {
      const store = useGameStore()

      // Win by completing the last foundation (hearts) via a real move.
      store.state = emptyState({
        foundations: {
          clubs: RANKS.map((rank) => createCard('clubs', rank, true)),
          diamonds: RANKS.map((rank) => createCard('diamonds', rank, true)),
          spades: RANKS.map((rank) => createCard('spades', rank, true)),
          hearts: RANKS.slice(0, 12).map((rank) => createCard('hearts', rank, true)),
        },
        tableau: [[createCard('hearts', 13, true)], [], [], [], [], [], []],
      })

      store.move({ from: { type: 'tableau', column: 0, cardIndex: 0 }, to: { type: 'foundation', suit: 'hearts' } })

      expect(store.isWon).toBe(true)
      const elapsedAtWin = store.state.elapsedSeconds

      vi.advanceTimersByTime(5000)

      expect(store.state.elapsedSeconds).toBe(elapsedAtWin)
    })

    it('undo and redo keep the current elapsed time instead of rewinding it', () => {
      const store = useGameStore()
      store.state = emptyState({
        stock: [createCard('clubs', 1, false), createCard('clubs', 2, false)],
      })
      store.clickStock()
      vi.advanceTimersByTime(3000)
      store.clickStock()
      vi.advanceTimersByTime(4000)
      expect(store.state.elapsedSeconds).toBe(7)

      store.undo()
      expect(store.state.moveCount).toBe(1)
      expect(store.state.elapsedSeconds).toBe(7)
      expect(readPersistedState()?.elapsedSeconds).toBe(7)

      vi.advanceTimersByTime(2000)
      store.redo()
      expect(store.state.moveCount).toBe(2)
      expect(store.state.elapsedSeconds).toBe(9)
      expect(readPersistedState()?.elapsedSeconds).toBe(9)
    })

    it('keeps the clock running after undoing all the way back to the initial deal', () => {
      const store = useGameStore()
      store.state = emptyState({ stock: [createCard('clubs', 1, false)] })
      store.clickStock()
      vi.advanceTimersByTime(3000)

      store.undo()
      expect(store.state.moveCount).toBe(0)
      vi.advanceTimersByTime(2000)

      expect(store.state.elapsedSeconds).toBe(5)
    })

    it('persists periodically rather than on every tick', () => {
      const store = useGameStore()
      store.state = emptyState({ stock: [createCard('clubs', 1, false)] })
      store.clickStock()

      vi.advanceTimersByTime(9000)
      expect(readPersistedState()?.elapsedSeconds ?? 0).toBe(0)

      vi.advanceTimersByTime(1000)
      expect(readPersistedState()?.elapsedSeconds).toBe(10)
    })

    it('keeps the clock going through auto-complete, at its usual pace', async () => {
      const store = useGameStore()
      store.state = emptyState({
        foundations: {
          clubs: [createCard('clubs', 4, true)],
          diamonds: [createCard('diamonds', 2, true)],
          hearts: [],
          spades: [createCard('spades', 6, true)],
        },
        tableau: [
          [createCard('clubs', 5, true)],
          [createCard('diamonds', 3, true)],
          [createCard('hearts', 1, true)],
          [createCard('spades', 7, true)],
          [],
          [],
          [],
        ],
        moveCount: 1,
      })
      // Directly assigning store.state (as opposed to going through a real
      // action) bypasses syncTimer()'s re-evaluation — pause/resume forces
      // it to notice moveCount is already > 0 and actually start ticking.
      store.pause()
      store.resume()
      // Get the clock ticking with a nonzero baseline before the cascade.
      vi.advanceTimersByTime(3000)
      const elapsedBefore = store.state.elapsedSeconds
      expect(elapsedBefore).toBe(3)

      const done = store.autoComplete()
      // Four cards take less than a second. That is not a second yet, but
      // the next one comes when it would have come anyway.
      const cascadeMs = 4 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS
      await vi.advanceTimersByTimeAsync(cascadeMs)
      await done
      expect(store.state.score).toBe(40)
      expect(store.state.elapsedSeconds).toBe(elapsedBefore)

      vi.advanceTimersByTime(999 - cascadeMs)
      expect(store.state.elapsedSeconds).toBe(elapsedBefore)
      vi.advanceTimersByTime(1)
      expect(store.state.elapsedSeconds).toBe(elapsedBefore + 1)
    })

    it('counts every second of auto-complete, and stops at the last card', async () => {
      const descendingRanks = [...RANKS].reverse()
      const store = useGameStore()
      store.state = emptyState({
        tableau: [
          descendingRanks.map((rank) => createCard('clubs', rank, true)),
          descendingRanks.map((rank) => createCard('diamonds', rank, true)),
          descendingRanks.map((rank) => createCard('hearts', rank, true)),
          descendingRanks.map((rank) => createCard('spades', rank, true)),
          [],
          [],
          [],
        ],
        moveCount: 1,
      })
      store.pause()
      store.resume()
      vi.advanceTimersByTime(5000)
      const elapsedBefore = store.state.elapsedSeconds
      expect(elapsedBefore).toBe(5)

      const done = store.autoComplete()
      // Never faster than real time, and never set back by the next card.
      for (let ms = 100; ms < 51 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS; ms += 100) {
        await vi.advanceTimersByTimeAsync(100)
        expect(store.state.elapsedSeconds).toBe(elapsedBefore + Math.floor(ms / 1000))
      }
      expect(store.isWon).toBe(false)
      await vi.advanceTimersByTimeAsync(2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      const seconds = elapsedBefore + Math.floor((51 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS) / 1000)
      expect(store.isWon).toBe(true)
      expect(store.state.elapsedSeconds).toBe(seconds)
      expect(store.statistics[1].bestSeconds).toBe(seconds)

      // Stays stopped after a win, same as a manual winning move already does.
      vi.advanceTimersByTime(5000)
      expect(store.state.elapsedSeconds).toBe(seconds)
    })

    it('does not count a pause in the middle of auto-complete', async () => {
      const store = useGameStore()
      store.state = emptyState({
        foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
        tableau: [
          [createCard('clubs', 5, true)],
          [createCard('hearts', 1, true)],
          [],
          [],
          [],
          [],
          [],
        ],
        moveCount: 1,
      })
      store.pause()
      store.resume()
      vi.advanceTimersByTime(3000)
      const elapsedBefore = store.state.elapsedSeconds
      expect(elapsedBefore).toBe(3)

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(1) // let step 1 (clubs-5) land

      store.pause()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(store.state.elapsedSeconds).toBe(elapsedBefore)

      store.resume()
      await vi.advanceTimersByTimeAsync(2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done
      expect(store.state.foundations.hearts).toEqual([createCard('hearts', 1, true)])
      expect(store.state.elapsedSeconds).toBe(elapsedBefore)

      vi.advanceTimersByTime(1000 - 2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      expect(store.state.elapsedSeconds).toBe(elapsedBefore + 1)
    })
  })

  describe('pausing when the player leaves', () => {
    function setVisibility(visibility: DocumentVisibilityState) {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility)
      document.dispatchEvent(new Event('visibilitychange'))
    }
    const switchTab = () => setVisibility('hidden')
    const switchApp = () => window.dispatchEvent(new Event('blur'))
    function comeBack() {
      setVisibility('visible')
      window.dispatchEvent(new Event('focus'))
    }
    const ways: [string, () => void][] = [
      ['another tab', switchTab],
      ['another app, with the page still in view', switchApp],
    ]

    let store: ReturnType<typeof useGameStore>
    beforeEach(() => {
      store = useGameStore()
      store.newGame(7)
    })
    afterEach(() => {
      store.$dispose()
      vi.restoreAllMocks()
    })

    it.each(ways)('pauses for %s, and stays paused until the player resumes', (_, leave) => {
      store.clickStock()
      vi.advanceTimersByTime(3000)

      leave()
      expect(store.state.status).toBe('paused')
      expect(readPersistedState()).toMatchObject({ status: 'paused', elapsedSeconds: 3 })

      vi.advanceTimersByTime(60_000)
      comeBack()
      vi.advanceTimersByTime(5000)
      expect(store.state).toMatchObject({ status: 'paused', elapsedSeconds: 3 })

      store.resume()
      vi.advanceTimersByTime(2000)
      expect(store.state).toMatchObject({ status: 'playing', elapsedSeconds: 5 })
      expect(store.canUndo).toBe(true)
    })

    it('keeps playing when Tab moves the focus past the end of the page', () => {
      const press = (type: string, init: KeyboardEventInit) => window.dispatchEvent(new KeyboardEvent(type, init))
      store.clickStock()

      press('keydown', { key: 'Tab' })
      switchApp()
      expect(store.state.status).toBe('playing')

      // Only for that one step: leaving later on still counts...
      comeBack()
      switchApp()
      expect(store.state.status).toBe('paused')
      store.resume()

      // ...as it does once Tab has been released inside the page...
      press('keydown', { key: 'Tab' })
      press('keyup', { key: 'Tab' })
      switchApp()
      expect(store.state.status).toBe('paused')
      store.resume()

      // ...or when Tab is part of the system's shortcut for switching apps.
      press('keydown', { key: 'Tab', altKey: true })
      switchApp()
      expect(store.state.status).toBe('paused')
    })

    it.each(ways)('leaves a deal nobody has played yet alone (%s)', (_, leave) => {
      leave()
      expect(store.state.status).toBe('playing')
    })

    it.each(ways)('holds auto-complete for %s, and finishes it when the player resumes', async (_, leave) => {
      store.state = emptyState({
        foundations: {
          clubs: RANKS.map((rank) => createCard('clubs', rank, true)),
          diamonds: RANKS.map((rank) => createCard('diamonds', rank, true)),
          spades: RANKS.map((rank) => createCard('spades', rank, true)),
          hearts: RANKS.slice(0, 11).map((rank) => createCard('hearts', rank, true)),
        },
        tableau: [[createCard('hearts', 13, true), createCard('hearts', 12, true)], [], [], [], [], [], []],
        moveCount: 90,
        elapsedSeconds: 60,
      })
      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(1)

      leave()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(store.state).toMatchObject({ status: 'paused', elapsedSeconds: 60 })
      expect(store.state.foundations.hearts).toHaveLength(12)

      comeBack()
      store.resume()
      await vi.advanceTimersByTimeAsync(3 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done
      expect(store.state).toMatchObject({ status: 'won', elapsedSeconds: 60 })

      leave()
      expect(store.state.status).toBe('won')
    })
  })

  describe('while a dialog from the menu is open', () => {
    let store: ReturnType<typeof useGameStore>
    beforeEach(() => {
      store = useGameStore()
      store.newGame(7)
    })
    afterEach(() => {
      store.$dispose()
      vi.restoreAllMocks()
    })

    it('stops the clock, and goes on by itself once the dialog is closed', () => {
      store.clickStock()
      vi.advanceTimersByTime(3000)

      store.pauseForDialog()
      vi.advanceTimersByTime(60_000)
      // Saved as a pause: the page may be gone before the dialog is closed.
      expect(readPersistedState()).toMatchObject({ status: 'paused', elapsedSeconds: 3 })
      expect(store.state).toMatchObject({ status: 'paused', elapsedSeconds: 3 })

      store.resumeAfterDialog()
      vi.advanceTimersByTime(2000)
      expect(store.state).toMatchObject({ status: 'playing', elapsedSeconds: 5 })
      expect(store.canUndo).toBe(true)
    })

    it('leaves a game paused that the player had paused', () => {
      store.clickStock()
      store.pause()
      store.pauseForDialog()
      store.resumeAfterDialog()
      expect(store.state.status).toBe('paused')
    })

    it('leaves a deal nobody has played yet alone', () => {
      store.pauseForDialog()
      expect(store.state.status).toBe('playing')
      store.resumeAfterDialog()
      vi.advanceTimersByTime(5000)
      expect(store.state).toMatchObject({ status: 'playing', elapsedSeconds: 0 })
    })

    it('does not resume a pause that came after the dialog', () => {
      store.clickStock()
      store.pauseForDialog()
      store.resumeAfterDialog()
      store.pause()
      store.resumeAfterDialog()
      expect(store.state.status).toBe('paused')
    })

    it('has nothing left to resume after a new game was started from it', () => {
      store.clickStock()
      store.pauseForDialog()
      store.newGame(8)
      store.clickStock()
      store.pause()
      store.resumeAfterDialog()
      expect(store.state).toMatchObject({ seed: 8, status: 'paused' })
    })

    it('goes on once closed, even if the player was away meanwhile', () => {
      store.clickStock()
      store.pauseForDialog()
      window.dispatchEvent(new Event('blur'))
      vi.advanceTimersByTime(5000)
      window.dispatchEvent(new Event('focus'))
      expect(store.state).toMatchObject({ status: 'paused', elapsedSeconds: 0 })
      store.resumeAfterDialog()
      expect(store.state.status).toBe('playing')
    })
  })

  describe('autoComplete', () => {
    const descendingRanks = [...RANKS].reverse()

    it('is unavailable while any tableau card is face down, but not because of the stock/waste', () => {
      const store = useGameStore()
      store.state = emptyState({
        tableau: [[createCard('clubs', 5, false)], [], [], [], [], [], []],
      })
      expect(store.canAutoComplete).toBe(false)

      store.state = emptyState({
        stock: [createCard('clubs', 1, false)],
        waste: [createCard('spades', 1, true)],
        tableau: [[createCard('clubs', 5, true)], [], [], [], [], [], []],
      })
      expect(store.canAutoComplete).toBe(true)
    })

    it('cascades every card to its foundation, one at a time, as a single undo step', async () => {
      const store = useGameStore()
      store.state = emptyState({
        tableau: [
          descendingRanks.map((rank) => createCard('clubs', rank, true)),
          descendingRanks.map((rank) => createCard('diamonds', rank, true)),
          descendingRanks.map((rank) => createCard('hearts', rank, true)),
          descendingRanks.map((rank) => createCard('spades', rank, true)),
          [],
          [],
          [],
        ],
      })
      const original = store.state
      expect(store.canAutoComplete).toBe(true)

      const done = store.autoComplete()

      // Every card must move (all 52), so the cascade isn't finished yet —
      // and per the single-undo-step contract, nothing should be
      // persisted/undo-able until the very last step lands.
      expect(store.isAnimating).toBe(true)
      expect(store.isWon).toBe(false)
      expect(store.canUndo).toBe(false)

      await vi.advanceTimersByTimeAsync(52 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      expect(store.isAnimating).toBe(false)
      expect(store.isWon).toBe(true)
      expect(store.state.foundations.hearts).toHaveLength(13)

      const seconds = store.state.elapsedSeconds
      expect(seconds).toBeGreaterThan(0)
      store.undo()

      expect(store.state).toEqual({ ...original, elapsedSeconds: seconds })
      expect(store.canUndo).toBe(false)
    })

    it('animates one card at a time, not the whole cascade at once', async () => {
      const store = useGameStore()
      store.state = emptyState({
        foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
        tableau: [
          [createCard('clubs', 5, true)],
          [createCard('hearts', 1, true)],
          [],
          [],
          [],
          [],
          [],
        ],
      })

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(1)

      // First tick: only clubs-5 has moved so far — hearts-1 is still
      // sitting in its original column, not already relocated.
      expect(store.state.foundations.clubs).toEqual([
        createCard('clubs', 4, true),
        createCard('clubs', 5, true),
      ])
      expect(store.state.tableau[1]).toEqual([createCard('hearts', 1, true)])

      await vi.advanceTimersByTimeAsync(2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      expect(store.state.foundations.hearts).toEqual([createCard('hearts', 1, true)])
      expect(store.state.tableau[1]).toEqual([])
    })

    it('flags isAutoCompleting only for the duration of the cascade', async () => {
      const store = useGameStore()
      store.state = emptyState({
        foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
        tableau: [[createCard('clubs', 5, true)], [], [], [], [], [], []],
      })
      expect(store.isAutoCompleting).toBe(false)

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(1)
      expect(store.isAutoCompleting).toBe(true)

      await vi.advanceTimersByTimeAsync(AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      expect(store.isAutoCompleting).toBe(false)
    })

    it('is a no-op when unavailable', async () => {
      const store = useGameStore()
      store.state = emptyState({
        tableau: [[createCard('clubs', 5, false)], [], [], [], [], [], []],
      })
      const before = store.state

      await store.autoComplete()

      expect(store.state).toBe(before)
      expect(store.canUndo).toBe(false)
    })

    it('ignores a second trigger while a cascade is already in progress', async () => {
      const store = useGameStore()
      store.state = emptyState({
        foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
        tableau: [
          [createCard('clubs', 5, true)],
          [createCard('hearts', 1, true)],
          [],
          [],
          [],
          [],
          [],
        ],
      })

      const first = store.autoComplete()
      const second = store.autoComplete() // re-entrant call: must be a no-op
      await vi.advanceTimersByTimeAsync(2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await first
      await second

      expect(store.state.foundations.clubs).toEqual([
        createCard('clubs', 4, true),
        createCard('clubs', 5, true),
      ])
      expect(store.state.foundations.hearts).toEqual([createCard('hearts', 1, true)])
      // Exactly one undo step for the whole cascade — a re-entrant second
      // run would have pushed a second (empty) history entry.
      store.undo()
      expect(store.canUndo).toBe(false)
    })

    it('abandons the cascade if a new game starts mid-sequence, without resurrecting stale cards', async () => {
      const store = useGameStore()
      store.state = emptyState({
        foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
        tableau: [
          [createCard('clubs', 5, true)],
          [createCard('hearts', 1, true)],
          [],
          [],
          [],
          [],
          [],
        ],
      })

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(1) // let the first step land

      store.newGame(999)
      const freshState = store.state
      expect(freshState.seed).toBe(999)

      await vi.advanceTimersByTimeAsync(2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      // The abandoned cascade's remaining step (hearts-1) must never be
      // applied on top of the fresh deal.
      expect(store.state).toBe(freshState)
      expect(store.isAnimating).toBe(false)
      expect(store.isAutoCompleting).toBe(false)
    })

    it('holds a paused cascade still — the next already-scheduled step never lands while paused', async () => {
      const store = useGameStore()
      store.state = emptyState({
        foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
        tableau: [
          [createCard('clubs', 5, true)],
          [createCard('hearts', 1, true)],
          [],
          [],
          [],
          [],
          [],
        ],
      })

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(1) // let step 1 (clubs-5) land
      expect(store.state.foundations.clubs).toEqual([
        createCard('clubs', 4, true),
        createCard('clubs', 5, true),
      ])
      expect(store.state.tableau[1]).toEqual([createCard('hearts', 1, true)])

      store.pause()
      expect(store.state.status).toBe('paused')

      // Advance well past when step 2 would have landed if the pause
      // hadn't actually taken hold — it must still be exactly one card in.
      await vi.advanceTimersByTimeAsync(10 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      expect(store.state.status).toBe('paused')
      expect(store.state.tableau[1]).toEqual([createCard('hearts', 1, true)])
      expect(store.state.foundations.hearts).toEqual([])
      expect(store.isAnimating).toBe(true)

      // Clean up the still-pending cascade so it doesn't leak into later
      // tests/timers.
      store.resume()
      await vi.advanceTimersByTimeAsync(2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done
    })

    it('resumes a paused cascade from exactly where it left off, finishing normally as one undo step', async () => {
      const store = useGameStore()
      store.state = emptyState({
        foundations: { clubs: [createCard('clubs', 4, true)], diamonds: [], hearts: [], spades: [] },
        tableau: [
          [createCard('clubs', 5, true)],
          [createCard('hearts', 1, true)],
          [],
          [],
          [],
          [],
          [],
        ],
      })
      const original = store.state

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(1) // let step 1 (clubs-5) land

      store.pause()
      await vi.advanceTimersByTimeAsync(5 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)

      store.resume()
      expect(store.state.status).toBe('playing')

      await vi.advanceTimersByTimeAsync(2 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      expect(store.state.foundations.hearts).toEqual([createCard('hearts', 1, true)])
      expect(store.state.tableau[1]).toEqual([])
      expect(store.isAnimating).toBe(false)
      expect(store.isAutoCompleting).toBe(false)

      // Still exactly one undo step for the whole cascade, pause/resume
      // included.
      store.undo()
      expect(store.state).toEqual(original)
      expect(store.canUndo).toBe(false)
    })

    it('runs the full cascade through the store when the stock and waste both still hold cards', async () => {
      // Previously unreachable through the store: canAutoComplete used to
      // require an empty stock, so this path (a real draw happening mid
      // cascade) never ran through applyIfChanged's animation/undo/persist
      // wiring until the activation condition was relaxed to tableau-only.
      const store = useGameStore()
      store.state = emptyState({
        foundations: { spades: ([1, 2, 3] as const).map((r) => createCard('spades', r, true)), clubs: [], diamonds: [], hearts: [] },
        tableau: [[createCard('spades', 4, true)], [], [], [], [], [], []],
        waste: [createCard('spades', 6, true)],
        stock: [createCard('spades', 5, false)],
      })
      const original = store.state
      expect(store.canAutoComplete).toBe(true)

      const done = store.autoComplete()
      await vi.advanceTimersByTimeAsync(10 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
      await done

      expect(store.state.foundations.spades).toEqual(
        ([1, 2, 3, 4, 5, 6] as const).map((r) => createCard('spades', r, true)),
      )
      expect(store.state.stock).toEqual([])
      expect(store.state.waste).toEqual([])
      expect(store.isAnimating).toBe(false)

      // Still a single undo step for the whole cascade, unchanged by
      // having drawn from the stock partway through.
      // Everything but the clock is restored (elapsed time never rewinds).
      const elapsedBeforeUndo = store.state.elapsedSeconds
      store.undo()
      expect(store.state).toEqual({ ...original, elapsedSeconds: elapsedBeforeUndo })
      expect(store.canUndo).toBe(false)
    })
  })

  describe('isAnimating (UI-facing move-animation lock)', () => {
    it('turns on after a successful move and off once the animation duration elapses', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })
      expect(store.isAnimating).toBe(false)

      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })

      expect(store.isAnimating).toBe(true)
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS - 1)
      expect(store.isAnimating).toBe(true)
      vi.advanceTimersByTime(1)
      expect(store.isAnimating).toBe(false)
    })

    it('does not turn on for a rejected, no-op move', () => {
      const store = useGameStore()
      const command: MoveCommand = { from: { type: 'waste' }, to: { type: 'tableau', column: 0 } }

      store.move(command)

      expect(store.isAnimating).toBe(false)
    })

    it('turns on after clickStock and after undo as well', () => {
      const store = useGameStore()
      store.state = emptyState({ stock: [createCard('clubs', 1, false)] })

      store.clickStock()
      expect(store.isAnimating).toBe(true)
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      expect(store.isAnimating).toBe(false)

      store.undo()
      expect(store.isAnimating).toBe(true)
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      expect(store.isAnimating).toBe(false)
    })

    it('lasts until the last card is back when the waste is recycled, also by redo', () => {
      const store = useGameStore()
      store.state = emptyState({
        waste: [createCard('clubs', 1, true), createCard('clubs', 2, true), createCard('clubs', 3, true)],
      })
      const expectLockFor = (ms: number) => {
        vi.advanceTimersByTime(ms - 1)
        expect(store.isAnimating).toBe(true)
        vi.advanceTimersByTime(1)
        expect(store.isAnimating).toBe(false)
      }

      store.clickStock()
      expectLockFor(CARD_MOVE_ANIMATION_MS + 2 * RECYCLE_STAGGER_MS)
      store.undo()
      expectLockFor(CARD_MOVE_ANIMATION_MS)
      store.redo()
      expectLockFor(CARD_MOVE_ANIMATION_MS + 2 * RECYCLE_STAGGER_MS)
    })

    it('is reset immediately by newGame even mid-animation', () => {
      const store = useGameStore()
      store.state = emptyState({ waste: [createCard('spades', 13, true)] })
      store.move({ from: { type: 'waste' }, to: { type: 'tableau', column: 0 } })
      expect(store.isAnimating).toBe(true)

      store.newGame(1)

      expect(store.isAnimating).toBe(false)

      // The old timeout must not fire later and flip it back on/off unexpectedly.
      vi.advanceTimersByTime(CARD_MOVE_ANIMATION_MS)
      expect(store.isAnimating).toBe(false)
    })

    it('does not gate the store actions themselves — they remain callable at any time', () => {
      const store = useGameStore()
      store.state = emptyState({
        stock: [createCard('clubs', 1, false), createCard('clubs', 2, false)],
      })

      // Two real actions back-to-back with no time advanced between them:
      // the store's own API is not the thing enforcing the lock.
      store.clickStock()
      store.clickStock()

      expect(store.state.waste).toHaveLength(2)
    })
  })

  // Two stores over one localStorage. Real browsers notify every tab but the
  // writer; here both hear it, which is harmless: a tab ignores its own save.
  describe('the same game open in two tabs', () => {
    const tabs: ReturnType<typeof useGameStore>[] = []
    function openTab() {
      const tab = useGameStore(createPinia())
      tabs.push(tab)
      return tab
    }
    const notify = () => {
      for (const key of [STORAGE_KEY, SEED_HISTORY_STORAGE_KEY]) window.dispatchEvent(new StorageEvent('storage', { key }))
    }
    const leave = () => window.dispatchEvent(new Event('beforeunload'))
    const cards = ({ stock, waste, tableau, foundations }: GameState) => ({ stock, waste, tableau, foundations })

    /** A has made one move, B has loaded it and made two more. */
    function playInBothTabs() {
      const a = openTab()
      a.newGame(7)
      a.clickStock()
      const b = openTab()
      b.clickStock()
      b.clickStock()
      return { a, b }
    }

    afterEach(() => {
      for (const tab of tabs.splice(0)) tab.$dispose()
      vi.restoreAllMocks()
    })

    // As when a phone froze the tab: it was never told about the other's moves.
    it('closing a tab that fell behind does not overwrite the newer progress', () => {
      const { b } = playInBothTabs()
      const newest = cards(b.state)
      b.$dispose()

      leave()

      expect(readPersistedState()?.moveCount).toBe(3)
      expect(cards(readPersistedState()!)).toEqual(newest)
    })

    it.each([
      ['its periodic save', () => vi.advanceTimersByTime(11_000)],
      [
        'being hidden',
        () => {
          vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
          document.dispatchEvent(new Event('visibilitychange'))
        },
      ],
      ['losing the focus', () => window.dispatchEvent(new Event('blur'))],
    ])('%s does not overwrite the newer progress either', (_, happens) => {
      const { a, b } = playInBothTabs()
      b.$dispose()

      happens()

      expect(readPersistedState()?.moveCount).toBe(3)
      expect(a.state.moveCount).toBe(3)
      // Nor may leaving this tab pause the game being played in the other.
      expect(readPersistedState()?.status).toBe('playing')
    })

    it('follows the other tab as it plays, without offering to undo into its past', () => {
      const { a, b } = playInBothTabs()
      expect(a.canUndo).toBe(true)

      notify()

      expect(cards(a.state)).toEqual(cards(b.state))
      expect(a.canUndo).toBe(false)
      expect(b.canUndo).toBe(true)
    })

    it('carries on from the newest state when the player returns to the first tab', () => {
      const { a, b } = playInBothTabs()
      notify()
      a.clickStock()
      notify()

      expect(a.state.moveCount).toBe(4)
      expect(b.state.moveCount).toBe(4)
      expect(readPersistedState()?.moveCount).toBe(4)
    })

    it('holds the clock again when the player returns to a tab with a dialog open', () => {
      const { a, b } = playInBothTabs()
      notify()
      window.dispatchEvent(new Event('blur'))
      b.$dispose()
      a.resume()
      a.pauseForDialog()
      const c = openTab()
      c.resume()
      c.clickStock()
      c.$dispose()

      window.dispatchEvent(new Event('focus'))
      vi.advanceTimersByTime(5000)
      expect(a.state).toMatchObject({ status: 'paused', elapsedSeconds: 0, moveCount: 4 })

      a.resumeAfterDialog()
      vi.advanceTimersByTime(2000)
      expect(a.state).toMatchObject({ status: 'playing', elapsedSeconds: 2 })
    })

    it('leaves a pause made in the other tab to the player when the dialog closes', () => {
      const a = openTab()
      a.newGame(7)
      a.clickStock()
      a.pauseForDialog()
      const b = openTab()
      b.resume()
      b.clickStock()
      b.pause()
      b.$dispose()

      window.dispatchEvent(new Event('focus'))
      a.resumeAfterDialog()
      expect(a.state).toMatchObject({ status: 'paused', moveCount: 2 })
    })

    it('runs the clock only in the tab last used', () => {
      const { a, b } = playInBothTabs()
      notify()
      vi.advanceTimersByTime(5000)
      expect([a.state.elapsedSeconds, b.state.elapsedSeconds]).toEqual([0, 5])

      leave() // saves B's clock
      notify()
      a.pause()
      vi.advanceTimersByTime(100)
      a.resume()
      notify()
      vi.advanceTimersByTime(3000)
      expect([a.state.elapsedSeconds, b.state.elapsedSeconds]).toEqual([8, 5])
    })

    it('takes the clock over when the player comes back, keeping both tabs\' undo', () => {
      const { a, b } = playInBothTabs()
      notify()
      a.clickStock()
      notify()
      // B's window gets the focus; in here both hear it, A as the current one.
      window.dispatchEvent(new Event('focus'))
      notify()
      vi.advanceTimersByTime(4000)

      expect(b.state.elapsedSeconds).toBe(4)
      expect(a.canUndo).toBe(true)
    })

    it('does not run the clock in a tab opened in the background', () => {
      const a = openTab()
      a.newGame(7)
      a.clickStock()
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      const b = openTab()

      vi.advanceTimersByTime(5000)

      expect(a.state.elapsedSeconds).toBe(5)
      expect(b.state.elapsedSeconds).toBe(0)
    })

    it('is not paused by leaving a tab that only follows', () => {
      const { a, b } = playInBothTabs()
      notify()
      b.$dispose()

      window.dispatchEvent(new Event('blur'))

      expect(a.state.status).toBe('playing')
      expect(readPersistedState()?.status).toBe('playing')
    })

    it('follows pause and resume', () => {
      const { a, b } = playInBothTabs()
      b.pause()
      notify()
      expect(a.state.status).toBe('paused')
      b.resume()
      notify()
      expect(a.state.status).toBe('playing')
    })

    it('switches to a new game started in the other tab, and shows its result', () => {
      const { a, b } = playInBothTabs()
      const epoch = a.gameEpoch
      b.newGame(8)
      notify()

      expect(a.state.seed).toBe(8)
      expect(a.gameEpoch).toBeGreaterThan(epoch)
      expect(a.seedHistory).toEqual([{ seed: 7, result: 'lose' }])

      a.newGame(9)
      expect(a.seedHistory).toEqual([{ seed: 7, result: 'lose' }])
    })

    describe('while auto-complete is running', () => {
      function almostWon(): GameState {
        const up = (suit: Suit, n: number) => RANKS.slice(0, n).map((rank) => createCard(suit, rank, true))
        return {
          ...createInitialGameState(7),
          stock: [],
          waste: [],
          foundations: { clubs: up('clubs', 12), diamonds: up('diamonds', 12), hearts: up('hearts', 12), spades: up('spades', 12) },
          tableau: [
            [createCard('clubs', 13, true)],
            [createCard('diamonds', 13, true)],
            [createCard('hearts', 13, true)],
            [createCard('spades', 13, true)],
            [], [], [],
          ],
          moveCount: 90,
          elapsedSeconds: 60,
        }
      }

      it('is not interrupted by the clock of the other tab', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: almostWon(), savedAt: 0 }))
        const a = openTab()
        const b = openTab()
        vi.advanceTimersByTime(9500)

        const done = a.autoComplete()
        notify()
        for (let i = 0; i < 10; i++) {
          await vi.advanceTimersByTimeAsync(AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
          notify()
        }
        await done
        notify()

        expect(a.state.status).toBe('won')
        expect(b.state.status).toBe('won')
        expect(readPersistedState()?.status).toBe('won')
      })

      /** A is left in the middle of it for B, which saves the same board. */
      async function lookAtTheOtherTab() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: almostWon(), savedAt: 0 }))
        const a = openTab()
        const b = openTab()
        const done = a.autoComplete()
        await vi.advanceTimersByTimeAsync(1)
        a.pause()
        notify()
        await vi.advanceTimersByTimeAsync(5000)
        window.dispatchEvent(new Event('focus'))
        notify()
        expect(b.state).toEqual(a.state)
        return { a, b, done }
      }

      it('goes on after a look at the other tab', async () => {
        const { a, done } = await lookAtTheOtherTab()
        expect(a.state).toMatchObject({ status: 'paused', moveCount: 91 })

        a.resume()
        await vi.advanceTimersByTimeAsync(5 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
        await done
        expect(a.state.status).toBe('won')
      })

      it('leaves the rest to the other tab if the player resumes there', async () => {
        const { a, b, done } = await lookAtTheOtherTab()

        b.resume()
        notify()
        await vi.advanceTimersByTimeAsync(5 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
        await done
        expect(a.state).toMatchObject({ status: 'playing', moveCount: 91 })
        expect(a.isAnimating).toBe(false)
        expect(a.isAutoCompleting).toBe(false)
      })

      it('stops for good if the other tab starts a new game', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: almostWon(), savedAt: 0 }))
        const a = openTab()
        const b = openTab()

        const done = a.autoComplete()
        await vi.advanceTimersByTimeAsync(AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
        b.newGame(8)
        notify()
        await vi.advanceTimersByTimeAsync(20 * AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS)
        await done

        expect(a.state).toEqual(createInitialGameState(8))
        expect(a.isAnimating).toBe(false)
        expect(readPersistedState()?.seed).toBe(8)
      })
    })

    it.each([
      ['cleared', () => localStorage.clear()],
      ['broken', () => localStorage.setItem(STORAGE_KEY, '{not valid json')],
    ])('keeps playing, and saves again, when the stored game is %s', (_, damage) => {
      const a = openTab()
      a.newGame(7)
      a.clickStock()
      damage()
      notify()
      expect(a.state.moveCount).toBe(1)
      expect(a.canUndo).toBe(true)

      leave()
      expect(readPersistedState()?.moveCount).toBe(1)
    })
  })

  describe('lifecycle cleanup', () => {
    it('removes its visibilitychange/beforeunload/blur listeners when disposed', () => {
      const docAddSpy = vi.spyOn(document, 'addEventListener')
      const docRemoveSpy = vi.spyOn(document, 'removeEventListener')
      const winAddSpy = vi.spyOn(window, 'addEventListener')
      const winRemoveSpy = vi.spyOn(window, 'removeEventListener')

      const store = useGameStore()

      const visibilityHandler = docAddSpy.mock.calls.find(
        (call) => call[0] === 'visibilitychange',
      )?.[1]
      const beforeUnloadHandler = winAddSpy.mock.calls.find(
        (call) => call[0] === 'beforeunload',
      )?.[1]
      const blurHandler = winAddSpy.mock.calls.find((call) => call[0] === 'blur')?.[1]
      expect(visibilityHandler).toBeTypeOf('function')
      expect(blurHandler).toBeTypeOf('function')
      expect(beforeUnloadHandler).toBeTypeOf('function')

      // Without cleanup, a re-instantiated store (dev HMR, another test)
      // would pile up another pair of listeners forever, each still
      // closing over this instance's now-abandoned state/persist.
      store.$dispose()

      expect(docRemoveSpy).toHaveBeenCalledWith('visibilitychange', visibilityHandler)
      expect(winRemoveSpy).toHaveBeenCalledWith('beforeunload', beforeUnloadHandler)
      expect(winRemoveSpy).toHaveBeenCalledWith('blur', blurHandler)
    })
  })
})
