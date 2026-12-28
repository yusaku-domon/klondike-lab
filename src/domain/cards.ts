export type Suit = 'clubs' | 'diamonds' | 'hearts' | 'spades'

export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13

export type CardColor = 'red' | 'black'

export interface Card {
  id: string
  suit: Suit
  rank: Rank
  faceUp: boolean
}

export const SUITS: readonly Suit[] = ['clubs', 'diamonds', 'hearts', 'spades']

export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]

// Shared by every component that names a suit (PlayingCard, FoundationPile),
// so the label for a given suit can't drift between them.
export const SUIT_NAMES: Record<Suit, string> = {
  clubs: 'Clubs',
  diamonds: 'Diamonds',
  hearts: 'Hearts',
  spades: 'Spades',
}

const RANK_LABELS: Partial<Record<Rank, string>> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }

export const rankLabel = (rank: Rank): string => RANK_LABELS[rank] ?? String(rank)

export const cardName = ({ rank, suit }: Pick<Card, 'rank' | 'suit'>): string =>
  `${rankLabel(rank)} of ${SUIT_NAMES[suit]}`

export function getCardColor(suit: Suit): CardColor {
  return suit === 'diamonds' || suit === 'hearts' ? 'red' : 'black'
}

export function createCardId(suit: Suit, rank: Rank): string {
  return `${suit}-${rank}`
}

export function createCard(suit: Suit, rank: Rank, faceUp = false): Card {
  return {
    id: createCardId(suit, rank),
    suit,
    rank,
    faceUp,
  }
}
