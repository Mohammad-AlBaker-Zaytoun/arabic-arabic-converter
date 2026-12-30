import { readRuns } from './property-runs';
import { JOINING_TYPE_RUNS, LETTER_SHAPES, MIRROR_PAIRS } from './unicode-tables';

export const ZWNJ = '\u200C';
export const ZWJ = '\u200D';
export const TATWEEL = '\u0640';
export const LAM = '\u0644';

/** Position of a shape in the [alone, start, middle, end] list. */
export const ALONE = 0;
export const START = 1;
export const MIDDLE = 2;
export const END = 3;
export type Form = typeof ALONE | typeof START | typeof MIDDLE | typeof END;

/** Code points of the four shapes, 0 where Unicode has none. */
export type Shapes = readonly [alone: number, start: number, middle: number, end: number];

const SHAPES = new Map<string, Shapes>(Object.entries(LETTER_SHAPES));

/** The ready-made shapes of a letter, or of lam followed by an alef. */
export const shapesOf = (letters: string): Shapes | undefined => SHAPES.get(letters);

/** The four alefs that melt into one block with a lam before them. */
export const isAlefOfLamAlef = (letter: string): boolean => SHAPES.has(LAM + letter);

const joiningType = readRuns(JOINING_TYPE_RUNS);
const ARABIC_LETTER = /^(?=\p{Script=Arabic})\p{Lo}/u;

/** How a letter behaves. `reaches...` counts only the shapes that exist, `should...` is what Unicode asks for. */
export interface LetterTraits {
  readonly shapes: Shapes | undefined;
  readonly arabic: boolean;
  readonly reachesForward: boolean;
  readonly reachesBack: boolean;
  readonly shouldReachForward: boolean;
  readonly shouldReachBack: boolean;
}

function describe(letters: string): LetterTraits {
  const shapes = SHAPES.get(letters);
  const isTatweel = letters === TATWEEL;
  const isLamAlef = letters.length === 2 && !!shapes;
  const type = String.fromCharCode(joiningType(letters.codePointAt(0) ?? 0));
  return {
    shapes,
    arabic: ARABIC_LETTER.test(letters),
    reachesForward: isTatweel || !!shapes?.[START],
    reachesBack: isTatweel || !!shapes?.[END],
    shouldReachForward: !isLamAlef && 'DLC'.includes(type),
    shouldReachBack: 'DRC'.includes(type),
  };
}

const known = new Map<string, LetterTraits>();
/** Emoji and other rare characters are described again each time, so the memory stays small. */
const MOST_KNOWN = 2000;

export function traitsOf(letters: string): LetterTraits {
  let traits = known.get(letters);
  if (!traits) {
    traits = describe(letters);
    if (known.size < MOST_KNOWN) known.set(letters, traits);
  }
  return traits;
}

/** Whether the letter can reach out to the one after it, with the shapes that exist. */
export const joinsForward = (letters: string): boolean => traitsOf(letters).reachesForward;
/** Whether the letter can take a join from the one before it. */
export const joinsBackward = (letters: string): boolean => traitsOf(letters).reachesBack;

const MIRRORED = new Map<string, string>();
const mirrorPairs = [...MIRROR_PAIRS]; // by whole characters: a few pairs are beyond U+FFFF
for (let i = 0; i < mirrorPairs.length; i += 2) MIRRORED.set(mirrorPairs[i], mirrorPairs[i + 1]);
/** The mark facing the other way, or the same text when it has no mirror picture. */
export const mirrored = (text: string): string => MIRRORED.get(text) ?? text;

export interface ShapeSource { readonly letters: string; readonly form: Form }
const SOURCES = new Map<string, ShapeSource>();
for (const [letters, shapes] of SHAPES) {
  shapes.forEach((codePoint, form) => {
    if (codePoint) SOURCES.set(String.fromCodePoint(codePoint), { letters, form: form as Form });
  });
}
/** The normal letters behind a ready-made shape. */
export const sourceOf = (shape: string): ShapeSource | undefined => SOURCES.get(shape);

/** Two-letter shapes and vowel signs with their own carrier. Other converters may write them; this one does not. */
export const isDecorativeShape = (char: string): boolean => /^[\uFC00-\uFD3D\uFD50-\uFDC7\uFE70-\uFE7F]$/.test(char);
