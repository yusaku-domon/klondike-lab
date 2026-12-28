import { SUITS, type Card, type Suit } from '../domain/cards'
import { drawCountOf, type GameState } from '../domain/deal'
import type { MoveCommand } from '../domain/moves'

// How much of each covered tableau card shows, in card heights, so stacking
// keeps the same look at every --card-height in style.css. There is nothing
// to read on a face-down card, so less of it shows.
export const FACE_UP_GAP = 0.31
const FACE_DOWN_GAP = 0.135
// The least that may show once a column has to be closed up to fit. For a
// face-up card that is only just enough to tell its suit in every card
// design; past that the board scrolls instead.
const MIN_FACE_UP_GAP = 1.6 / 6.5
const MIN_FACE_DOWN_GAP = 0.08

/**
 * Top of each card in a tableau column, in card heights from the top of the
 * column. `room` is how tall the column may get, in card heights: one that
 * doesn't fit has its face-down cards closed up first, then its face-up
 * ones, and if that isn't enough the board scrolls. The single source for
 * both the clickable cards (TableauColumn.vue) and the drawn ones
 * (computeCardPositions), so the two can never drift apart.
 */
export function stackOffsets(column: readonly Card[], room: number): number[] {
  const covered = column.slice(0, -1)
  const faceDown = covered.filter((card) => !card.faceUp).length
  const faceUp = covered.length - faceDown

  /** The gap for `count` cards that have `available` card heights between them. */
  const fit = (count: number, available: number, min: number, max: number) =>
    count === 0 ? max : Math.min(max, Math.max(min, available / count))
  const faceDownGap = fit(faceDown, room - 1 - faceUp * FACE_UP_GAP, MIN_FACE_DOWN_GAP, FACE_DOWN_GAP)
  const faceUpGap = fit(faceUp, room - 1 - faceDown * faceDownGap, MIN_FACE_UP_GAP, FACE_UP_GAP)

  let top = 0
  return column.map((card) => {
    const own = top
    top += card.faceUp ? faceUpGap : faceDownGap
    return own
  })
}

// Enough of each card to read its rank and suit, in card widths. Three cards
// then take up the slot of the waste and the free one beside it.
const WASTE_FAN_GAP = 0.5
const WASTE_FAN_SIZE = 3

/** How many cards of the waste lie side by side, the top one included. */
export const wasteFanSize = (state: GameState): number =>
  drawCountOf(state) === 1 ? 1 : Math.min(WASTE_FAN_SIZE, state.waste.length)

/**
 * Left of each waste card, in card widths from its slot. Drawing three cards,
 * the last ones lie side by side, always with the top one furthest right: on
 * the left edge is what tells the cards apart. With the deck on the right,
 * the free slot is on the other side, so there the top one stays in place.
 */
export function wasteOffsets(state: GameState, deckOnRight: boolean): number[] {
  const size = wasteFanSize(state)
  const first = state.waste.length - size
  return state.waste.map((_, index) => {
    const place = Math.max(0, index - first)
    return WASTE_FAN_GAP * (deckOnRight ? place - (size - 1) : place)
  })
}

export interface SlotPosition {
  x: number
  y: number
}

/**
 * Pixel positions of each pile's slot, measured live from the DOM (relative
 * to the game board's own top-left) rather than assumed from CSS: the board
 * is centered and its cards scale with the screen, so the positions depend
 * on the viewport and cannot be computed from fixed rem math alone.
 */
export interface SlotLayout {
  stock: SlotPosition
  waste: SlotPosition
  foundations: Record<Suit, SlotPosition>
  tableau: SlotPosition[]
}

export interface CardPosition {
  x: number
  y: number
  z: number
}

/**
 * Move-navigation hint strength, shared by every component that renders a
 * highlight (GameBoard, TableauColumn, FoundationPile, CardAnimationLayer)
 * so they can't drift out of sync with each other.
 */
export type HighlightLevel = 'none' | 'weak' | 'strong'

/** A destination always has one of these two — 'none' only applies to a
 * pile that isn't a legal destination, which never gets an entry at all. */
export type DestinationHighlightLevel = Exclude<HighlightLevel, 'none'>

