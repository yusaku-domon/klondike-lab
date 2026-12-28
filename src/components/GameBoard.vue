<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS,
  CARD_MOVE_ANIMATION_MS,
  RECYCLE_STAGGER_MS,
  stepAnimationMs,
} from '../animationTiming'
import type { Card, Suit } from '../domain/cards'
import { isFullyRevealed } from '../domain/autoComplete'
import { getLegalDestinations, getMovingCards, recycledCardCount, type MoveCommand, type PileRef } from '../domain/moves'
import { isSamePileTarget, isSelectable, resolveClick, type ClickTarget } from '../domain/selection'
import { isDialogOpen, useDialogFocus } from '../composables/useDialogFocus'
import { useKeyboardShortcuts } from '../composables/useKeyboardShortcuts'
import { formatDay } from '../formatDay'
import { formatElapsed } from '../formatElapsed'
import type { Shortcut } from '../keyboardShortcuts'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'
import {
  computeCardPositions,
  computeMovedCardIds,
  exceedsDragThreshold,
  hitTestDropTarget,
  stackOffsets,
  wasteFanSize,
  wasteOffsets,
  type CardPosition,
  type DestinationHighlightLevel,
  type HighlightLevel,
  type SlotLayout,
} from './boardLayout'
import type { BoardGame } from './boardGame'
import AppIcon from './AppIcon.vue'
import CardAnimationLayer from './CardAnimationLayer.vue'
import FoundationPile from './FoundationPile.vue'
import HintMarks from './HintMarks.vue'
import HintMessage from './HintMessage.vue'
import StockPile from './StockPile.vue'
import TableauColumn from './TableauColumn.vue'
import WastePile from './WastePile.vue'

const SUITS: Suit[] = ['clubs', 'diamonds', 'hearts', 'spades']

const CONFETTI_COLORS = ['#ffb300', '#ff5252', '#40c4ff', '#69f0ae', '#e040fb', '#ffee58']

// Fixed, computed spread rather than Math.random() — deterministic, like
// the rest of this codebase's presentation math (e.g. computeCardPositions)
// — burst from two origins (one per cracker emoji either side of the
// title), each covering half the pieces via the alternating `side`.
const CONFETTI_PIECES = Array.from({ length: 24 }, (_, i) => {
  const side = i % 2 === 0 ? -1 : 1
  const angleDeg = 200 + ((i * 47) % 140)
  const angle = (angleDeg * Math.PI) / 180
  const distance = 60 + ((i * 29) % 60)
  const dx = Math.cos(angle) * distance * side
  const dy = Math.sin(angle) * distance + 40
  const rotate = 180 + ((i * 53) % 360)
  const delay = (i % 6) * 40

  return {
    id: i,
    style: {
      left: side < 0 ? '32%' : '68%',
      top: '22%',
      '--dx': `${dx}px`,
      '--dy': `${dy}px`,
      '--rotate': `${rotate}deg`,
      '--delay': `${delay}ms`,
      '--piece-color': CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    },
  }
})

const props = defineProps<{
  /** Shown instead of the player's own game (see PracticeView.vue). */
  game?: BoardGame
}>()

const store: BoardGame = props.game ?? useGameStore()
const settings = useSettingsStore()
const selection = ref<PileRef | null>(null)
const showAutoCompletePrompt = ref(false)

// A fresh deal (newGame) reuses the same pile shapes as the previous game,
// so a leftover selection can otherwise keep resolving to a real-looking
// card instead of clearing — drop it whenever a new game actually starts.
watch(
  () => store.gameEpoch,
  () => {
    selection.value = null
    endDrag()
  },
)

// Pointer-drag ("grab and move") state — an alternative input path to the
// click-based select/destination flow above, not a replacement: a
// pointerdown that never moves past DRAG_THRESHOLD_PX is left alone so the
// native click that follows it still drives the existing two-step
// selection exactly as before. Only once movement crosses that threshold
// does this take over, at which point it clears any click-based
// `selection` so the two input methods can't both be "active" at once.
interface DragState {
  from: PileRef
  cardIds: string[]
  pointerId: number
  startX: number
  startY: number
  dx: number
  dy: number
  startedDrag: boolean
}

const dragState = ref<DragState | null>(null)

// Comfortably above CardAnimationLayer's own ANIMATING_Z_OFFSET (1000) so a
// dragged card always wins even in the split second where a drop also
// marks it as "animating" into its new resting spot.
const DRAGGING_Z_OFFSET = 2000

function endDrag() {
  const drag = dragState.value
  dragState.value = null
  // Dropped where it can't go, a card takes as long to get back as any other
  // move. A drop that is a move replaces this with the move's own cards.
  if (drag?.startedDrag) markAnimating(new Set(drag.cardIds), CARD_MOVE_ANIMATION_MS)
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('pointerup', handlePointerUp)
  window.removeEventListener('pointercancel', handlePointerCancel)
}

// A drag that ends on the card it began on is followed by a click. The player
// may have thought better of it, so that click doesn't move the card by
// itself. The browser may not send one, hence a time rather than a flag.
const CLICK_AFTER_DRAG_MS = 300
let draggedUntil = -Infinity

