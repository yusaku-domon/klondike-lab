import { SUITS, type Card } from './cards'
import { drawCountOf, type DrawCount, type GameState } from './deal'
import { applyMove, clickStock, type MoveCommand } from './moves'

// Looks for a way to win. For the hints in the game, and for the scripts that
// make the lists of winnable deals: another order of the moves here is another
// daily deal for every day (see scripts/findDailyDeals.ts).

/** A card is suit * 13 + rank - 1; clubs, diamonds, hearts, spades. */
type CardNumber = number
const rankOf = (card: CardNumber) => card % 13
const suitOf = (card: CardNumber) => (card / 13) | 0
const isRed = (card: CardNumber) => suitOf(card) === 1 || suitOf(card) === 2

/** `from`: a column, or -1 for the deck. `to`: a column, or -1 for the
 * foundation of the card's suit. */
export interface Step {
  card: CardNumber
  from: number
  to: number
}

/**
 * The waste can be turned back over without limit. So one card at a time,
 * every card in the deck can be brought to the top whenever it is needed; of
 * three at a time, only some (see cardsInReach).
 */
export interface Position {
  drawCount: DrawCount
  /** The stock from its bottom up, then the waste from its top down: the
   * reverse of the order in which the cards turn up. */
  deck: CardNumber[]
  /** How many cards of the deck are in the waste. Always 0 when that makes no
   * difference to what is in reach, which leaves far fewer positions. */
  turned: number
  columns: CardNumber[][]
  /** How many cards of each column are still face down. */
  hidden: number[]
  /** How many cards lie on each foundation. */
  done: number[]
}

export function keyOf({ turned, columns, hidden, done }: Position): string {
  // Not the deck: it is whatever the rest doesn't have, in the same order.
  const parts = columns.map((column, i) => String.fromCharCode(65 + hidden[i]!, ...column.map((card) => 200 + card)))
  return parts.sort().join() + done.join() + (turned && `,${turned}`)
}

export const fits = (card: CardNumber, on: CardNumber | undefined) =>
  on === undefined ? rankOf(card) === 12 : rankOf(on) === rankOf(card) + 1 && isRed(on) !== isRed(card)

/** Whether the card is the next one of its foundation. */
export const canPutAway = ({ done }: Position, card: CardNumber) => done[suitOf(card)] === rankOf(card)

export const isWon = ({ done }: Position) => done.every((count) => count === 13)

/** Nothing that is still out could ever need this card to lie on. */
function isSafeToPutAway(card: CardNumber, done: number[]): boolean {
  const others = isRed(card) ? [done[0]!, done[3]!] : [done[1]!, done[2]!]
  return rankOf(card) <= Math.min(...others) + 1
}

/** The cards that can come to the top of the waste without playing another. */
export function cardsInReach({ drawCount, deck, turned }: Position): CardNumber[] {
  if (drawCount === 1) return deck
  return deck.filter((_, index) => {
    const nth = deck.length - index // to turn up, from 1
    const endsTurn = (after: number) => nth > after && (nth - after) % drawCount === 0
    return nth === turned || nth === deck.length || endsTurn(turned) || endsTurn(0)
  })
}

export function apply(position: Position, { card, from, to }: Step): Position {
  const columns = [...position.columns]
  let { deck, turned, hidden, done } = position
  let moving = [card]
  if (from === -1) {
    turned = deck.length - 1 - deck.indexOf(card)
    deck = deck.filter((other) => other !== card)
    if (turned % position.drawCount === 0 || turned === deck.length) turned = 0
  } else {
    const column = columns[from]!
    const at = column.indexOf(card)
    moving = column.slice(at)
    columns[from] = column.slice(0, at)
    if (at > 0 && at === hidden[from]) hidden = hidden.map((count, i) => (i === from ? count - 1 : count))
  }
  if (to === -1) done = done.map((count, suit) => (suit === suitOf(card) ? count + 1 : count))
  else columns[to] = [...columns[to]!, ...moving]
  return { ...position, deck, turned, columns, hidden, done }
}

