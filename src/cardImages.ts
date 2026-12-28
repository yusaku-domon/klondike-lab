import { RANKS, SUITS, type Card } from './domain/cards'
import type { CardDesign } from './persistence/settingsStorage'

/** The designs whose faces are image files; the others are plain text and CSS. */
export type ImageDeck = Extract<CardDesign, 'saulspatz'>

/**
 * Must match the runtimeCaching cacheName in vite.config.ts: images stored
 * here are what the service worker serves offline. They never expire, so
 * change the name in both places if the artwork itself ever changes.
 */
export const CARD_IMAGE_CACHE = 'saulspatz-cards'

// One file per face, under public/cards/<deck>/ so Vite copies them verbatim
// into the build output. The backs are part of the styles: see PlayingCard.vue.
const imageUrl = (deck: ImageDeck, name: string) => `${import.meta.env.BASE_URL}cards/${deck}/${name}.svg`

export function cardImageUrl(deck: ImageDeck, card: Card): string {
  return imageUrl(deck, `${card.suit}-${card.rank}`)
}

export function cardImageUrls(deck: ImageDeck): string[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => imageUrl(deck, `${suit}-${rank}`)))
}

/**
 * Downloads whatever part of the deck isn't stored yet, so that a card seen
 * for the first time offline can still be drawn. Written from the page
 * rather than left to the service worker, which only stores what it happens
 * to serve and doesn't serve the very first visit at all.
 *
 * Returns whether the whole deck is stored now. Never throws: without it
 * the game still works, only not with every image offline.
 */
export async function storeCardImages(deck: ImageDeck): Promise<boolean> {
  if (typeof caches === 'undefined') return false
  try {
    const cache = await caches.open(CARD_IMAGE_CACHE)
    const stored = new Set((await cache.keys()).map((request) => new URL(request.url).pathname))
    const missing = cardImageUrls(deck).filter((url) => !stored.has(url))
    // One at a time rather than addAll(), which keeps nothing if one fails.
    const results = await Promise.allSettled(missing.map((url) => cache.add(url)))
    return results.every((result) => result.status === 'fulfilled')
  } catch {
    return false
  }
}