function handleDragStart(from: PileRef, event: PointerEvent) {
  // event.button is 0 for touch/pen contact and a primary-button mouse
  // press; a right- or middle-click shouldn't start a drag (or fight the
  // browser's own context menu on release).
  draggedUntil = -Infinity
  if (!store.isPlayable || store.isAnimating || dragState.value || event.button !== 0) return
  const movingCards = getMovingCards(store.state, from)
  if (!movingCards) return

  dragState.value = {
    from,
    cardIds: movingCards.map((card) => card.id),
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    dx: 0,
    dy: 0,
    startedDrag: false,
  }

  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', handlePointerUp)
  window.addEventListener('pointercancel', handlePointerCancel)
}

function handlePointerMove(event: PointerEvent) {
  const drag = dragState.value
  if (!drag || event.pointerId !== drag.pointerId) return

  const dx = event.clientX - drag.startX
  const dy = event.clientY - drag.startY

  if (!drag.startedDrag && exceedsDragThreshold(dx, dy)) {
    selection.value = null
    store.clearHint()
    dragState.value = { ...drag, dx, dy, startedDrag: true }
    return
  }

  dragState.value = { ...drag, dx, dy }
}

function handlePointerUp(event: PointerEvent) {
  const drag = dragState.value
  if (!drag || event.pointerId !== drag.pointerId) return
  endDrag()

  // Movement never crossed the threshold — this was a tap, not a drag, and
  // the click event still coming handles selection. That click also follows
  // a drag released over the card it began on, and is left to select the
  // card there too: it may well be a tap that slipped.
  if (!drag.startedDrag) return
  draggedUntil = performance.now()

  const boardRect = boardEl.value?.getBoundingClientRect()
  const to =
    boardRect && slotLayout.value
      ? hitTestDropTarget(
          { x: event.clientX - boardRect.left, y: event.clientY - boardRect.top },
          slotLayout.value,
          cardWidthPx.value,
          cardHeightPx.value,
        )
      : null

  // store.move safely no-ops (returns false, no state change) for a
  // geometrically-hit but rules-illegal destination — same guarantee
  // click-based moves already rely on — so the dropped card's visual
  // position simply falls back to its unchanged pile slot, which reads as
  // a "snap back" for free via the same CSS transition normal moves use.
  if (to && store.isPlayable && !store.isAnimating) {
    const applied = store.move({ from: drag.from, to })
    if (applied) focusCardById(drag.cardIds[0])
  }
}

function handlePointerCancel(event: PointerEvent) {
  const drag = dragState.value
  if (!drag || event.pointerId !== drag.pointerId) return
  endDrag()
}

// Live-measured slot positions, not fixed rem math: the board is centered
// and its cards scale with the screen, so where they really are must come
// from the actual DOM rather than an assumption about the CSS layout.
//
// boardEl is what scrolls inside scrollEl. Positions are relative to it, not
// to the visible area, so scrolling changes none of them.
const boardEl = ref<HTMLElement | null>(null)
const scrollEl = ref<HTMLElement | null>(null)
const stockSlotEl = ref<HTMLElement | null>(null)
const wasteSlotEl = ref<HTMLElement | null>(null)
const foundationSlotEls: Partial<Record<Suit, HTMLElement>> = {}
const tableauSlotEls: (HTMLElement | undefined)[] = []

function setFoundationSlotEl(suit: Suit, el: Element | null) {
  if (el instanceof HTMLElement) foundationSlotEls[suit] = el
}

function setTableauSlotEl(index: number, el: Element | null) {
  if (el instanceof HTMLElement) tableauSlotEls[index] = el
}

const slotLayout = ref<SlotLayout | null>(null)
// Real rendered card box size in px — needed (alongside slotLayout) to
// hit-test where a drag was dropped, since --card-width/--card-height are a
// responsive clamp() (see style.css), not a fixed rem convertible with a
// single root-font-size constant.
const cardWidthPx = ref(0)
const cardHeightPx = ref(0)
// How tall a tableau column can get, in card heights, before the board has
// to scroll. Unlimited until there is a real layout to measure.
const columnRoom = ref(Infinity)

function measureSlots() {
  const boardRect = boardEl.value?.getBoundingClientRect()
  if (!boardRect || !stockSlotEl.value || !wasteSlotEl.value) return
  if (tableauSlotEls.length < 7 || tableauSlotEls.some((el) => !el)) return
  if (SUITS.some((suit) => !foundationSlotEls[suit])) return

  const relative = (el: HTMLElement): { x: number; y: number } => {
    const rect = el.getBoundingClientRect()
    return { x: rect.left - boardRect.left, y: rect.top - boardRect.top }
  }

  slotLayout.value = {
    stock: relative(stockSlotEl.value),
    waste: relative(wasteSlotEl.value),
    foundations: {
      clubs: relative(foundationSlotEls.clubs!),
      diamonds: relative(foundationSlotEls.diamonds!),
      hearts: relative(foundationSlotEls.hearts!),
      spades: relative(foundationSlotEls.spades!),
    },
    tableau: tableauSlotEls.map((el) => relative(el!)),
  }

  const cardRect = stockSlotEl.value.getBoundingClientRect()
  cardWidthPx.value = cardRect.width
  cardHeightPx.value = cardRect.height

  const visibleHeight = scrollEl.value?.clientHeight ?? 0
  const paddingBottom = parseFloat(getComputedStyle(boardEl.value!).paddingBottom) || 0
  columnRoom.value =
    visibleHeight > 0 && cardRect.height > 0
      ? (visibleHeight - slotLayout.value.tableau[0]!.y - paddingBottom) / cardRect.height
      : Infinity
}

