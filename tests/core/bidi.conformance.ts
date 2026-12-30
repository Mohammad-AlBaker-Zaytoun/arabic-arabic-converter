/**
 * The two official Unicode test files for UAX #9, every line of them.
 *   npm run test:conformance
 */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { DATA_FOLDER } from '../../scripts/unicode-version.mjs';
import { type BaseLevel, reorder, resetTrailingSpaces, resolveLevels } from '../../src/core/bidi';
import { BIDI_CLASS_NAMES, type BidiClassName, Bidi, bidiClassesOf } from '../../src/core/bidi-classes';

const linesOf = (name: string) =>
  readFileSync(new URL(name, DATA_FOLDER), 'utf8').split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));

/** X9 removes these; the files write their level as "x" and leave them out of the order. */
const isRemoved = (type: number) => type === Bidi.BN || (type >= Bidi.LRE && type <= Bidi.PDF);

function resolve(text: string, classes: Uint8Array, base: BaseLevel | 'auto') {
  const { levels, baseLevel } = resolveLevels(text, classes, base);
  resetTrailingSpaces(levels, classes, baseLevel);
  const kept = [...classes.keys()].filter((i) => !isRemoved(classes[i]));
  return { levels, baseLevel, order: reorder(Uint8Array.from(kept, (i) => levels[i])).map((k) => kept[k]) };
}

test('BidiCharacterTest.txt', () => {
  const failures: string[] = [];
  let count = 0;
  for (const line of linesOf('BidiCharacterTest.txt')) {
    const [codes, direction, base, levels, order] = line.split(';');
    const points = codes.split(' ').map((code) => Number.parseInt(code, 16));
    const text = String.fromCodePoint(...points);
    const starts: number[] = [];
    for (let i = 0; i < text.length; i += text.codePointAt(i)! > 0xffff ? 2 : 1) starts.push(i);
    const classes = bidiClassesOf(text);
    const got = resolve(text, classes, direction === '2' ? 'auto' : (Number(direction) as BaseLevel));
    const gotLevels = starts.map((i) => (isRemoved(classes[i]) ? 'x' : got.levels[i])).join(' ');
    const gotOrder = got.order.map((i) => starts.indexOf(i)).join(' ');
    count++;
    if (String(got.baseLevel) !== base || gotLevels !== levels || gotOrder !== order) failures.push(`${line} | ${gotLevels} | ${gotOrder}`);
  }
  console.log(`BidiCharacterTest: ${count - failures.length} of ${count} pass`);
  expect(failures.slice(0, 5)).toEqual([]);
  expect(count).toBeGreaterThan(90_000);
});

test('BidiTest.txt', () => {
  const failures: string[] = [];
  let count = 0;
  let levels = '';
  let order = '';
  const bases: (BaseLevel | 'auto')[] = ['auto', 0, 1];
  for (const line of linesOf('BidiTest.txt')) {
    if (line.startsWith('@Levels:')) levels = line.slice(8).trim();
    else if (line.startsWith('@Reorder:')) order = line.slice(9).trim();
    if (line.startsWith('@')) continue;
    const [names, bitset] = line.split(';');
    const classes = Uint8Array.from(names.trim().split(/\s+/), (name) => BIDI_CLASS_NAMES.indexOf(name as BidiClassName));
    const text = 'a'.repeat(classes.length); // this file is about classes only, it has no brackets
    bases.forEach((base, bit) => {
      if (!(Number.parseInt(bitset, 16) & (1 << bit))) return;
      const got = resolve(text, classes, base);
      const gotLevels = [...got.levels].map((level, i) => (isRemoved(classes[i]) ? 'x' : level)).join(' ');
      const gotOrder = got.order.join(' ');
      count++;
      if (gotLevels !== levels || gotOrder !== order) failures.push(`${line} base ${base}: ${gotLevels}, wanted ${levels}`);
    });
  }
  console.log(`BidiTest: ${count - failures.length} of ${count} pass`);
  expect(failures.slice(0, 5)).toEqual([]);
  expect(count).toBeGreaterThan(700_000);
});