export function computeCardPositions(
  state: GameState,
  slots: SlotLayout,
  card: { width: number; height: number },
  /** stackOffsets() of each tableau column. */
  columnOffsets: readonly (readonly number[])[],
  /** wasteOffsets(). */
  wasteOffsets: readonly number[],
): Map<string, CardPosition> {
  const positions = new Map<string, CardPosition>()

  state.stock.forEach(({ id }, index) => {
    positions.set(id, { x: slots.stock.x, y: slots.stock.y, z: index })
  })

  state.waste.forEach(({ id }, index) => {
    const x = slots.waste.x + (wasteOffsets[index] ?? 0) * card.width
    positions.set(id, { x, y: slots.waste.y, z: index })
  })

  SUITS.forEach((suit) => {
    const slot = slots.foundations[suit]
    state.foundations[suit].forEach(({ id }, index) => {
      positions.set(id, { x: slot.x, y: slot.y, z: index })
    })
  })

  state.tableau.forEach((column, columnIndex) => {
    const slot = slots.tableau[columnIndex]
    if (!slot) return
    column.forEach(({ id }, index) => {
      const y = slot.y + (columnOffsets[columnIndex]?.[index] ?? 0) * card.height
      positions.set(id, { x: slot.x, y, z: index })
    })
  })

  return positions
}

// Smaller than a real drag needs to feel deliberate, larger than the jitter
// a finger or mouse produces holding still — below this, a pointerdown+up
// is treated as a plain tap (the existing click-based selection handles
// it), not a drag.
export const DRAG_THRESHOLD_PX = 8

export function exceedsDragThreshold(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX
}

function isWithinSlot(
  point: SlotPosition,
  slot: SlotPosition,
  width: number,
  height: number,
): boolean {
  return (
    point.x >= slot.x && point.x <= slot.x + width && point.y >= slot.y && point.y <= slot.y + height
  )
}

/**
 * Which pile (if any) a drag ended over, given a board-relative drop point
 * and the same measured `SlotLayout` the animation layer positions cards
 * with. Foundations are tested as their own compact slot; a tableau column
 * has no fixed bottom edge (it grows as cards land in it), so a drop
 * anywhere in its horizontal lane at or below its slot counts — the player
 * doesn't have to land pixel-precisely on the last stacked card. Waste and
 * stock are never drop targets, matching MoveCommand['to']'s own type.
 */
export function hitTestDropTarget(
  point: SlotPosition,
  slots: SlotLayout,
  cardWidthPx: number,
  cardHeightPx: number,
): MoveCommand['to'] | null {
  for (const suit of SUITS) {
    if (isWithinSlot(point, slots.foundations[suit], cardWidthPx, cardHeightPx)) {
      return { type: 'foundation', suit }
    }
  }

  for (let column = 0; column < slots.tableau.length; column++) {
    const slot = slots.tableau[column]!
    if (point.x >= slot.x && point.x <= slot.x + cardWidthPx && point.y >= slot.y) {
      return { type: 'tableau', column }
    }
  }

  return null
}

function buildLocationMap(state: GameState): Map<string, string> {
  const map = new Map<string, string>()
  state.stock.forEach((card, index) => map.set(card.id, `stock:${index}`))
  state.waste.forEach((card, index) => map.set(card.id, `waste:${index}`))
  state.tableau.forEach((column, columnIndex) => {
    column.forEach((card, index) => map.set(card.id, `tableau:${columnIndex}:${index}`))
  })
  SUITS.forEach((suit) => {
    state.foundations[suit].forEach((card, index) => map.set(card.id, `foundation:${suit}:${index}`))
  })
  return map
}

/**
 * Card IDs whose pile (and/or position within that pile) differs between
 * the two states — i.e. the cards a move/draw/undo/auto-complete actually
 * relocated, as opposed to ones that merely got auto-flipped face up in
 * place. Pure and state-only: doesn't know or care what kind of action
 * caused the change, so it never touches domain/store logic.
 */
export function computeMovedCardIds(previous: GameState, next: GameState): Set<string> {
  const previousLocations = buildLocationMap(previous)
  const nextLocations = buildLocationMap(next)
  const moved = new Set<string>()

  for (const [id, location] of nextLocations) {
    if (previousLocations.get(id) !== location) moved.add(id)
  }

  return moved
}
