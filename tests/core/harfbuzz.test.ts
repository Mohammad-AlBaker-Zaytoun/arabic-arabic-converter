/**
 * Joining compared with HarfBuzz, the engine browsers and Android use to shape Arabic. Development only.
 *
 * HarfBuzz decides from its own tables which letters join; the pretend font only turns that decision into a shape
 * whose number we can read. The list of shapes itself is ours, so this test is about joining, not about that list.
 */
import * as hb from 'harfbuzzjs';
import { expect, test } from 'vitest';
import { convert } from '../../src/core';
import { LETTER_SHAPES } from '../../src/core/unicode-tables';
import { pretendFont } from './pretend-font';

const font = new hb.Font(new hb.Face(new hb.Blob(pretendFont())));
const functions = new hb.FontFuncs();
functions.setNominalGlyphFunc((_font, codePoint) => codePoint);
functions.setGlyphHAdvanceFunc(() => 1000);
font.setFuncs(functions);

const HIDDEN = new Set([0x200c, 0x200d, 0x20, 0]);
/** Hamza never joins, so HarfBuzz leaves it as typed; we write its only shape. Both look the same. */
const HAMZA = 0x0621;
const HAMZA_ALONE = 0xfe80;

function harfbuzzShapes(word: string): number[] {
  const buffer = new hb.Buffer();
  buffer.addText(word);
  buffer.setDirection(hb.Direction.RTL);
  buffer.setScript('Arab');
  buffer.setLanguage('ar');
  hb.shape(font, buffer);
  return buffer.getGlyphInfos().map(({ codepoint }) => (codepoint === HAMZA ? HAMZA_ALONE : codepoint)).filter((code) => !HIDDEN.has(code));
}
/** Our clusters from the left, marks left out: HarfBuzz orders marks for its own drawing. */
const ourShapes = (word: string) => [...convert(word).output].filter((c) => !/\p{M}|[ \u200C\u200D]/u.test(c)).map((c) => c.codePointAt(0)!);
const theirShapes = (word: string) => harfbuzzShapes(word).filter((code) => !/\p{M}/u.test(String.fromCodePoint(code)));

// ں and ٷ have fewer ready-made shapes than Unicode gives them joins, so there is nothing to compare.
const letters = Object.keys(LETTER_SHAPES).filter((l) => l.length === 1 && !'ںٷ'.includes(l));

test('every letter next to every letter, with nothing, a vowel, a joiner or a non-joiner between', () => {
  const wrong: string[] = [];
  let count = 0;
  for (const a of letters) for (const b of letters) for (const between of ['', '\u064E', '\u0651\u0670', '\u200C', '\u200D', '\u0640']) {
    const word = `ب${a}${between}${b}ب`;
    count++;
    if (ourShapes(word).join() !== theirShapes(word).join()) wrong.push(`${word}: ${ourShapes(word).map((c) => c.toString(16)).join(' ')} | ${theirShapes(word).map((c) => c.toString(16)).join(' ')}`);
  }
  console.log(`HarfBuzz ${hb.versionString()}: ${count - wrong.length} of ${count} words get the same shapes`);
  expect(wrong.slice(0, 8)).toEqual([]);
});
