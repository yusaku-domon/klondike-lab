import { getCardColor, SUITS, type Card } from './cards'
import { drawCountOf, type DrawCount, type GameState } from './deal'
import type { MoveCommand } from './moves'

export type PlannedAction = { type: 'stock' } | { type: 'move'; command: MoveCommand }

/**
 * Search effort limit, in expanded positions. Counted rather than timed so
 * the same board always gets the same plan, on any device.
 */
export const MAX_EXPANDED_POSITIONS = 4000

// Fewest moves first; among equally short plans, fewest trips back through
// the waste (each costs points). A plan never needs anywhere near 64.
const MOVE_COST = 64

// The search visits thousands of positions, so it uses a compact form
// instead of GameState: a card is suitIndex * 13 + (rank - 1), and the
// stock and waste are one list in draw order, split at `drawn` (the waste
// is what comes before it). Its moves are replayed through applyMove by the
// caller, which stays the only authority on what is legal.
interface Position {
  drawCount: DrawCount
  deck: number[]
  drawn: number
  columns: number[][]
  /** Cards already up, per suit. */
  up: number[]
  cost: number
  estimate: number
  parent: Position | null
  action: PlannedAction | null
}

const suitOf = (card: number) => Math.floor(card / 13)
const rankOf = (card: number) => (card % 13) + 1
const isRed = SUITS.map((suit) => getCardColor(suit) === 'red')
const oppositeSuits = SUITS.map((_, suit) =>
  SUITS.map((_, other) => other).filter((other) => isRed[other] !== isRed[suit]),
)

const encode = (card: Card) => SUITS.indexOf(card.suit) * 13 + card.rank - 1

function stacksOn(card: number, target: number): boolean {
  return rankOf(card) === rankOf(target) - 1 && isRed[suitOf(card)] !== isRed[suitOf(target)]
}

function goesUp(position: Position, card: number): boolean {
  return position.up[suitOf(card)] === rankOf(card) - 1
}

/** Nothing left in play could ever need this card to stack on, so sending
 * it up now can't make the rest any longer: no alternatives to explore. */
function isSafeToSendUp(position: Position, card: number): boolean {
  const rank = rankOf(card)
  return rank <= 2 || oppositeSuits[suitOf(card)]!.every((suit) => position.up[suit]! >= rank - 1)
}

/** A lower bound on the moves still needed — never an overestimate, or the
 * search could settle for a plan that isn't the shortest. */
function movesStillNeeded({ drawCount, deck, drawn, columns }: Position): number {
  // Every card goes up once, and every stock card is drawn once.
  let moves = deck.length + Math.ceil((deck.length - drawn) / drawCount)
  for (const column of columns) moves += column.length

  // A waste card lying on a lower card of its own suit can't go up first,
  // so it costs an extra move: a stop in the tableau, or being redrawn,
  // possibly together with others.
  let blocked = 0
  const lowest = [14, 14, 14, 14]
  for (let i = 0; i < drawn; i++) {
    const suit = suitOf(deck[i]!)
    const rank = rankOf(deck[i]!)
    if (lowest[suit]! < rank) blocked += 1
    else lowest[suit] = rank
  }
  return moves + Math.ceil(blocked / drawCount)
}

function keyOf({ drawn, columns, up }: Position): string {
  // Column order doesn't matter, and the deck is whatever isn't elsewhere.
  const parts = columns.map((column) => String.fromCharCode(...column.map((card) => card + 1)))
  return `${drawn},${up.join()},${parts.sort().join('\0')}`
}