// This moves the piles without changing the size of anything.
watch(() => settings.deckOnRight, measureSlots, { flush: 'post' })

let resizeObserver: ResizeObserver | null = null

onMounted(async () => {
  await nextTick()
  measureSlots()

  // The visible area, not its content: the content's height follows the
  // columns, which follow this measurement.
  if (typeof ResizeObserver !== 'undefined' && scrollEl.value) {
    resizeObserver = new ResizeObserver(() => measureSlots())
    resizeObserver.observe(scrollEl.value)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  endDrag()
})

const columnOffsets = computed(() =>
  store.state.tableau.map((column) => stackOffsets(column, columnRoom.value)),
)

const wasteCardOffsets = computed(() => wasteOffsets(store.state, settings.deckOnRight))

const cardPositions = computed(() => {
  if (!slotLayout.value) return new Map()
  const card = { width: cardWidthPx.value, height: cardHeightPx.value }
  return computeCardPositions(store.state, slotLayout.value, card, columnOffsets.value, wasteCardOffsets.value)
})

const draggingCardIds = computed<ReadonlySet<string>>(() =>
  dragState.value?.startedDrag ? new Set(dragState.value.cardIds) : new Set(),
)

// What CardAnimationLayer actually renders: cardPositions above, with the
// currently-dragged card(s) overridden to follow the pointer instead of
// sitting at their (unchanged, since state hasn't moved yet) pile slot.
// Dropping clears dragState, so this falls straight back to cardPositions —
// which, combined with CardAnimationLayer's normal transition, is what
// makes an illegal or missed drop "snap back" without any extra code.
const displayedCardPositions = computed<Map<string, CardPosition>>(() => {
  const drag = dragState.value
  if (!drag?.startedDrag) return cardPositions.value

  const overridden = new Map(cardPositions.value)
  for (const id of drag.cardIds) {
    const pos = overridden.get(id)
    if (!pos) continue
    overridden.set(id, { x: pos.x + drag.dx, y: pos.y + drag.dy, z: pos.z + DRAGGING_Z_OFFSET })
  }
  return overridden
})

// How long each card takes. Auto-complete cascade steps animate faster than
// a manual move. For how long the whole step takes, see stepAnimationMs.
const cardAnimationDurationMs = computed(() =>
  store.isAutoCompleting ? AUTO_COMPLETE_CARD_MOVE_ANIMATION_MS : CARD_MOVE_ANIMATION_MS,
)

// Cards that just relocated (pile and/or index changed) get bumped above
// the rest of the layer for the duration of the move's CSS transition, so
// they never visually dip behind another pile while sliding across it.
// Pure diff of before/after state — doesn't know or care what kind of
// action caused the change, so it can't affect move legality, scoring,
// undo, or persistence.
const animatingCardIds = ref<ReadonlySet<string>>(new Set())
// The waste goes back card by card: the first to leave is its top card,
// which ends up at the bottom of the stock.
const animationDelays = ref<ReadonlyMap<string, number>>(new Map())
let animatingCardsTimer: ReturnType<typeof setTimeout> | null = null

function markAnimating(cardIds: ReadonlySet<string>, durationMs: number) {
  animatingCardIds.value = cardIds
  if (animatingCardsTimer !== null) clearTimeout(animatingCardsTimer)
  animatingCardsTimer = setTimeout(endAnimating, durationMs)
}

// The browser may set the cards off late, above all at the first move after
// the start, so the time alone doesn't tell that they have landed.
const LANDING_CHECK_MS = 30

function endAnimating() {
  const running = boardEl.value?.getAnimations?.({ subtree: true }) ?? []
  if (running.some((animation) => animation instanceof CSSTransition)) {
    animatingCardsTimer = setTimeout(endAnimating, LANDING_CHECK_MS)
    return
  }
  animatingCardsTimer = null
  animatingCardIds.value = new Set()
  animationDelays.value = new Map()
}

/** Whether a pile that holds cards has none in its place at the moment, as
 * all of them are on their way or held by the pointer. Its empty frame is
 * drawn as long as that lasts, or there would be nothing at all to see. */
function isVacant(pile: readonly Card[]): boolean {
  return (
    pile.length > 0 &&
    pile.every(({ id }) => animatingCardIds.value.has(id) || draggingCardIds.value.has(id))
  )
}

watch(
  () => store.state,
  (next, previous) => {
    if (!previous) return
    const moved = computeMovedCardIds(previous, next)
    if (moved.size === 0) return

    // A selection is a pile position, not a card: once cards have moved
    // (undo, redo, a stock click), the same position can hold a different
    // card the player never picked, so drop it. Clock ticks and
    // pause/resume move nothing and never get this far.
    selection.value = null
    // So is what a drag holds. A second pointer can reach the stock or the
    // Undo button meanwhile, and the drop would move that different card.
    endDrag()

    const isStaggered = !store.isAutoCompleting && recycledCardCount(previous, next) > 0
    animationDelays.value = new Map(
      isStaggered ? next.stock.map((card, index) => [card.id, index * RECYCLE_STAGGER_MS]) : [],
    )
    markAnimating(moved, stepAnimationMs(previous, next, store.isAutoCompleting))
  },
)

onBeforeUnmount(() => {
  if (animatingCardsTimer !== null) clearTimeout(animatingCardsTimer)
})

// Move navigation: highlights only the current selection's legal
// destinations, reusing getLegalDestinations (itself built on the same
// canPlaceOnTableau/canPlaceOnFoundation checks applyMove uses) — never an
// independent judgment of legality, and never a suggestion of the "best"
// move. A single destination is shown stronger than several.
//
// The receiving card itself is highlighted, not the whole column: an empty
// pile has no card to highlight, so that case still gets a frame on its own
// empty-slot button (tableauHighlight/foundationHighlight below); a pile
// that already holds cards gets its top card highlighted instead, via
// destinationCardHighlights — CardAnimationLayer, not the (invisible,
// opacity:0) ghost card underneath, is what the player actually sees, so
// that's where this has to be applied to be visible at all.
const legalDestinations = computed<PileRef[]>(() => {
  // An in-progress drag always shows its legal destinations — this is the
  // drag's own direct feedback, not the optional click-based hint the
  // moveNavigationEnabled setting gates below.
  if (dragState.value?.startedDrag) {
    return getLegalDestinations(store.state, dragState.value.from)
  }
  if (!settings.moveNavigationEnabled || !selection.value) return []
  return getLegalDestinations(store.state, selection.value)
})

function highlightLevelFor(predicate: (destination: PileRef) => boolean): HighlightLevel {
  const destinations = legalDestinations.value
  if (!destinations.some(predicate)) return 'none'
  return destinations.length === 1 ? 'strong' : 'weak'
}

// Empty-slot frame only — 'none' whenever the pile already has a card, since
// that case is handled by destinationCardHighlights instead.
function tableauHighlight(columnIndex: number): HighlightLevel {
  if ((store.state.tableau[columnIndex]?.length ?? 0) > 0) return 'none'
  return highlightLevelFor((d) => d.type === 'tableau' && d.column === columnIndex)
}

function foundationHighlight(suit: Suit): HighlightLevel {
  if (store.state.foundations[suit].length > 0) return 'none'
  return highlightLevelFor((d) => d.type === 'foundation' && d.suit === suit)
}

const destinationCardHighlights = computed<ReadonlyMap<string, DestinationHighlightLevel>>(() => {
  const destinations = legalDestinations.value
  const level: DestinationHighlightLevel = destinations.length === 1 ? 'strong' : 'weak'
  const map = new Map<string, DestinationHighlightLevel>()

  for (const destination of destinations) {
    if (destination.type === 'tableau') {
      const column = store.state.tableau[destination.column]
      const top = column?.[column.length - 1]
      if (top) map.set(top.id, level)
    } else if (destination.type === 'foundation') {
      const pile = store.state.foundations[destination.suit]
      const top = pile[pile.length - 1]
      if (top) map.set(top.id, level)
    }
  }

  return map
})

// The move that reveals the board also asks for focus on the moved card
// (focusCardById), but the prompt it brings up comes first; the card gets
// focus once the prompt is declined.
let cardToRefocus: string | null = null
const autoCompletePromptEl = ref<HTMLElement | null>(null)
useDialogFocus(autoCompletePromptEl, dismissAutoCompletePrompt)

// Prompt once, right when auto-complete newly becomes able to finish the
// board — not on every re-render, and not again just because the player
// paused/resumed. `immediate: true` also covers a game restored from
// localStorage that was *already* that far the moment it loads (e.g. the
// player quit right after revealing the last card): without it, a lazy watch
// only fires on a false→true transition, and there is no such transition to
// observe here, so the prompt would otherwise never appear even though the
// manual button is already enabled.
// With three cards at a time, a revealed board can go back and forth between
// the two. Whoever has said no isn't asked again until a card is face down.
let wasAsked = false
watch(
  [() => isFullyRevealed(store.state), () => store.isFinishable],
  ([isRevealed, isFinishable]) => {
    if (!isRevealed) wasAsked = false
    showAutoCompletePrompt.value = isFinishable && !wasAsked
    if (isFinishable) wasAsked = true
    cardToRefocus = null
  },
  { immediate: true },
)

function confirmAutoComplete() {
  if (store.isAnimating) return
  store.autoComplete()
  showAutoCompletePrompt.value = false
}

function dismissAutoCompletePrompt() {
  showAutoCompletePrompt.value = false
  if (cardToRefocus) focusCardById(cardToRefocus)
  cardToRefocus = null
}

// A move re-renders both the source and destination pile's own v-for list,
// so the moved card's <button> is destroyed in one and a fresh one mounted
// in the other — Vue has no way to carry a DOM node's focus across that
// boundary. Without this, a keyboard player's focus silently falls back to
// <body> after every single move, forcing them to Tab in from the top of
// the page again just to make their next move. Re-focusing the same card by
// its stable id, once it's re-rendered at its new pile, is what keeps a
// keyboard-only game playable move after move.
async function focusCardById(cardId: string) {
  await nextTick()
  if (winScreenEl.value) return // which has the focus now
  if (autoCompletePromptEl.value) {
    cardToRefocus = cardId
    return
  }
  boardEl.value?.querySelector<HTMLElement>(`[data-testid="card-${cardId}"]`)?.focus()
}

// Not a modal dialog: the header stays in reach, and its menu can be opened
// over this. So unlike useDialogFocus, it neither keeps Tab inside nor comes
// first for Escape.
const winScreenEl = ref<HTMLElement | null>(null)
const isWinScreenClosed = ref(false)
watch(
  () => [store.isWon, store.gameEpoch],
  () => {
    isWinScreenClosed.value = false
  },
)

watch(
  winScreenEl,
  (el) => {
    const active = document.activeElement
    // Auto-complete can end behind a menu or a dialog the player has opened.
    // The button that started it is disabled by now, but may keep the focus.
    const isFree =
      !active || active === document.body || active.matches(':disabled') || active.closest('.game-board')
    if (el && isFree) el.focus()
  },
  { flush: 'post' },
)

/** Not before the last card has landed: until then a tap was meant for the
 * board, where the buttons weren't yet a moment ago. */
async function leaveWinScreen(act: () => void) {
  if (store.isAnimating) return
  act()
  await nextTick()
  focusStock()
}

const closeWinScreen = () =>
  leaveWinScreen(() => {
    isWinScreenClosed.value = true
  })

const startNextGame = () => leaveWinScreen(() => store.newGame())

// On `window`, behind the menus: one of them may have used up the press.
// Not one of the keyboard shortcuts, since those can be turned off.
function handleEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || isDialogOpen() || !winScreenEl.value) return
  event.preventDefault()
  void closeWinScreen()
}
onMounted(() => window.addEventListener('keydown', handleEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', handleEscape))

function focusStock() {
  stockSlotEl.value?.querySelector('button')?.focus()
}

// Keyboard focus lands on the invisible interactive card, so its ring has
// to be drawn on the visible copy in CardAnimationLayer instead. Read back
// from the DOM rather than tracked from events: only the browser knows
// whether focus should be visible (:focus-visible — keyboard, not mouse).
const focusedCardId = ref<string | null>(null)

function syncFocusedCard() {
  const active = document.activeElement
  const testId =
    active instanceof HTMLElement &&
    boardEl.value?.contains(active) &&
    active.matches(':focus-visible')
      ? active.dataset.testid
      : undefined
  focusedCardId.value = testId?.startsWith('card-') ? testId.slice('card-'.length) : null
}

// A focused card that changes piles is destroyed and re-created, and
// removing a focused element fires no focusout, so also re-check once each
// state change has rendered.
watch(() => store.state, syncFocusedCard, { flush: 'post' })

function handleClick(target: ClickTarget) {
  if (!store.isPlayable || store.isAnimating) return
  refusedCardIds.value = new Set()
  store.clearHint()

  if (target.type === 'stock') {
    store.clickStock()
    return
  }

  // Captured before store.move runs (attemptMove, below) — by the time it
  // returns, the moving cards' pile has already changed, so command.from no
  // longer resolves to them.
  let movedAnchorCardId: string | null = null
  const isDeselecting = selection.value !== null && isSamePileTarget(selection.value, target)
  const isOneTap = isOneTapMove.value && performance.now() - draggedUntil > CLICK_AFTER_DRAG_MS
  const attemptMove = (command: MoveCommand) => {
    const anchor = getMovingCards(store.state, command.from)?.[0]?.id ?? null
    const applied = store.move(command)
    if (applied) movedAnchorCardId = anchor
    return applied
  }
  selection.value = resolveClick(store.state, selection.value, target, attemptMove, isOneTap)

  if (movedAnchorCardId) focusCardById(movedAnchorCardId)
  else if (isOneTap && !isDeselecting && !selection.value) void refuse(target)
}

// The practice teaches the two steps, so there it always takes both.
const isOneTapMove = computed(() => settings.oneTapMove && !props.game)

// A card selected before the visit to Settings would take the first tap after
// it: that only clears the selection, as if the setting had no effect yet.
// Right away, so that it can't clear one made after the change.
watch(
  isOneTapMove,
  () => {
    selection.value = null
  },
  { flush: 'sync' },
)

// Shaken for a moment: a tap that did nothing would look as if it missed.
const REFUSAL_MS = 300
const refusedCardIds = ref<ReadonlySet<string>>(new Set())
let refusalTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(refusalTimer))

async function refuse(target: ClickTarget) {
  const cards = isSelectable(store.state, target) ? getMovingCards(store.state, target as PileRef) : null
  if (!cards) return
  clearTimeout(refusalTimer)
  await nextTick() // so that the same card starts over
  refusedCardIds.value = new Set(cards.map((card) => card.id))
  refusalTimer = setTimeout(() => (refusedCardIds.value = new Set()), REFUSAL_MS)
}

// Catches every click that bubbles up to the board. Buttons (piles, cards,
// prompts) handle their own; a face-down card isn't blank either — missing
// an intended destination by a few pixels shouldn't cost the selection.
function handleBoardClick(event: MouseEvent) {
  if (!store.isPlayable || store.isAnimating) return
  if ((event.target as Element).closest('button, .playing-card')) return
  selection.value = null
  store.clearHint()
}

// Each does what its button does, under the same conditions.
function runShortcut(shortcut: Shortcut): boolean {
  if (shortcut === 'deselect') {
    if (!store.isPlayable || !(selection.value || store.hint)) return false
    selection.value = null
    store.clearHint()
    return true
  }

  // Moving cards would make the player lose the one they are holding.
  if (dragState.value) return true

  keepFocusOnBoard(() => {
    if (shortcut === 'pause') {
      if (store.state.status === 'paused') store.resume()
      else store.pause()
      return
    }
    if (store.isAnimating) return
    if (shortcut === 'undo' && store.canUndo) store.undo()
    if (shortcut === 'redo' && store.canRedo) store.redo()
    if (shortcut === 'draw' && store.isPlayable) store.clickStock()
    if (shortcut === 'hint') void store.showHint()
    if (shortcut === 'auto') void store.autoComplete()
  })
  return true
}

useKeyboardShortcuts(runShortcut)

// A button keeps the focus when it is used; a shortcut leaves it on a card,
// which may move to another pile or, while paused, be hidden.
let focusedBeforePause: HTMLElement | null = null

async function keepFocusOnBoard(act: () => void) {
  const active = document.activeElement
  const focused = active instanceof HTMLElement && boardEl.value?.contains(active) ? active : null
  const cardId = focused?.dataset.testid?.match(/^card-(.+)$/)?.[1]
  const wasPaused = store.state.status === 'paused'

  act()

  const isPaused = store.state.status === 'paused'
  if (isPaused && !wasPaused) focusedBeforePause = focused
  await nextTick()
  if (wasPaused && !isPaused) {
    if (document.activeElement === document.body) focusedBeforePause?.focus()
    focusedBeforePause = null
  } else if (focused && !focused.isConnected) {
    // Back in the deck, or face down again: the deck is the nearest thing.
    if (cardId) await focusCardById(cardId)
    if (!autoCompletePromptEl.value && document.activeElement === document.body) {
      focusStock()
    }
  }
}

// The clock is stopped while paused, so the cards must not be there to
// study. visibility rather than just an opaque cover: it also takes them
// out of the tab order and away from screen readers, while keeping the
// layout (and the measured slots) exactly as it was.
const pausedVisibility = computed(() =>
  store.state.status === 'paused' ? ({ visibility: 'hidden' } as const) : undefined,
)

function isSelected(target: ClickTarget): boolean {
  const s = selection.value
  if (!s) return false
  if (s.type === 'waste' && target.type === 'waste') return true
  if (s.type === 'foundation' && target.type === 'foundation') return s.suit === target.suit
  return false
}

function tableauSelectedFromIndex(columnIndex: number): number | null {
  const s = selection.value
  if (!s || s.type !== 'tableau' || s.column !== columnIndex) return null
  return s.cardIndex ?? null
}

const selectedCardIds = computed<ReadonlySet<string>>(() => {
  const s = selection.value
  if (!s) return new Set()

  if (s.type === 'waste') {
    const top = store.state.waste[store.state.waste.length - 1]
    return top ? new Set([top.id]) : new Set()
  }

  if (s.type === 'foundation') {
    const pile = store.state.foundations[s.suit]
    const top = pile[pile.length - 1]
    return top ? new Set([top.id]) : new Set()
  }

  if (s.type === 'tableau') {
    const column = store.state.tableau[s.column] ?? []
    return new Set(column.slice(s.cardIndex ?? 0).map((card) => card.id))
  }

  return new Set()
})

/** The move to show; undefined if there is none to show. */
const hintedMove = computed(() => {
  if (store.hint?.type === 'move') return store.hint.command
  return store.hint?.type === 'stock' ? null : undefined
})

/** What the player has taken hold of, by a tap or by dragging it. */
const held = computed(() => (dragState.value?.startedDrag ? dragState.value.from : selection.value))
defineExpose({ held })
</script>

<template>
  <div
    class="game-board"
    @click="handleBoardClick"
    @focusin="syncFocusedCard"
    @focusout="syncFocusedCard"
    @keyup="syncFocusedCard"
  >
    <div ref="scrollEl" class="board-scroll">
      <div ref="boardEl" class="board-content">
        <div class="top-row" :class="{ 'deck-on-right': settings.deckOnRight }" :style="pausedVisibility">
          <div ref="stockSlotEl" class="pile-slot stock-slot">
            <StockPile
              :stock-count="store.state.stock.length"
              :waste-count="store.state.waste.length"
              @click="handleClick({ type: 'stock' })"
            />
          </div>
          <div ref="wasteSlotEl" class="pile-slot waste-slot">
            <WastePile
              :waste="store.state.waste"
              :fan-size="wasteFanSize(store.state)"
              :offset="wasteCardOffsets.at(-1)"
              :selected="isSelected({ type: 'waste' })"
              :vacant="isVacant(store.state.waste)"
              :card-design="settings.cardDesign"
              @click="handleClick({ type: 'waste' })"
              @dragstart="(event) => handleDragStart({ type: 'waste' }, event)"
            />
          </div>
          <div class="spacer" />
          <div
            v-for="suit in SUITS"
            :key="suit"
            class="pile-slot"
            :ref="(el) => setFoundationSlotEl(suit, el as Element | null)"
          >
            <FoundationPile
              :suit="suit"
              :pile="store.state.foundations[suit]"
              :selected="isSelected({ type: 'foundation', suit })"
              :highlight="foundationHighlight(suit)"
              :vacant="isVacant(store.state.foundations[suit])"
              :card-design="settings.cardDesign"
              @click="handleClick({ type: 'foundation', suit })"
              @dragstart="(event) => handleDragStart({ type: 'foundation', suit }, event)"
            />
          </div>
        </div>

        <div class="tableau-row" :style="pausedVisibility">
          <div
            v-for="(column, columnIndex) in store.state.tableau"
            :key="columnIndex"
            class="pile-slot"
            :ref="(el) => setTableauSlotEl(columnIndex, el as Element | null)"
          >
            <TableauColumn
              :column="column"
              :column-index="columnIndex"
              :selected-from-index="tableauSelectedFromIndex(columnIndex)"
              :offsets="columnOffsets[columnIndex]"
              :highlight="tableauHighlight(columnIndex)"
              :vacant="isVacant(column)"
              :card-design="settings.cardDesign"
              @select="(cardIndex) => handleClick({ type: 'tableau', column: columnIndex, cardIndex })"
              @dragstart="
                (cardIndex, event) => handleDragStart({ type: 'tableau', column: columnIndex, cardIndex }, event)
              "
            />
          </div>
        </div>

        <CardAnimationLayer
          v-if="slotLayout"
          :style="pausedVisibility"
          :state="store.state"
          :positions="displayedCardPositions"
          :selected-card-ids="selectedCardIds"
          :refused-card-ids="refusedCardIds"
          :focused-card-id="focusedCardId"
          :animating-card-ids="animatingCardIds"
          :dragging-card-ids="draggingCardIds"
          :destination-highlights="destinationCardHighlights"
          :animation-duration-ms="cardAnimationDurationMs"
          :animation-delays="animationDelays"
          :card-design="settings.cardDesign"
          :card-back="settings.cardBack"
          :spatz-back="settings.spatzBack"
        />
        <HintMarks
          v-if="slotLayout && hintedMove !== undefined"
          :state="store.state"
          :command="hintedMove"
          :positions="cardPositions"
          :slots="slotLayout"
          :card="{ width: cardWidthPx, height: cardHeightPx }"
          :column-room="columnRoom"
          :card-design="settings.cardDesign"
        />
      </div>
    </div>

    <HintMessage v-if="!props.game" :state="store.state" :hint="store.hint" :is-finding="store.isFindingHint" />

    <!-- Over the emptied board (see pausedVisibility), so nothing needs
         darkening. It has no button of its own: Resume is in the dock
         (GameToolbar.vue, or MobilePlayBar.vue on a phone), which stays
         above this overlay. -->
    <div v-if="store.state.status === 'paused'" class="pause-overlay modal-overlay" role="status">
      <p class="pause-title">Paused</p>
    </div>

    <div
      v-if="showAutoCompletePrompt && store.isPlayable"
      ref="autoCompletePromptEl"
      class="auto-complete-prompt modal-overlay"
      role="alertdialog"
      tabindex="-1"
      aria-label="Auto-complete the game?"
    >
      <div class="modal-card modal-card--message glass glass--deep">
        <p class="prompt-title">Auto-complete the game?</p>
        <div class="prompt-actions">
          <button type="button" class="btn" @click="confirmAutoComplete">YES</button>
          <button type="button" class="btn btn--quiet" @click="dismissAutoCompletePrompt">NO</button>
        </div>
      </div>
    </div>

    <div
      v-if="store.isWon && !isWinScreenClosed"
      ref="winScreenEl"
      class="win-banner modal-overlay"
      role="dialog"
      tabindex="-1"
      aria-labelledby="win-title"
      aria-describedby="win-stats"
    >
      <div class="win-card modal-card modal-card--message glass glass--deep">
        <span
          v-for="piece in CONFETTI_PIECES"
          :key="piece.id"
          class="confetti-piece"
          :style="piece.style"
          aria-hidden="true"
        />
        <div class="win-title-row">
          <span class="cracker" aria-hidden="true">🎉</span>
          <p id="win-title" class="win-title">You Win!</p>
          <span class="cracker" aria-hidden="true">🎉</span>
        </div>
        <p v-if="store.wonDailyStreak > 0" class="daily-win">
          Daily Deal cleared<template v-if="store.wonDailyStreak > 1">, {{ store.wonDailyStreak }} days in a row</template>
        </p>
        <p v-else-if="store.wonLateDay" class="daily-win">
          Daily Deal of {{ formatDay(store.wonLateDay, { month: 'long', day: 'numeric' }) }} cleared
        </p>
        <p v-if="store.completedMonth" class="month-complete">
          <AppIcon name="trophy" />
          {{ formatDay(`${store.completedMonth}-01`, { month: 'long' }) }} complete
        </p>
        <dl id="win-stats" class="win-stats">
          <div>
            <dt>Score</dt>
            <dd>{{ store.state.score }}</dd>
            <dd v-if="store.newRecords.includes('score')" class="new-record">New record</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd>{{ formatElapsed(store.state.elapsedSeconds) }}</dd>
            <dd v-if="store.newRecords.includes('time')" class="new-record">New record</dd>
          </div>
          <div>
            <dt>Moves</dt>
            <dd>{{ store.state.moveCount }}</dd>
            <dd v-if="store.newRecords.includes('moves')" class="new-record">New record</dd>
          </div>
          <div>
            <dt>Seed</dt>
            <dd class="selectable">{{ store.state.seed }}</dd>
          </div>
        </dl>
        <div class="prompt-actions">
          <button type="button" class="btn" @click="startNextGame">New Game</button>
          <button type="button" class="btn btn--quiet" @click="closeWinScreen">Close</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.game-board {
  position: relative;
  flex: 1;
  /* Takes the space that is left instead of growing with its cards, so
     that .board-scroll has something to scroll within. */
  min-height: 0;
}

.board-scroll {
  height: 100%;
  overflow-y: auto;
  /* A card focused from the keyboard is scrolled clear of the dock, not
     just to the edge of the screen behind it. */
  scroll-padding-bottom: var(--board-bottom-space);
}

.board-content {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--board-row-gap);
  min-height: 100%;
  box-sizing: border-box;
  padding: var(--board-margin);
  padding-bottom: calc(var(--board-margin) + var(--board-bottom-space));
}

