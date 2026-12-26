import { describe, expect, it } from 'vitest'
import { createCard, type Card, type Rank, type Suit } from './cards'
import { createStandardDeck } from './deck'
import { createInitialGameState } from './deal'
import { hasValidPiles, isCompleteUniqueDeck } from './invariants'
import { emptyState } from '../testFixtures'

describe('isCompleteUniqueDeck', () => {
  it('accepts a full standard deck', () => {
    expect(isCompleteUniqueDeck(createStandardDeck())).toBe(true)
  })

  it('rejects a deck missing a card', () => {
    const deck = createStandardDeck().slice(1)
    expect(isCompleteUniqueDeck(deck)).toBe(false)
  })

  it('rejects a deck with a duplicated card', () => {
    const deck = createStandardDeck()
    deck[1] = createCard(deck[0]!.suit, deck[0]!.rank)
    expect(isCompleteUniqueDeck(deck)).toBe(false)
  })

  it('rejects a deck with an extra, unrelated card', () => {
    const deck = [...createStandardDeck(), createCard('hearts', 1)]
    expect(isCompleteUniqueDeck(deck)).toBe(false)
  })
})

describe('hasValidPiles', () => {
  const up = (suit: Suit, rank: Rank) => createCard(suit, rank, true)
  const down = (suit: Suit, rank: Rank) => createCard(suit, rank, false)
  const withColumn = (column: Card[]) => emptyState({ tableau: [column, [], [], [], [], [], []] })

  it('accepts a fresh deal and an empty board', () => {
    expect(hasValidPiles(createInitialGameState(7))).toBe(true)
    expect(hasValidPiles(emptyState())).toBe(true)
  })

  it('requires the stock face down and the waste face up', () => {
    expect(hasValidPiles(emptyState({ stock: [up('clubs', 1)] }))).toBe(false)
    expect(hasValidPiles(emptyState({ waste: [down('clubs', 1)] }))).toBe(false)
  })

  it('requires each foundation to run up from the ace in its own suit, face up', () => {
    const withClubs = (clubs: Card[]) =>
      emptyState({ foundations: { clubs, diamonds: [], hearts: [], spades: [] } })

    expect(hasValidPiles(withClubs([up('clubs', 1), up('clubs', 2)]))).toBe(true)
    expect(hasValidPiles(withClubs([up('clubs', 2), up('clubs', 1)]))).toBe(false)
    expect(hasValidPiles(withClubs([up('clubs', 2)]))).toBe(false)
    expect(hasValidPiles(withClubs([up('spades', 1)]))).toBe(false)
    expect(hasValidPiles(withClubs([down('clubs', 1)]))).toBe(false)
  })

  it('requires a tableau column to be face-down cards followed by a valid face-up run', () => {
    expect(hasValidPiles(withColumn([down('clubs', 3), up('hearts', 9), up('spades', 8)]))).toBe(true)
    // Top card face down: nothing in the column could ever be played.
    expect(hasValidPiles(withColumn([up('hearts', 9), down('spades', 8)]))).toBe(false)
    expect(hasValidPiles(withColumn([down('hearts', 9)]))).toBe(false)
    // Face-down card buried between face-up ones.
    expect(hasValidPiles(withColumn([up('hearts', 9), down('clubs', 3), up('spades', 8)]))).toBe(false)
    // Same color, and not descending.
    expect(hasValidPiles(withColumn([up('hearts', 9), up('diamonds', 8)]))).toBe(false)
    expect(hasValidPiles(withColumn([up('hearts', 9), up('spades', 7)]))).toBe(false)
  })
})
