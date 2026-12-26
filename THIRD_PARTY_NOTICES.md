# Third-Party Notices

This project vendors the following third-party assets.

## Press Start 2P (font)

- Asset: `src/assets/fonts/press-start-2p/PressStart2P-Regular.ttf`
- Author: The Press Start 2P Project Authors (cody@zone38.net)
- Source: Google Fonts
- URL: https://github.com/google/fonts/tree/main/ofl/pressstart2p
- License: SIL Open Font License, Version 1.1 (https://openfontlicense.org)
- Modification: None

See [`SOURCE.md`](./src/assets/fonts/press-start-2p/SOURCE.md) for the
copyright notice.

## SVGCards (Saul Spatz card design)

- Asset: `public/cards/saulspatz/*.svg` (52 card faces and a back)
- Author: Saul Spatz; face-card illustrations by Byron Knoll, card back
  from openclipart.org
- Source: `Decks/Vertical2/svgs/` in the SVGCards repository
- URL: https://github.com/saulspatz/SVGCards
- License: Public domain
- Modification: Files renamed only

See [`SOURCE.md`](./public/cards/saulspatz/SOURCE.md) for the author's
statement and the origin of the individual illustrations.

## Felt Backgrounds (green) (game board background texture)

- Asset: Felt Backgrounds (green)
- Author: jbp4444
- Source: OpenGameArt
- URL: https://opengameart.org/content/felt-backgrounds
- License: Creative Commons CC0 1.0 Universal
- Modification: Recolored to #0E7A44 and compressed for use as the game-board background

Only the green image (`felt_green.jpg`) from the official `felt.tar.gz`
download was used; it was recolored (base tone `#0E7A44`, with the
original's uneven lighting/blotches flattened while keeping its fine
felt-fiber grain) and re-exported as `src/assets/textures/board-felt.webp`.
The brown/grey/pink variants and the original archive are not included in
this repository.