/* Both rows are exactly seven columns wide, so the spacer comes out as the
   third column: the stock and waste stand over the first two and the
   foundations over the last four. */
.top-row,
.tableau-row {
  display: flex;
  flex: none;
  gap: var(--card-gap);
  width: calc((var(--card-width) * 7) + (var(--card-gap) * 6));
}

.spacer {
  flex: 1;
}

.pile-slot {
  position: relative;
  display: flex;
}

/* The foundations over the first four columns, in their usual order, and the
   stock in the corner. Only the looks change: Tab and screen readers still
   come to the deck first. */
.deck-on-right .spacer {
  order: 1;
}

.deck-on-right .waste-slot {
  order: 2;
}

.deck-on-right .stock-slot {
  order: 3;
}

/* Below the header and the dock, unlike other dialogs: those stay usable. */
.pause-overlay,
.auto-complete-prompt,
.win-banner {
  z-index: var(--z-overlay);
}

.pause-overlay {
  background: none;
}

.pause-title,
.win-title {
  margin: 0;
  font-size: 2.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.1;
}

.win-card {
  /* The confetti flies out of it. */
  overflow: visible;
}

.win-title-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.cracker {
  font-size: 1.75rem;
}

.daily-win {
  font-weight: 600;
  text-wrap: balance;
  line-height: 1.4;
}

