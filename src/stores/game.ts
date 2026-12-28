import { defineStore } from 'pinia'
import { computed, nextTick, onScopeDispose, shallowRef, watch } from 'vue'
import { AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS, stepAnimationMs } from '../animationTiming'
import { autoCompleteSteps, createFinishCheck } from '../domain/autoComplete'
import { SUITS } from '../domain/cards'
import {
  addWonDay,
  bestStreak,
  currentStreak,
  dailySeed,
  dayOf,
  isMonthComplete,
  monthOf,
  streakEndingOn,
  type Day,
  type Month,
} from '../domain/dailyDeal'
import { createInitialGameState, DRAW_COUNTS, drawCountOf, type DrawCount, type GameState } from '../domain/deal'
import { createHintFinder, type Hint } from '../domain/hint'
import { applyMove, clickStock as clickStockMove, type MoveCommand } from '../domain/moves'
import type { ShuffleSeed } from '../domain/shuffle'
import { addGame, hasPlayed, type GameHistory } from '../domain/gameHistory'
import { randomWinnableSeed } from '../domain/winnableDeals'
import { addLoss, addWin, newRecords as recordsBeatenBy, type RecordName, type Statistics } from '../domain/statistics'
import {
  DAILY_DEAL_STORAGE_KEY,
  LATE_DAILY_DEAL_STORAGE_KEY,
  loadWonDays,
  saveWonDays,
} from '../persistence/dailyDealStorage'
import { loadGame, readRawSave, saveGame, STORAGE_KEY } from '../persistence/gameStorage'
import { GAME_HISTORY_STORAGE_KEYS, loadGameHistory, saveGameHistory } from '../persistence/gameHistoryStorage'
import {
  loadSeedHistory,
  recordSeedResult,
  SEED_HISTORY_STORAGE_KEY,
  type SeedHistoryEntry,
  type SeedResult,
} from '../persistence/seedHistoryStorage'
import {
  loadStatistics,
  saveStatistics,
  STATISTICS_STORAGE_KEYS,
} from '../persistence/statisticsStorage'
import { runInSlices } from '../runInSlices'
import { useSettingsStore } from './settings'

export const MAX_UNDO_HISTORY = 100
const ELAPSED_SECONDS_SAVE_INTERVAL_TICKS = 10
/** A hint that shows no move is only something to read. */
export const HINT_MESSAGE_MS = 6000

function randomSeed(): ShuffleSeed {
  return Math.floor(Math.random() * 0x100000000)
}

/** Whether every card lies in the same place. moveCount alone can't tell:
 * undoing and then moving differently ends on the same count. */
function isSameBoard(a: GameState, b: GameState): boolean {
  const cards = ({ seed, stock, waste, tableau, foundations }: GameState) =>
    JSON.stringify([seed, stock, waste, tableau, SUITS.map((suit) => foundations[suit])])
  return cards(a) === cards(b)
}

