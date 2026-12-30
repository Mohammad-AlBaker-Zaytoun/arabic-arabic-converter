import { BIDI_CLASS_RUNS } from './unicode-tables';
import { readRuns } from './property-runs';

/** Bidi_Class numbers, in the order scripts/build-unicode-tables.mjs writes them. */
export const Bidi = {
  L: 0, R: 1, AL: 2, EN: 3, ES: 4, ET: 5, AN: 6, CS: 7, NSM: 8, BN: 9, B: 10, S: 11, WS: 12, ON: 13,
  LRE: 14, LRO: 15, RLE: 16, RLO: 17, PDF: 18, LRI: 19, RLI: 20, FSI: 21, PDI: 22,
} as const;

export type BidiClassName = keyof typeof Bidi;
export const BIDI_CLASS_NAMES = Object.keys(Bidi) as readonly BidiClassName[];

const bidiProperty = readRuns(BIDI_CLASS_RUNS);

export const bidiClassOf = (codePoint: number): number => bidiProperty(codePoint) - 65;

/**
 * The class of every UTF-16 unit. The second half of a pair counts as BN,
 * which the algorithm skips, so positions stay the same as in the string.
 */
export function bidiClassesOf(text: string): Uint8Array {
  const classes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const codePoint = text.codePointAt(i)!;
    classes[i] = bidiClassOf(codePoint);
    if (codePoint > 0xffff) classes[++i] = Bidi.BN;
  }
  return classes;
}
