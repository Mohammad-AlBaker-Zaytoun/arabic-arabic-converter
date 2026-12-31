# Arabic Converter

Some programs draw text one character after another from the left. They leave Arabic letters apart and put the
words in the wrong order. This page turns Arabic text into a form those programs draw correctly, and turns converted
text back. You type, every letter becomes a printing block that rolls to its right face, and you copy the result.

Current Photoshop, Illustrator, InDesign and After Effects can write Arabic themselves. Switch that on first when you
can: the text stays normal and easy to edit. Do not paste converted text into a program that already handles Arabic.

Live: https://arabic.zaytounsolutions.com

## How it works

1. **Cut** (`src/core/clusters.ts`): the text becomes letters with their marks. Lam and alef become one block.
2. **Join** (`src/core/clusters.ts`, `letters.ts`): each letter gets its alone, start, middle or end shape from the
   ready-made shapes in Unicode (Arabic Presentation Forms).
3. **Order** (`src/core/bidi.ts`): the Unicode Bidirectional Algorithm (UAX #9) decides where each block is seen.
4. **Write**: the blocks are written from the left edge to the right edge, with brackets and quotes turned round.

`src/core/restore.ts` does the way back. `src/core` has no page code; `src/ui` draws the page and never changes text itself.

### Numbers with signs

Browsers show `25%` inside Arabic as `%25`, because that is the strict Unicode order. A designer types a price, a date
or a phone number the way it must look, and Unicode's own locale data writes Arabic percentages with 0-9 as `25%`.
So numbers written with 0-9 stay as typed: `25%`, `-5`, `$25`, `2026-12-30`. Numbers written with ٠-٩ follow the Arabic
order. The strict order is available as `signs: 'unicode'`.

## What it cannot do

- Letters without ready-made shapes, such as Kurdish ڕ ڵ ێ, stay apart. The page names them.
- لا is one character, so a vowel on it cannot say which of the two strokes it belongs to. When text is turned back,
  the vowel goes to the lam, or to the alef when that alef carries a hamza or maddah.
- A long line that wraps inside the other program shows its lines in the wrong order. Cut it here first.
- Turning text back is a guess where numbers, brackets and English follow each other with no Arabic between.
- The font in the other program must contain the ready-made shapes.
- It has not been tried inside an Adobe program.

## Run and test

Node 22.12 or newer.

| Command | What it does |
|---|---|
| `npm install`, `npm run dev` | page on http://127.0.0.1:4394 |
| `npm run build`, `npm run preview` | finished site in `dist/` |
| `npm run typecheck`, `npm run lint` | checks |
| `npm test` | engine tests, with the joining of 32,856 words compared to HarfBuzz |
| `npm run test:conformance` | every line of the two official Unicode bidi test files (downloaded once) |
| `npm run test:page` | the real page in a browser, after a build |
| `npm run unicode:build` | writes `src/core/unicode-tables.ts` again from the official Unicode data |

The Unicode version is set in `scripts/unicode-version.mjs`, now 18.0.0.

## Credits

- Letter shapes and character properties: Unicode Character Database, © Unicode, Inc., `licenses/Unicode-3.0.txt`.
- Fonts: Noto Kufi Arabic and Vazirmatn, SIL Open Font License, `public/licenses/`.
- HarfBuzz (development only) is the reference for the joining tests.
- The first version of this page was based on The Arabic Writer by Omar Muhammad (GPL v3). This version is new code
  written from the Unicode standard and contains none of it.