export const useGameStore = defineStore('game', () => {
  const settings = useSettingsStore()
  const seedHistory = shallowRef<SeedHistoryEntry[]>(loadSeedHistory())
  // One of each for drawing one card and for drawing three.
  const statistics = shallowRef<Record<DrawCount, Statistics>>({ 1: loadStatistics(1), 3: loadStatistics(3) })
  const gameHistory = shallowRef<Record<DrawCount, GameHistory>>({
    1: loadGameHistory(1, statistics.value[1]),
    3: loadGameHistory(3, statistics.value[3]),
  })

  let lastSeenSave = readRawSave()
  const loaded = loadGame()
  const state = shallowRef<GameState>(
    loaded.status === 'restored' ? loaded.state : createInitialGameState(unplayedSeed(), chosenDrawCount()),
  )
  // A save existed but was unusable, so the game on screen is a fresh one
  // the player didn't ask for; RestoreErrorNotice.vue explains that.
  const restoreFailed = shallowRef(loaded.status === 'invalid')
  const history = shallowRef<GameState[]>([])
  // Populated only by undo() (the state it's moving away from) and drained
  // only by redo() — any other state-changing action (a move, a stock
  // click, a completed auto-complete cascade, a new game) clears it, since
  // those start a genuinely new branch that the discarded future no longer
  // applies to. Not persisted, same as `history` — a reload always starts
  // both stacks empty.
  const redoHistory = shallowRef<GameState[]>([])
  /** The records that the win on the board has beaten. */
  const newRecords = shallowRef<readonly RecordName[]>([])

  /** The days whose daily deal was won in a game started that day. */
  const wonDays = shallowRef<Day[]>(loadWonDays())
  /** The days whose daily deal was only won in a game started later. They
   * count for the calendar, not for the streaks. */
  const lateDays = shallowRef<Day[]>(loadWonDays(LATE_DAILY_DEAL_STORAGE_KEY))
  /** The month that the win on the board has completed. */
  const completedMonth = shallowRef<Month>()
  /** As of the last look at the clock: see refreshToday(). */
  const today = shallowRef(dayOf(new Date()))
  const isDailyWon = computed(() => wonDays.value.includes(today.value))
  /** The day whose daily deal is on the board, not won yet. */
  const playingDaily = computed(() => (state.value.status === 'won' ? undefined : state.value.daily))
  const dailyStreak = computed(() => currentStreak(wonDays.value, today.value))
  const bestDailyStreak = computed(() => bestStreak(wonDays.value))
  /** The streak that the win on the board has made or extended; 0 if it
   * isn't the win of a daily deal, or came too late for one. */
  const wonDailyStreak = computed(() => {
    const { status, daily, dailyLate } = state.value
    if (status !== 'won' || daily === undefined || dailyLate) return 0
    // The board shows the win a moment before auto-complete records it.
    return streakEndingOn(addWonDay(wonDays.value, daily), daily)
  })

  /** The earlier day whose daily deal the win on the board is of. */
  const wonLateDay = computed(() => {
    const { status, daily, dailyLate } = state.value
    return status === 'won' && dailyLate ? daily : undefined
  })

  /** For when the player comes back or opens a menu: the page can stay open
   * past midnight. */
  function refreshToday() {
    today.value = dayOf(new Date())
  }

  // Bumped by newGame() and restart(), and when another tab's progress
  // replaces the board (see adoptNewerSave), never by a move/undo. UI
  // layers (GameBoard) watch this to clear any pile selection they're holding locally — a
  // fresh deal reuses the same pile shapes (e.g. tableau column 6 always
  // ends at cardIndex 6), so a leftover selection can otherwise keep
  // resolving to a real-looking card in the new game instead of nothing.
  const gameEpoch = shallowRef(0)

  /** Whether leaving this game now would throw away something the player
   * did. The UI asks first when it would. */
  const hasUnfinishedProgress = computed(
    () => state.value.moveCount > 0 && state.value.status !== 'won',
  )

  /** Whether this deal was ever played on. Undoing every move takes
   * moveCount back to 0, but not the time. */
  const hasStarted = computed(() => state.value.moveCount > 0 || state.value.elapsedSeconds > 0)

  /** Nobody has played here yet, as far as anyone can tell. */
  const isNewPlayer = computed(
    () =>
      !hasStarted.value &&
      !restoreFailed.value &&
      seedHistory.value.length === 0 &&
      DRAW_COUNTS.every((count) => statistics.value[count].wins + statistics.value[count].losses === 0),
  )

  const canUndo = computed(() => history.value.length > 0 && state.value.status === 'playing')
  const canRedo = computed(() => redoHistory.value.length > 0 && state.value.status === 'playing')
  const isWon = computed(() => state.value.status === 'won')
  const isPlayable = computed(() => state.value.status === 'playing')
  const checkFinish = createFinishCheck()
  /** Whether auto-complete could win from here, paused or not. */
  const isFinishable = computed(() => checkFinish(state.value))
  const canAutoComplete = computed(() => isPlayable.value && isFinishable.value)

  // UI-facing signal only: the click layer (GameBoard/GameToolbar) uses
  // this to ignore new input while a move's animation is still playing, so
  // a rapid second click can't start a new transition before the first
  // settles. The store's own actions never gate on this — they remain
  // callable at any time (e.g. from tests) exactly as before.
  const isAnimatingRef = shallowRef(false)
  const isAnimating = computed(() => isAnimatingRef.value)
  // UI-facing signal only, same as isAnimating above: lets the board pick
  // the faster cascade transition duration for the cards it's currently
  // drawing, without the store's own pacing/logic depending on it at all.
  const isAutoCompletingRef = shallowRef(false)
  const isAutoCompleting = computed(() => isAutoCompletingRef.value)
  let animationTimer: ReturnType<typeof setTimeout> | null = null

  // Lets a paused auto-complete cascade actually hold still instead of the
  // next already-scheduled step silently overwriting the pause: the
  // cascade loop below awaits this while status is 'paused', and resume()
  // (or an abandoning newGame(), via clearAnimationLock) wakes it back up.
  let resumeWaiters: Array<() => void> = []

  function waitForResume(): Promise<void> {
    return new Promise((resolve) => {
      resumeWaiters.push(resolve)
    })
  }

  function releaseResumeWaiters() {
    const waiters = resumeWaiters
    resumeWaiters = []
    for (const resolve of waiters) resolve()
  }

  function clearAnimationLock() {
    if (animationTimer !== null) {
      clearTimeout(animationTimer)
      animationTimer = null
    }
    isAnimatingRef.value = false
    isAutoCompletingRef.value = false
    releaseResumeWaiters()
  }

  function triggerMoveAnimation(previous: GameState) {
    isAnimatingRef.value = true
    if (animationTimer !== null) clearTimeout(animationTimer)
    animationTimer = setTimeout(() => {
      animationTimer = null
      isAnimatingRef.value = false
    }, stepAnimationMs(previous, state.value, false))
  }

  // Whether the most recent save attempt failed (storage full, blocked by
  // the browser, ...). Never stops play; SaveErrorNotice.vue tells the
  // player, and the next successful save clears it.
  const saveFailed = shallowRef(false)

  // All tabs share one save, so they must share one game too. The tab the
  // player last used leads: it runs the clock and saves in the background.
  // The others only follow what it saves, until the player returns to them.
  // A tab opened in the background waits for that as well.
  let following = loaded.status === 'restored' && document.visibilityState === 'hidden'

  /** For anything the player does here, which also makes this tab lead. */
  function persist() {
    following = false
    saveFailed.value = !saveGame(state.value)
    lastSeenSave = readRawSave()
  }

  /** For saves nobody asked for (the clock, leaving the page). They must
   * never replace progress made in another tab: this one may have been
   * frozen and not know about it yet. */
  function persistInBackground() {
    if (following || adoptNewerSave()) return
    persist()
  }

  /** Switches to the game another tab has saved, if there is one. */
  function adoptNewerSave(): boolean {
    const raw = readRawSave()
    if (raw === null || raw === lastSeenSave) return false
    lastSeenSave = raw
    const saved = loadGame()
    if (saved.status !== 'restored') return false

    following = true
    isPausedForDialog = false // whatever is saved now was the player's choice
    restoreFailed.value = false
    // Auto-complete goes on by itself, unless both tabs agree that it is
    // paused: then it can still be resumed here.
    const isHeld = state.value.status === 'paused' && saved.state.status === 'paused'
    if ((!isAutoCompletingRef.value || isHeld) && isSameBoard(state.value, saved.state)) {
      // Only the clock or the pause differs. The last save can be a few
      // seconds old, so never let it turn this tab's clock back.
      const elapsedSeconds = Math.max(state.value.elapsedSeconds, saved.state.elapsedSeconds)
      state.value = { ...saved.state, elapsedSeconds }
    } else {
      // Undoing from here would jump past the other tab's moves, back into
      // this one's own past.
      state.value = saved.state
      history.value = []
      redoHistory.value = []
      newRecords.value = []
      completedMonth.value = undefined
      clearAnimationLock()
      gameEpoch.value += 1
    }
    syncTimer()
    return true
  }

  /** The player is looking at this tab again. */
  function takeLead() {
    refreshToday()
    adoptNewerSave()
    if (!following) return
    persist()
    syncTimer()
    if (isDialogOpen) pauseForDialog()
  }

  function pushHistory(snapshot: GameState) {
    const next = [...history.value, snapshot]
    history.value =
      next.length > MAX_UNDO_HISTORY ? next.slice(next.length - MAX_UNDO_HISTORY) : next
  }

  // Ticks on a 1s interval rather than diffing against a stored start time,
  // so time spent backgrounded/throttled is never silently added back in
  // (spec section 5). Only runs while status is 'playing'.
  let timerHandle: ReturnType<typeof setInterval> | null = null
  let ticksSinceSave = 0

  function tick() {
    state.value = { ...state.value, elapsedSeconds: state.value.elapsedSeconds + 1 }
    ticksSinceSave += 1
    if (ticksSinceSave >= ELAPSED_SECONDS_SAVE_INTERVAL_TICKS) {
      ticksSinceSave = 0
      persistInBackground()
    }
  }

  function stopTimer() {
    if (timerHandle !== null) {
      clearInterval(timerHandle)
      timerHandle = null
      ticksSinceSave = 0
    }
  }

  function syncTimer() {
    // Don't start counting while the player is just looking at a freshly
    // dealt board — the clock begins the moment the first card actually
    // moves (a draw or a move both increment moveCount). Once it has begun
    // it stays running even if undo brings moveCount back to 0.
    const shouldRun = state.value.status === 'playing' && hasStarted.value && !following
    if (shouldRun && timerHandle === null) {
      timerHandle = setInterval(tick, 1000)
    } else if (!shouldRun) {
      stopTimer()
    }
  }

  function recordResult(result: SeedResult) {
    seedHistory.value = recordSeedResult(state.value.seed, result)
    // From storage, not from this tab's copy: another tab may have added
    // results that this one, frozen in the background, never heard about.
    const drawCount = drawCountOf(state.value)
    const before = loadStatistics(drawCount)
    const after = result === 'win' ? addWin(before, state.value) : addLoss(before)
    newRecords.value = result === 'win' ? recordsBeatenBy(before, state.value) : []
    statistics.value = { ...statistics.value, [drawCount]: after }
    saveStatistics(drawCount, after)

    completedMonth.value = result === 'win' ? recordDailyWin(state.value) : undefined

    const { seed, score, elapsedSeconds, moveCount, replayed } = state.value
    const games = addGame(
      loadGameHistory(drawCount, before),
      { result, endedAt: Date.now(), seed, score, seconds: elapsedSeconds, moves: moveCount },
      replayed === true,
    )
    gameHistory.value = { ...gameHistory.value, [drawCount]: games }
    saveGameHistory(drawCount, games)
  }

  /** Returns the month that this win completes, if any. */
  function recordDailyWin({ daily, dailyLate }: GameState): Month | undefined {
    if (daily === undefined) return undefined
    wonDays.value = loadWonDays()
    lateDays.value = loadWonDays(LATE_DAILY_DEAL_STORAGE_KEY)
    const month = monthOf(daily)
    const isComplete = () => isMonthComplete(month, wonDays.value, lateDays.value)
    const wasComplete = isComplete()
    if (!dailyLate) {
      wonDays.value = addWonDay(wonDays.value, daily)
      saveWonDays(wonDays.value)
    } else if (!wonDays.value.includes(daily)) {
      lateDays.value = addWonDay(lateDays.value, daily)
      saveWonDays(lateDays.value, LATE_DAILY_DEAL_STORAGE_KEY)
    }
    return !wasComplete && isComplete() ? month : undefined
  }

  function applyIfChanged(next: GameState): boolean {
    const previous = state.value
    if (next === previous) return false
    pushHistory(previous)
    // A genuinely new forward action — the discarded future in
    // redoHistory (if any, left over from an earlier undo) no longer
    // leads anywhere from here.
    redoHistory.value = []
    state.value = next
    persist()
    if (next.status === 'won') recordResult('win')
    syncTimer()
    triggerMoveAnimation(previous)
    return true
  }

  /** A win is normally recorded already, the moment it happens. Not so if
   * the next game cuts off auto-complete just as its last card lands, or if
   * the game was won in an older version that only recorded results here. */
  function recordMissedWin() {
    if (state.value.status !== 'won') return
    const latest = seedHistory.value[0]
    if (latest?.seed !== state.value.seed || latest.result !== 'win') recordResult('win')
  }

  type DailyDeal = Pick<GameState, 'daily' | 'dailyLate'>

  function deal(seed: ShuffleSeed, drawCount: DrawCount, replayed: boolean, { daily, dailyLate }: DailyDeal) {
    state.value = {
      ...createInitialGameState(seed, drawCount),
      ...(replayed && { replayed }),
      ...(daily !== undefined && { daily }),
      ...(dailyLate && { dailyLate }),
    }
    history.value = []
    redoHistory.value = []
    newRecords.value = []
    completedMonth.value = undefined
    isPausedForDialog = false
    restoreFailed.value = false
    persist()
    syncTimer()
    // A fresh deal replaces every card position outright; any lock from a
    // move in the previous game is meaningless now.
    clearAnimationLock()
    gameEpoch.value += 1
  }

  /** For the next game; the one on the board keeps its own. */
  function chosenDrawCount(): DrawCount {
    return settings.drawThree ? 3 : 1
  }

  function newSeed(): ShuffleSeed {
    return settings.winnableDeals ? randomWinnableSeed(chosenDrawCount()) : randomSeed()
  }

  /** The winnable deals are few enough for one to come up again. */
  function unplayedSeed(current?: ShuffleSeed): ShuffleSeed {
    let seed = newSeed()
    while (seed === current || isInLists(seed)) seed = newSeed()
    return seed
  }

  /** Whether this deal is in one of the lists of games played: the cards are
   * the same however many are drawn at a time. */
  function isInLists(seed: ShuffleSeed): boolean {
    return (
      seedHistory.value.some((entry) => entry.seed === seed) ||
      DRAW_COUNTS.some((count) => hasPlayed(gameHistory.value[count], seed))
    )
  }

  function newGame(seed: ShuffleSeed = unplayedSeed(state.value.seed)) {
    leaveFor(seed)
  }

  /** The deal of that day, today unless given, or back to it if it is on the
   * board already. */
  function playDailyDeal(day?: Day) {
    refreshToday()
    const daily = day ?? today.value
    if (playingDaily.value === daily) resume()
    else leaveFor(dailySeed(daily), daily < today.value ? { daily, dailyLate: true } : { daily })
  }

  function leaveFor(seed: ShuffleSeed, dailyDeal: DailyDeal = {}) {
    recordMissedWin()
    // Moving on from an unfinished game is a loss — but only once it was
    // actually touched: a reroll before making a single move is just
    // picking a different deal.
    if (hasUnfinishedProgress.value) recordResult('lose')
    // Copied from one of the lists, most likely: a deal the player has seen.
    // A daily deal is the same game for everyone, whatever the settings.
    deal(seed, dailyDeal.daily === undefined ? chosenDrawCount() : 1, isInLists(seed), dailyDeal)
  }

  /** The same deal from the beginning. Not a loss: the player is still
   * working on it, and the attempt that settles it is the one recorded. For
   * the same reason a daily deal stays one, even after its day. */
  function restart() {
    recordMissedWin()
    const { seed, replayed } = state.value
    deal(seed, drawCountOf(state.value), hasStarted.value || replayed === true, state.value)
  }

  function clickStock() {
    applyIfChanged(clickStockMove(state.value))
  }

  function move(command: MoveCommand): boolean {
    return applyIfChanged(applyMove(state.value, command))
  }

  // Plays the cascade back one atomic move at a time (each foundation move
  // or stock click gets its own state update, AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS
  // apart) instead of jumping straight to the final state — so GameBoard's
  // existing per-move animation watcher, which only ever sees one state
  // transition at a time, animates each card individually exactly as it
  // would for a manual move. Still counts as a SINGLE undo step and a
  // single persisted save, matching the pre-existing external contract:
  // history/persist only happen once, after every step has landed.
  async function autoComplete() {
    // isAnimating also rejects a re-entrant call: it's set true below
    // before this function's first `await`, so a second call arriving
    // synchronously right after (bypassing the UI's own isAnimating-gated
    // click handlers) still can't slip in — canAutoComplete alone would
    // stay true throughout the cascade and wouldn't catch this.
    if (!canAutoComplete.value || isAnimatingRef.value) return

    const steps = autoCompleteSteps(state.value)
    if (steps.length === 0) return

    // Take the lead before the first card moves: a save by another tab's
    // clock would otherwise put the board back in the middle of this.
    persist()

    const previous = state.value
    const startEpoch = gameEpoch.value

    // Holds the input lock for the whole cascade, not just one move's
    // worth — a manual click or a second auto-complete trigger must stay
    // blocked until the last card has actually landed.
    if (animationTimer !== null) {
      clearTimeout(animationTimer)
      animationTimer = null
    }
    isAnimatingRef.value = true
    isAutoCompletingRef.value = true

    for (const step of steps) {
      // A new game or a restart mid-cascade (gameEpoch only changes there):
      // deal() already reset state/history/persist and cleared the
      // animation lock itself, so stop immediately without touching any
      // of it again — applying a stale step now would resurrect cards
      // from the abandoned game into the fresh deal.
      if (gameEpoch.value !== startEpoch) return

      // Honor a pause requested mid-cascade: hold here, without applying
      // the next step, until the player resumes — otherwise the next
      // already-scheduled step would silently overwrite pause()'s
      // 'paused' status a moment later and the cascade would run to
      // completion regardless of the player's request. A `while` (not
      // `if`) covers a rapid re-pause landing right as this wakes up.
      while (state.value.status === 'paused') {
        await waitForResume()
        if (gameEpoch.value !== startEpoch) return
      }

      // The steps were worked out before the first of them was shown, and
      // the clock has been running since. The last one wins and stops it.
      state.value = { ...step, elapsedSeconds: state.value.elapsedSeconds }
      syncTimer()
      await new Promise<void>((resolve) => setTimeout(resolve, AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS))
    }

    if (gameEpoch.value !== startEpoch) return

    pushHistory(previous)
    // Same reasoning as applyIfChanged: the cascade is a new forward
    // action (as one atomic undo step), so any pending redo is stale.
    redoHistory.value = []
    persist()
    if (state.value.status === 'won') recordResult('win')
    isAnimatingRef.value = false
    isAutoCompletingRef.value = false
  }

  // Undo/redo swap in a whole snapshot, but time already spent playing is
  // not part of the move being undone — carry the current clock over rather
  // than jumping back (or forward) to the snapshot's own value.
  function restoreSnapshot(snapshot: GameState) {
    state.value = { ...snapshot, elapsedSeconds: state.value.elapsedSeconds }
  }

  function undo() {
    if (history.value.length === 0) return
    const remaining = [...history.value]
    const restored = remaining.pop()!
    history.value = remaining
    // The state being moved away from becomes redoable.
    const previous = state.value
    redoHistory.value = [...redoHistory.value, previous]
    restoreSnapshot(restored)
    persist()
    syncTimer()
    triggerMoveAnimation(previous)
  }

  function redo() {
    if (redoHistory.value.length === 0) return
    const remaining = [...redoHistory.value]
    const restored = remaining.pop()!
    redoHistory.value = remaining
    // Reuses the same capped push as any other forward action, so redoing
    // past MAX_UNDO_HISTORY moves still evicts the oldest undo entry
    // exactly like a fresh move would — but doesn't go through
    // applyIfChanged, since that would also (incorrectly) clear the redo
    // stack this action is itself draining.
    const previous = state.value
    pushHistory(previous)
    restoreSnapshot(restored)
    persist()
    syncTimer()
    triggerMoveAnimation(previous)
  }

  /** Shown until the player does something. */
  const hint = shallowRef<Hint | null>(null)
  const isFindingHint = shallowRef(false)
  let findHint = createHintFinder()
  let hintRequest = 0
  let hintTimer: ReturnType<typeof setTimeout> | undefined

  function clearHint() {
    hintRequest += 1
    clearTimeout(hintTimer)
    hint.value = null
    isFindingHint.value = false
  }

  // Not the clock, which makes a new state every second.
  watch(
    [
      () => state.value.stock,
      () => state.value.waste,
      () => state.value.tableau,
      () => state.value.foundations,
      () => state.value.status,
      () => settings.hints,
    ],
    clearHint,
    { flush: 'sync' },
  )
  watch(gameEpoch, () => (findHint = createHintFinder()), { flush: 'sync' })

  /** Costs nothing and isn't recorded, like Undo. */
  async function showHint() {
    if (!settings.hints || !isPlayable.value || isFindingHint.value) return
    clearHint()
    const request = hintRequest
    const isGivenUp = () => request !== hintRequest
    isFindingHint.value = true
    await nextTick() // so that the same hint, asked for again, is shown again
    if (isGivenUp()) return
    const found = await runInSlices(findHint(state.value, history.value), isGivenUp)
    if (!found) return // given up
    isFindingHint.value = false
    hint.value = found
    if (found.type === 'undo' || found.type === 'none') hintTimer = setTimeout(clearHint, HINT_MESSAGE_MS)
  }

  function pause() {
    if (state.value.status !== 'playing') return
    state.value = { ...state.value, status: 'paused' }
    persist()
    syncTimer()
  }

  function resume() {
    if (state.value.status !== 'paused') return
    state.value = { ...state.value, status: 'playing' }
    persist()
    syncTimer()
    releaseResumeWaiters()
  }

  /** The player turned to something else. Only a running clock needs
   * stopping: an untouched deal and a finished game are left as they are.
   * Auto-complete is held as well, until the player resumes. It takes the
   * player to do that, so the clock can't start before they are ready. */
  function pauseWhileAway() {
    adoptNewerSave() // which stops the clock, if the game moved on elsewhere
    if (timerHandle !== null) pause()
  }

  // A dialog from the menu covers the board, so its time isn't playing time.
  // The usual pause does the rest: it hides the cards, or a dialog would be
  // a way to study them with the clock stopped.
  let isDialogOpen = false
  let isPausedForDialog = false

  function pauseForDialog() {
    isDialogOpen = true
    if (timerHandle === null) return // not started, or paused by the player
    pause()
    isPausedForDialog = true
  }

  /** Goes on by itself: closing the dialog shows that the player is back. */
  function resumeAfterDialog() {
    isDialogOpen = false
    if (isPausedForDialog) resume()
    isPausedForDialog = false
  }

  // Tabbing past the last control hands the focus to the browser's own
  // toolbar, which looks just like switching to another app. Someone playing
  // by keyboard does that all the time, without leaving.
  let isTabHeld = false

  function trackTabKey(event: KeyboardEvent) {
    const isShortcut = event.altKey || event.ctrlKey || event.metaKey
    isTabHeld = event.type === 'keydown' && event.key === 'Tab' && !isShortcut
  }

  function handleBlur() {
    if (!isTabHeld) pauseWhileAway()
    isTabHeld = false // its keyup goes to whatever has the focus now
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'hidden') {
      pauseWhileAway()
      persistInBackground()
    } else {
      takeLead()
    }
  }

  // Fired only by changes made in other tabs.
  function handleStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY) adoptNewerSave()
    if (event.key === SEED_HISTORY_STORAGE_KEY) seedHistory.value = loadSeedHistory()
    if (event.key === DAILY_DEAL_STORAGE_KEY) wonDays.value = loadWonDays()
    if (event.key === LATE_DAILY_DEAL_STORAGE_KEY) lateDays.value = loadWonDays(LATE_DAILY_DEAL_STORAGE_KEY)
    for (const count of DRAW_COUNTS) {
      if (event.key === STATISTICS_STORAGE_KEYS[count]) {
        statistics.value = { ...statistics.value, [count]: loadStatistics(count) }
      }
      if (event.key === GAME_HISTORY_STORAGE_KEYS[count]) {
        gameHistory.value = { ...gameHistory.value, [count]: loadGameHistory(count, loadStatistics(count)) }
      }
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', persistInBackground)
    window.addEventListener('focus', takeLead)
    // Switching to another app can leave the page in view, and then
    // visibilitychange never fires.
    window.addEventListener('blur', handleBlur)
    window.addEventListener('keydown', trackTabKey, true)
    window.addEventListener('keyup', trackTabKey, true)
    window.addEventListener('storage', handleStorage)
  }

  // Tell a tab that already has this game open that the player is here now.
  if (loaded.status === 'restored' && !following) persist()
  syncTimer()
  onScopeDispose(() => {
    if (timerHandle !== null) clearInterval(timerHandle)
    if (animationTimer !== null) clearTimeout(animationTimer)
    clearHint()
    // Named handlers (rather than inline closures) so this instance's
    // listeners can actually be removed — without this, every store
    // re-instantiation (dev HMR, multiple test/store instances) would pile
    // up another pair of listeners forever, each still closing over this
    // instance's now-abandoned `state`/`persist`.
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', persistInBackground)
      window.removeEventListener('focus', takeLead)
      window.removeEventListener('blur', handleBlur)
      window.removeEventListener('keydown', trackTabKey, true)
      window.removeEventListener('keyup', trackTabKey, true)
      window.removeEventListener('storage', handleStorage)
    }
  })

  return {
    state,
    seedHistory,
    statistics,
    gameHistory,
    newRecords,
    wonDays,
    lateDays,
    completedMonth,
    today,
    isDailyWon,
    playingDaily,
    dailyStreak,
    bestDailyStreak,
    wonDailyStreak,
    wonLateDay,
    refreshToday,
    saveFailed,
    restoreFailed,
    hasUnfinishedProgress,
    isNewPlayer,
    canUndo,
    canRedo,
    isWon,
    isPlayable,
    canAutoComplete,
    isFinishable,
    isAnimating,
    isAutoCompleting,
    gameEpoch,
    newGame,
    playDailyDeal,
    restart,
    clickStock,
    move,
    undo,
    redo,
    hint,
    isFindingHint,
    showHint,
    clearHint,
    pause,
    resume,
    pauseForDialog,
    resumeAfterDialog,
    autoComplete,
  }
})