.month-complete {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--color-selected);
  font-weight: 600;
  line-height: 1.4;
}

.win-stats {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.875rem 1.5rem;
  margin: 0;
}

.win-stats dt {
  margin-bottom: 0.25rem;
  color: var(--color-text-on-dark-soft);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1;
}

.win-stats dd {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.win-stats .new-record {
  margin-top: 0.375rem;
  padding: 0.25rem 0.625rem;
  border-radius: 999px;
  background: var(--color-selected);
  color: var(--color-ink);
  font-size: 0.75rem;
  white-space: nowrap;
}

.confetti-piece {
  position: absolute;
  width: 8px;
  height: 14px;
  border-radius: 2px;
  background: var(--piece-color);
  animation: confetti-burst 900ms ease-out var(--delay, 0ms) both;
  pointer-events: none;
}

@keyframes confetti-burst {
  0% {
    transform: translate(0, 0) rotate(0deg);
    opacity: 1;
  }
  30% {
    transform: translate(calc(var(--dx) * 0.6), calc(var(--dy) * 0.3 - 20px))
      rotate(calc(var(--rotate) * 0.5));
    opacity: 1;
  }
  100% {
    transform: translate(var(--dx), var(--dy)) rotate(var(--rotate));
    opacity: 0;
  }
}

/* A phone on its side: below the header, which stays in front, and with all
   four results in one row. */
@media (max-height: 480px) {
  .win-banner {
    padding-top: calc(60px + var(--safe-top));
  }

  .win-card {
    max-width: 32rem;
    gap: 0.75rem;
    padding-block: 1rem;
  }

  .win-stats {
    column-gap: 1.25rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .confetti-piece {
    animation: none;
    opacity: 0;
  }
}
</style>
