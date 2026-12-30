/**
 * A font in memory with no pictures, only joining rules: glyph numbers are code points, and the OpenType features
 * isol, init, medi, fina and rlig swap a letter for its ready-made shape. Which feature a letter gets is
 * HarfBuzz's decision, so its knowledge of joining can be compared with ours.
 */
import { ALONE, END, type Form, MIDDLE, START } from '../../src/core';
import { LETTER_SHAPES } from '../../src/core/unicode-tables';

const u16 = (...values: number[]) => values.flatMap((v) => [(v >> 8) & 255, v & 255]);
const u32 = (value: number) => u16(value >>> 16, value & 0xffff);
const tag = (name: string) => [...name].map((c) => c.charCodeAt(0));

/** A head, then blocks; the head is given the offset of every block. */
function withOffsets(blocks: number[][], headSize: number, head: (offsets: number[]) => number[]): number[] {
  const offsets: number[] = [];
  let at = headSize;
  for (const block of blocks) {
    offsets.push(at);
    at += block.length;
  }
  return [...head(offsets), ...blocks.flat()];
}

const coverage = (glyphs: number[]) => u16(1, glyphs.length, ...glyphs);
const IGNORE_MARKS = 8;
const lookup = (type: number, flag: number, subtable: number[]) => [...u16(type, flag, 1, 8), ...subtable];

function singleSwap(form: Form): number[] {
  const swaps = Object.entries(LETTER_SHAPES)
    .filter(([letters, shapes]) => letters.length === 1 && shapes[form])
    .map(([letter, shapes]) => [letter.charCodeAt(0), shapes[form]])
    .sort((a, b) => a[0] - b[0]);
  const head = u16(2, 6 + swaps.length * 2, swaps.length, ...swaps.map(([, shape]) => shape));
  return lookup(1, 0, [...head, ...coverage(swaps.map(([letter]) => letter))]);
}

function lamAlef(): number[] {
  const lam = LETTER_SHAPES['ل'];
  const ligatures = Object.entries(LETTER_SHAPES).filter(([letters]) => letters.length === 2);
  const lams = [[lam[START], ALONE], [lam[MIDDLE], END]] as const;
  const sets = lams.map(([, form]) =>
    withOffsets(ligatures.map(([letters, shapes]) => u16(shapes[form], 2, LETTER_SHAPES[letters[1]][END])), 2 + ligatures.length * 2,
      (offsets) => u16(ligatures.length, ...offsets)));
  const covered = coverage(lams.map(([glyph]) => glyph));
  return lookup(4, IGNORE_MARKS, withOffsets([covered, ...sets], 10, ([first, ...rest]) => u16(1, first, sets.length, ...rest)));
}

function substitutions(): number[] {
  const features: [string, number[]][] = [
    ['fina', singleSwap(END)], ['init', singleSwap(START)], ['isol', singleSwap(ALONE)], ['medi', singleSwap(MIDDLE)], ['rlig', lamAlef()],
  ];
  const all = features.map((_, i) => i);
  const script = [...u16(4, 0), ...u16(0, 0xffff, all.length, ...all)];
  const scripts = [...u16(1), ...tag('arab'), ...u16(8), ...script];
  const featureList = withOffsets(all.map((i) => u16(0, 1, i)), 2 + features.length * 6,
    (offsets) => [...u16(features.length), ...features.flatMap(([name], i) => [...tag(name), ...u16(offsets[i])])]);
  const lookups = withOffsets(features.map(([, bytes]) => bytes), 2 + features.length * 2, (offsets) => u16(features.length, ...offsets));
  return withOffsets([scripts, featureList, lookups], 10, (offsets) => u16(1, 0, ...offsets));
}

export function pretendFont(): ArrayBuffer {
  const tables: [string, number[]][] = [['GSUB', substitutions()], ['maxp', [...u32(0x5000), ...u16(0xffff)]]];
  while (tables[0][1].length % 4) tables[0][1].push(0);
  const file = withOffsets(tables.map(([, bytes]) => bytes), 12 + tables.length * 16, (offsets) => [
    ...u32(0x10000), ...u16(tables.length, 32, 1, 0),
    ...tables.flatMap(([name, bytes], i) => [...tag(name), ...u32(0), ...u32(offsets[i]), ...u32(bytes.length)]),
  ]);
  return Uint8Array.from(file).buffer;
}
