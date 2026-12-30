import type { BaseLevel } from './bidi';
import type { Cluster } from './clusters';
import { type ConvertOptions, analyse, convertParagraph, toParagraphs, visualOrder, withDefaults } from './convert';
import {
  END, LAM, MIDDLE, START, type ShapeSource, TATWEEL, ZWJ, ZWNJ,
  isDecorativeShape, joinsBackward, joinsForward, mirrored, shapesOf, sourceOf,
} from './letters';

/** Whether the text holds ready-made shapes, so it has been through a converter. */
export function isConverted(text: string): boolean {
  for (const char of text) if (sourceOf(char)) return true;
  return false;
}

/** A line of normal Arabic letters with no ready-made shape in it was never converted. */
const isNormalArabic = (line: string) => !isConverted(line) && [...line].some((char) => shapesOf(char) !== undefined);

/**
 * Text copied from a PDF, or typed with the ready-made ﻻ, holds shapes but in the order it was typed.
 * Joined neighbours show which way it runs; without any, normal letters in the line decide.
 */
function isInTypedOrder(line: string): boolean {
  const chars = [...line.replace(/\p{M}/gu, '')];
  let typed = 0;
  let turned = 0;
  chars.forEach((char, i) => {
    const left = sourceOf(char);
    const right = sourceOf(chars[i + 1] ?? '');
    if (!left || !right) return;
    if (reachesForward(left) && reachesBack(right)) typed++;
    if (reachesBack(left) && reachesForward(right)) turned++;
  });
  return typed === turned ? chars.some((char) => shapesOf(char) !== undefined) : typed > turned;
}

const plainLetters = (char: string): string =>
  sourceOf(char)?.letters ?? (isDecorativeShape(char) ? char.normalize('NFKC').trimStart() : char);

/**
 * The output keeps the marks of lam-alef but not which letter they were on.
 * A bare alef carries no vowel, so its marks go to the lam; an alef with hamza gets the last vowel.
 */
function shareLamAlefMarks(marks: string, alef: string): [lam: string, alef: string] {
  if (alef === '\u0627') return [marks, ''];
  const vowels = marks.match(/\u0651?[\u064B-\u0650\u0652]\u0651?|./gsu) ?? [];
  const onAlef = vowels.pop() ?? '';
  return [vowels.join(''), onAlef];
}

const reachesForward = ({ form }: ShapeSource) => form === START || form === MIDDLE;
const reachesBack = ({ form }: ShapeSource) => form === MIDDLE || form === END;

/** The hidden character that must have stood between two neighbours for them to have these shapes. */
function hiddenBetween(left: Cluster | undefined, right: Cluster | undefined): string {
  const from = left && sourceOf(left.base);
  const to = right && sourceOf(right.base);
  const leftReaches = from ? reachesForward(from) : left?.base === TATWEEL;
  const rightReaches = to ? reachesBack(to) : right?.base === TATWEEL;
  if (from && leftReaches && !rightReaches && !(right && isDecorativeShape(right.base))) return ZWJ;
  if (to && rightReaches && !leftReaches && !(left && isDecorativeShape(left.base))) return ZWJ;
  const couldJoin = (from ? joinsForward(from.letters) : left?.base === TATWEEL)
    && (to ? to.letters.startsWith(LAM) || joinsBackward(to.letters) : right?.base === TATWEEL);
  return couldJoin && !leftReaches && !rightReaches ? ZWNJ : '';
}

function lettersOf({ base, marks, level }: Cluster): string {
  const source = sourceOf(base);
  if (!source) {
    if (isDecorativeShape(base)) return base.normalize('NFKC').trimStart() + marks;
    return (level & 1 ? mirrored(base) : base) + marks;
  }
  if (source.letters.length === 1) return source.letters + marks;
  const [lam, alef] = source.letters;
  const [onLam, onAlef] = shareLamAlefMarks(marks, alef);
  return lam + onLam + alef + onAlef;
}

function readBack(line: string, options: ConvertOptions): string {
  const { clusters, baseLevel }: { clusters: Cluster[]; baseLevel: BaseLevel } =
    analyse(line, withDefaults({ direction: options.direction, signs: options.signs }));
  const letters = visualOrder(clusters, baseLevel).map((i) => clusters[i]);
  let text = '';
  letters.forEach((letter, i) => {
    text += hiddenBetween(letters[i - 1], letter) + lettersOf(letter);
  });
  return text + hiddenBetween(letters.at(-1), undefined);
}

/** Reading a line back is tried the way it was most likely written first. */
function restoreLine(line: string, options: ConvertOptions): string {
  if (isNormalArabic(line)) return line;
  if (isInTypedOrder(line)) return [...line].map(plainLetters).join('');
  const first = options.direction ?? 'rtl';
  const attempts: ConvertOptions[] = [first, first === 'rtl' ? 'ltr' as const : 'rtl' as const]
    .flatMap((direction) => [{ direction, signs: options.signs ?? 'together' }, { direction, signs: 'unicode' }]);
  for (const attempt of attempts) {
    const text = readBack(line, attempt);
    if (convertParagraph(text, withDefaults(attempt)).lines[0].output === line) return text;
  }
  return readBack(line, options);
}

/** Converted text back to normal Arabic, line by line. Lines that were not converted stay as they are. */
export const restore = (text: string, options: ConvertOptions = {}): string =>
  toParagraphs(text).map((line) => restoreLine(line, options)).join('\n');
