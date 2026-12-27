# Source and license

`zen-kaku-gothic-new-cards-700.woff2` holds the 18 characters that the
Simple card design draws, `0` to `9`, `A`, `J`, `Q`, `K` and `♠♥♦♣`, taken
from `ZenKakuGothicNew-Bold.ttf` (version 1.002) in Google Fonts:

https://github.com/google/fonts/tree/main/ofl/zenkakugothicnew

It was made with fontTools 4.51.0. The shapes of the characters are
unchanged:

```bash
pyftsubset ZenKakuGothicNew-Bold.ttf --text='0123456789AJQK♠♥♦♣' \
  --flavor=woff2 --layout-features='' --no-hinting \
  --name-IDs='0,1,2,3,4,5,6,13,14' \
  --output-file=zen-kaku-gothic-new-cards-700.woff2
```

At 2 KB it is small enough for Vite to put it into the stylesheet itself.

The font itself comes from:

https://github.com/googlefonts/zen-kakugothic

## License

SIL Open Font License, Version 1.1. The full text, copied from the same
folder, is in [`OFL.txt`](./OFL.txt). It names no reserved font name, so the
subset may keep the font's name.

> Copyright 2022 The Zen Kaku Gothic Project Authors
> (https://github.com/googlefonts/zen-kakugothic)
