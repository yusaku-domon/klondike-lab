# Source and license

These 52 SVG files, the card faces, are vendored from the
`Decks/Vertical2/svgs/` folder of:

https://github.com/saulspatz/SVGCards

Card files were renamed from the upstream `{suit}{rank}.svg` naming
(e.g. `heart6.svg`, `spadeQueen.svg`) to this project's `{suit}-{rank}.svg`
convention (e.g. `hearts-6.svg`, `spades-12.svg`) and made smaller with
SVGO, which left their look unchanged.

The upstream backs are not used, because their origin can't be traced to a
particular work. The ones in `src/assets/card-backs/` were drawn for this
project.

## License

Public domain. From the upstream README:

> [Saul Spatz](https://github.com/saulspatz) created these scripts and
> graphics. Everything in this repository has been placed by the author
> in the public domain. You can copy, modify, distribute, fold, spindle,
> and mutilate the work, even for commercial purposes, all without
> asking permission.

The README also documents the provenance of the individual art assets
Saul Spatz built on: the face-card illustrations come from a playing
card set by Byron Knoll (Wikimedia Commons), the card backs from
openclipart.org (unused by this project), and the jokers by Brian Kroll
(also Wikimedia Commons and unused) — all stated by the original README
to be public domain.