/** The moves worth trying, the most promising first. */
function stepsFrom(position: Position): Step[] {
  const { drawCount, columns, hidden, done } = position
  const deck = cardsInReach(position)
  const found: [number, Step][] = []

  for (const [from, column] of columns.entries()) {
    const card = column.at(-1)
    if (card === undefined || !canPutAway(position, card)) continue
    const step = { card, from, to: -1 }
    if (isSafeToPutAway(card, done)) return [step]
    found.push([column.length - 1 === hidden[from] && column.length > 1 ? 90 : 50, step])
  }
  for (const card of deck) {
    if (!canPutAway(position, card)) continue
    const step = { card, from: -1, to: -1 }
    // Three at a time, taking a card changes which others are in reach.
    if (isSafeToPutAway(card, done) && drawCount === 1) return [step]
    found.push([55, step])
  }

  const firstEmpty = columns.findIndex((column) => column.length === 0)
  const targets = columns.map((_, i) => i).filter((i) => columns[i]!.length > 0 || i === firstEmpty)
  for (const [from, column] of columns.entries()) {
    for (let at = hidden[from]!; at < column.length; at++) {
      const card = column[at]!
      const isWholeRun = at === hidden[from]
      if (isWholeRun && at === 0 && rankOf(card) === 12) continue // to another empty column
      for (const to of targets) {
        if (to === from || !fits(card, columns[to]!.at(-1))) continue
        if (isWholeRun) found.push([at > 0 ? 80 + at : 30, { card, from, to }])
        // Splitting a run only helps to free the card above it.
        else if (canPutAway(position, column[at - 1]!)) found.push([40, { card, from, to }])
      }
    }
  }
  for (const card of deck) {
    for (const to of targets) {
      if (fits(card, columns[to]!.at(-1))) found.push([rankOf(card) === 12 ? 60 : 20 + rankOf(card), { card, from: -1, to }])
    }
  }
  return found.sort((a, b) => b[0] - a[0]).map(([, step]) => step)
}

const POSITIONS_PER_YIELD = 100

/**
 * A way to win from there; null if there is none, or none was found among
 * that many positions. Yields now and then, for whoever has something else to
 * do in between.
 */
export function* searchForWin(start: Position, maxPositions: number): Generator<undefined, Step[] | null> {
  const seen = new Set([keyOf(start)])
  const path: { position: Position; steps: Step[]; next: number }[] = [
    { position: start, steps: stepsFrom(start), next: 0 },
  ]
  while (path.length > 0 && seen.size < maxPositions) {
    const here = path.at(-1)!
    const step = here.steps[here.next++]
    if (!step) {
      path.pop()
      continue
    }
    const position = apply(here.position, step)
    const key = keyOf(position)
    if (seen.has(key)) continue
    seen.add(key)
    if (seen.size % POSITIONS_PER_YIELD === 0) yield
    path.push({ position, steps: [], next: 0 })
    if (isWon(position)) return path.slice(0, -1).map(({ steps, next }) => steps[next - 1]!)
    path.at(-1)!.steps = stepsFrom(position)
  }
  return null
}

const numberOf = (card: Card): CardNumber => SUITS.indexOf(card.suit) * 13 + card.rank - 1

/** The board as it lies, at any point of a game. */
export function positionOf(state: GameState): Position {
  const { stock, waste, tableau, foundations } = state
  const drawCount = drawCountOf(state)
  const makesNoDifference = waste.length % drawCount === 0 || stock.length === 0
  return {
    drawCount,
    deck: [...stock, ...[...waste].reverse()].map(numberOf),
    turned: makesNoDifference ? 0 : waste.length,
    columns: tableau.map((column) => column.map(numberOf)),
    hidden: tableau.map((column) => column.filter((card) => !card.faceUp).length),
    done: SUITS.map((suit) => foundations[suit].length),
  }
}

/** What to do in the game for this step; null while its card still has to be
 * brought up by clicking the deck. */
export function moveFor(state: GameState, { card, from, to }: Step): MoveCommand | null {
  let source: MoveCommand['from'] = { type: 'waste' }
  if (from === -1) {
    const top = state.waste.at(-1)
    if (!top || numberOf(top) !== card) return null
  } else {
    const cardIndex = state.tableau[from]!.findIndex((other) => numberOf(other) === card)
    source = { type: 'tableau', column: from, cardIndex }
  }
  return {
    from: source,
    to: to === -1 ? { type: 'foundation', suit: SUITS[suitOf(card)]! } : { type: 'tableau', column: to },
  }
}

/** Twice through the longest deck. */
const MAX_DECK_CLICKS = 50

/** Plays the steps with the rules of the game itself. `onTheWay` is told of
 * every state before the last, and the step it leads to. */
export function play(
  start: GameState,
  steps: readonly Step[],
  onTheWay?: (state: GameState, step: Step) => void,
): GameState {
  let state = start
  for (const step of steps) {
    for (let command: MoveCommand | null = null, clicks = 0; !command; clicks++) {
      onTheWay?.(state, step)
      command = moveFor(state, step)
      const next = command ? applyMove(state, command) : clickStock(state)
      if (next === state || clicks > MAX_DECK_CLICKS) {
        throw new Error(`The solver made a move that the game doesn't allow (seed ${start.seed})`)
      }
      state = next
    }
  }
  return state
}