function nextPositions(position: Position): Position[] {
  const { drawCount, deck, drawn, columns, up } = position
  const next: Position[] = []
  const add = (changes: Partial<Position>, action: PlannedAction, cost = MOVE_COST) => {
    next.push({ ...position, ...changes, cost: position.cost + cost, parent: position, action })
  }
  const replaceColumns = (changed: Record<number, number[]>) =>
    columns.map((column, index) => changed[index] ?? column)
  const sendUp = (card: number, changes: Partial<Position>, from: MoveCommand['from']) => {
    const suit = suitOf(card)
    add(
      { ...changes, up: up.map((count, index) => (index === suit ? count + 1 : count)) },
      { type: 'move', command: { from, to: { type: 'foundation', suit: SUITS[suit]! } } },
    )
  }

  const wasteTop = deck[drawn - 1]
  const withoutWasteTop = () => ({
    deck: [...deck.slice(0, drawn - 1), ...deck.slice(drawn)],
    drawn: drawn - 1,
  })

  if (wasteTop !== undefined && goesUp(position, wasteTop)) {
    sendUp(wasteTop, withoutWasteTop(), { type: 'waste' })
    if (isSafeToSendUp(position, wasteTop)) return next
  }
  for (let index = 0; index < columns.length; index++) {
    const column = columns[index]!
    const top = column[column.length - 1]
    if (top === undefined || !goesUp(position, top)) continue
    sendUp(
      top,
      { columns: replaceColumns({ [index]: column.slice(0, -1) }) },
      { type: 'tableau', column: index, cardIndex: column.length - 1 },
    )
    if (isSafeToSendUp(position, top)) return next.slice(-1)
  }

  // Empty columns are interchangeable, so only ever consider the first.
  const firstEmpty = columns.findIndex((column) => column.length === 0)
  const accepts = (index: number, card: number) => {
    const target = columns[index]!.at(-1)
    return target === undefined ? index === firstEmpty && rankOf(card) === 13 : stacksOn(card, target)
  }

  for (let to = 0; to < columns.length; to++) {
    if (wasteTop !== undefined && accepts(to, wasteTop)) {
      add(
        { ...withoutWasteTop(), columns: replaceColumns({ [to]: [...columns[to]!, wasteTop] }) },
        { type: 'move', command: { from: { type: 'waste' }, to: { type: 'tableau', column: to } } },
      )
    }
    for (let from = 0; from < columns.length; from++) {
      if (from === to) continue
      const column = columns[from]!
      // Moving a whole column to an empty one changes nothing.
      for (let cardIndex = columns[to]!.length === 0 ? 1 : 0; cardIndex < column.length; cardIndex++) {
        if (!accepts(to, column[cardIndex]!)) continue
        add(
          {
            columns: replaceColumns({
              [from]: column.slice(0, cardIndex),
              [to]: [...columns[to]!, ...column.slice(cardIndex)],
            }),
          },
          {
            type: 'move',
            command: { from: { type: 'tableau', column: from, cardIndex }, to: { type: 'tableau', column: to } },
          },
        )
      }
    }
  }

  if (drawn < deck.length) add({ drawn: Math.min(drawn + drawCount, deck.length) }, { type: 'stock' })
  else if (drawn > 0) add({ drawn: 0 }, { type: 'stock' }, MOVE_COST + 1)

  return next
}

function actionsLeadingTo(position: Position): PlannedAction[] {
  const actions: PlannedAction[] = []
  for (let at: Position | null = position; at?.action; at = at.parent) actions.push(at.action)
  return actions.reverse()
}

/**
 * The shortest way to finish a fully revealed board (A* search), or null if
 * there is none or it wasn't found within `maxExpanded` positions. Doesn't
 * consider taking cards back off a foundation.
 */
export function planAutoComplete(
  state: GameState,
  maxExpanded: number = MAX_EXPANDED_POSITIONS,
): PlannedAction[] | null {
  const start: Position = {
    drawCount: drawCountOf(state),
    // The stock is drawn from its end, so reversed it continues the waste.
    deck: [...state.waste, ...[...state.stock].reverse()].map(encode),
    drawn: state.waste.length,
    columns: state.tableau.map((column) => column.map(encode)),
    up: SUITS.map((suit) => state.foundations[suit].length),
    cost: 0,
    estimate: 0,
    parent: null,
    action: null,
  }
  start.estimate = movesStillNeeded(start) * MOVE_COST

  // Open positions by estimated total cost. Estimates never go down along a
  // path, so walking the buckets upward visits the cheapest first.
  const open: Position[][] = []
  const bestCost = new Map<string, number>()
  const push = (position: Position) => {
    const key = keyOf(position)
    if ((bestCost.get(key) ?? Infinity) <= position.cost) return
    bestCost.set(key, position.cost)
    ;(open[position.estimate] ??= []).push(position)
  }
  push(start)

  let expanded = 0
  for (let estimate = 0; estimate < open.length; estimate++) {
    const bucket = open[estimate]
    while (bucket?.length) {
      const position = bucket.pop()!
      if (bestCost.get(keyOf(position))! < position.cost) continue
      if (position.deck.length === 0 && position.columns.every((column) => column.length === 0)) {
        return actionsLeadingTo(position)
      }
      if (++expanded > maxExpanded) return null
      for (const next of nextPositions(position)) {
        next.estimate = Math.max(estimate, next.cost + movesStillNeeded(next) * MOVE_COST)
        push(next)
      }
    }
  }
  return null
}
