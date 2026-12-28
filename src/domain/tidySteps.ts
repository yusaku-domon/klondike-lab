import { apply, canPutAway, cardsInReach, fits, isWon, type Position, type Step } from './solver'

// The search only cares about winning. The way it finds jumps back and forth
// in the deck, and has moves in it that lead nowhere: nothing to show to
// someone who asks for a good move.

function isAllowed(position: Position, { card, from, to }: Step): boolean {
  const { columns, hidden } = position
  if (from === -1) {
    if (!cardsInReach(position).includes(card)) return false
  } else {
    const at = columns[from]!.indexOf(card)
    if (at < hidden[from]! || at === -1) return false
    if (to === -1 && at !== columns[from]!.length - 1) return false
  }
  if (to === -1) return canPutAway(position, card)
  return to !== from && fits(card, columns[to]!.at(-1))
}

function leadsToWin(start: Position, steps: readonly Step[]): boolean {
  let position = start
  for (const step of steps) {
    if (!isAllowed(position, step)) return false
    position = apply(position, step)
  }
  return isWon(position)
}

/** How many times to click the deck until that card is on top of the waste,
 * which has `waste` cards now. */
function clicksTo({ deck, drawCount }: Position, waste: number, { card, from }: Step): number {
  if (from !== -1) return 0
  const nth = deck.length - deck.indexOf(card) // to turn up, from 1
  const turnsUpAfter = (turned: number) =>
    nth >= turned && ((nth - turned) % drawCount === 0 || nth === deck.length)
  if (turnsUpAfter(waste)) return Math.ceil((nth - waste) / drawCount)
  return Math.ceil((deck.length - waste) / drawCount) + 1 + Math.ceil(nth / drawCount)
}

const without = <T>(list: readonly T[], index: number): T[] => [...list.slice(0, index), ...list.slice(index + 1)]

/** Without that step, or with it and the next one of the same card made into
 * one: there and back again, or by way of another column. Not for a card from
 * the deck, which would only have to be brought up later. */
function shorterWays(steps: readonly Step[], index: number): Step[][] {
  const { card, from } = steps[index]!
  const ways = [without(steps, index)]
  const later = steps.findIndex((step, i) => i > index && step.card === card)
  if (from !== -1 && later !== -1) {
    const { to } = steps[later]!
    const direct = to === from ? [] : [{ card, from, to }]
    ways.push([...without(steps.slice(0, later), index), ...direct, ...steps.slice(later + 1)])
  }
  return ways
}

/**
 * The same way to win without the moves that it doesn't need, and with the
 * others in an order that goes through the deck less often. `waste`: how many
 * cards of the deck are in the waste. Yields now and then, as searchForWin()
 * does.
 */
export function* tidySteps(start: Position, waste: number, steps: readonly Step[]): Generator<undefined, Step[]> {
  let rest = [...steps]
  for (let index = rest.length - 1; index >= 0; index--) {
    rest = shorterWays(rest, index).find((steps) => leadsToWin(start, steps)) ?? rest
    yield
  }

  const tidy: Step[] = []
  let position = start
  while (rest.length > 0) {
    const nearestFirst = rest
      .map((step, index) => ({ step, index }))
      .filter(({ step }) => isAllowed(position, step))
      .map((choice) => ({ ...choice, clicks: clicksTo(position, waste, choice.step) }))
      .sort((a, b) => a.clicks - b.clicks || a.index - b.index)
    for (const { step, index } of nearestFirst) {
      yield
      const next = apply(position, step)
      const others = without(rest, index)
      if (index > 0 && !leadsToWin(next, others)) continue
      if (step.from === -1) waste = position.deck.length - position.deck.indexOf(step.card) - 1
      tidy.push(step)
      position = next
      rest = others
      break
    }
  }
  return tidy
}
