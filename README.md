# Klondike Lab

An offline-first Klondike Solitaire PWA built with Vue 3 and TypeScript.

**Play it here: https://yusaku-domon.github.io/klondike-lab/**

Install it from the browser and it keeps working with no connection at all.

## Features

- Classic Klondike rules, playable by click/tap or drag-and-drop
- Hint — shows a next move that leads to a win; when none is found, how many moves to undo to get back to one. It costs no points, and can be turned off
- Undo, pause/resume (it also pauses by itself when you leave the game or open Settings and the like), and auto-complete once the board is fully revealed
- Optional move navigation highlighting legal destinations for the current selection
- One-Tap Move — a card with only one place to go moves there at the first tap; off until you turn it on
- Daily Deal — a new deal every day, the same for everyone and always winnable, with a streak for the days in a row you clear it; a calendar shows the days you cleared, lets you play the ones you missed, and puts a trophy on a month with every day cleared; works offline
- Winnable Deals — New Game only deals what is known to be winnable, from a list of about 16,000 deals checked in advance; turn it off in Settings for any deal at all
- Draw 3 Cards — for a harder game, turn over three cards at a time; it has winnable deals, scoring, and statistics of its own. Off until you turn it on in Settings
- Seed-based games — start a specific deal and see your last 5 results (win/lose)
- Restart — play the same deal again from the beginning, without counting it as a loss
- Statistics — win rate, streaks, best time, high score, and fewest moves, kept on your device; a new record is marked when you win, and each result opens its last 10 games or your 10 best
- How to Play — the rules, controls, and scoring, explained inside the app in English and Japanese
- Practice — new to Klondike? Learn the five basic moves by making them yourself, on a board of its own; offered on the first visit, and always there in How to Play
- About — what the game keeps on your device (nothing leaves it), and the licenses of the fonts, cards, sounds and libraries it uses, in English and Japanese
- Deck on the left or the right, whichever hand you play with
- Switchable card designs (Simple, Classic, Saul Spatz), with four backs to choose from for Simple and Classic and three for Saul Spatz, all previewed in Settings
- Five backgrounds to choose from
- Keyboard shortcuts for undo, redo, the deck, pause, hints, and auto-complete, listed in How to Play; they can be turned off
- Optional sound effects with their own volume, off until you turn them on
- Installable, fully offline via a PWA service worker; progress is saved locally between sessions

## Tech stack

Vue 3 (`<script setup>`) + TypeScript (strict) + Vite + Pinia + vite-plugin-pwa, tested with Vitest.
The same code also builds an iPhone and iPad app with Capacitor; it is a
prototype and not in the App Store.

## Development

```bash
npm install
npm run dev        # start the dev server
npm run typecheck  # vue-tsc --noEmit
npm test           # run the test suite
npm run build      # production build
npm run preview    # serve the production build locally
npm run build:app  # build the web part of the iPhone and iPad app
npm run ios        # build it and open the app in Xcode (needs a Mac with Xcode)
npm run daily-deals  # find the daily deals again, after a change of the shuffle or the rules
npm run winnable-deals  # the same for the deals of New Game (about 40 minutes; add "-- 3" for Draw 3)
```

## Credits

Third-party assets (font, card deck, sounds) are documented in
[`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) and in `SOURCE.md` files
alongside the assets themselves under `public/` and `src/assets/`.

## License

Copyright (c) 2026 Yusaku Domon. All rights reserved. The source code is
public for viewing only and is not open source; see [`LICENSE`](./LICENSE).
The third-party assets above keep their own licenses.
