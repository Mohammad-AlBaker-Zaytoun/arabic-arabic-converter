import { BIDI_CLASS_NAMES, type BidiClassName, Bidi } from './bidi-classes';
import {
  ALONE, END, type Form, LAM, type LetterTraits, MIDDLE, START, TATWEEL, ZWJ, ZWNJ,
  isAlefOfLamAlef, mirrored, shapesOf, traitsOf,
} from './letters';

/** One letter with its marks: one block on the page. Lam + alef is one block of two letters. */
export interface Cluster {
  /** The letter without its marks. Two letters for lam-alef. */
  readonly base: string;
  /** Tashkeel and other marks that will be drawn, in the order they were typed. */
  readonly marks: string;
  /** Of `marks`, those typed on the lam and on the alef. Empty for other letters. */
  readonly lamMarks: string;
  readonly alefMarks: string;
  /** Exactly what was typed, with hidden characters. All `src` of a paragraph joined give the paragraph. */
  readonly src: string;
  /** Where `src` starts in the paragraph. */
  readonly at: number;
  /** An Arabic letter or a tatweel. */
  readonly arabic: boolean;
  readonly ligature: boolean;
  /** 0 alone, 1 start, 2 middle, 3 end. */
  readonly form: Form;
  readonly joinedToPrev: boolean;
  /** Even is read left to right, odd right to left. */
  readonly level: number;
  /** Bidi_Class of the base, by its Unicode short name. */
  readonly klass: BidiClassName;
  /** What goes into the converted text: the right shape, turned round if needed, then the marks. */
  readonly drawn: string;
  /** Should have joined a neighbour, but Unicode has no shape for it. */
  readonly lacksShape: boolean;
}

/** Vowel signs and reading marks. Hamza and maddah signs (0653 to 0655) are spelling, so they are not here. */
const TASHKEEL = /[\u0610-\u061A\u064B-\u0652\u0656-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u0897-\u089F\u08CA-\u08E1\u08E3-\u08FF]/g;
const SPELLING_MARK = /[\u0653-\u0655]/;

/** Characters that steer text but draw nothing. Joiners inside emoji are handled as part of the emoji. */
const isHidden = (unit: number) =>
  (unit >= 0x200b && unit <= 0x200f) || (unit >= 0x202a && unit <= 0x202e) || (unit >= 0x2060 && unit <= 0x206f)
  || unit === 0x061c || unit === 0xfeff || unit === 0x00ad;

/** Scripts where "one character and its marks" is the whole rule. Everything else asks the browser. */
const isSimple = (unit: number) => unit < 0x0900 || (unit >= 0x2000 && unit < 0x2100) || (unit >= 0xfb1d && unit < 0xff00 && !(unit >= 0xfe00 && unit < 0xfe70));

const segmenter = new Intl.Segmenter('ar', { granularity: 'grapheme' });

interface Piece {
  base: string;
  marks: string;
  lamMarks: string;
  alefMarks: string;
  /** Joiners after the letter, in order. The first one touches this letter, the last one the next letter. */
  joiners: string;
  at: number;
  /** Position of the base in the paragraph. */
  baseAt: number;
  end: number;
  ligature: boolean;
}

/** Cuts a paragraph into letters with their marks. `classes` tells marks from letters. */
function cut(text: string, classes: Uint8Array): Piece[] {
  const pieces: Piece[] = [];
  const add = (base: string, at: number, baseAt: number, end: number) => {
    const piece: Piece = { base, marks: '', lamMarks: '', alefMarks: '', joiners: '', at, baseAt, end, ligature: false };
    pieces.push(piece);
    return piece;
  };
  let i = 0;
  while (i < text.length) {
    const at = i;
    let leading = '';
    while (i < text.length && isHidden(text.charCodeAt(i))) leading += text[i++];
    if (i === text.length || leading.endsWith(ZWJ)) {
      // Nothing visible follows, or a joiner that opens the line: it gets a piece of its own.
      add('', at, at, i).joiners = leading.replace(/[^\u200C\u200D]/g, '');
      if (i === text.length) break;
    }
    const start = leading.endsWith(ZWJ) ? i : at;
    if (!isSimple(text.charCodeAt(i))) {
      let end = i + 1;
      while (end < text.length && (!isSimple(text.charCodeAt(end)) || classes[end] === Bidi.NSM || text[end] === ZWJ)) end++;
      let from = start;
      for (const { segment, index } of segmenter.segment(text.slice(i, end))) {
        add(segment, from, i + index, i + index + segment.length);
        from = i + index + segment.length;
      }
      i = end;
    } else {
      const piece = add(text[i], start, i, i + 1);
      i++;
      while (i < text.length && classes[i] === Bidi.NSM && isSimpleMark(text.charCodeAt(i))) piece.marks += text[i++];
      piece.end = i;
    }
    // Hidden characters, and marks typed after them, belong to the letter before.
    const piece = pieces[pieces.length - 1];
    while (i < text.length && (isHidden(text.charCodeAt(i)) || (piece.joiners && classes[i] === Bidi.NSM && isSimpleMark(text.charCodeAt(i))))) {
      if (text[i] === ZWNJ || text[i] === ZWJ) piece.joiners += text[i];
      else if (!isHidden(text.charCodeAt(i))) piece.marks += text[i];
      piece.end = ++i;
    }
  }
  return pieces;
}

/** Marks in the plane of common characters; the few beyond it go through the browser. */
const isSimpleMark = (unit: number) => unit < 0xd800 || unit >= 0xe000;

/** Gives each letter the spelling that has ready-made shapes: alef + hamza sign is one letter, ۂ is ہ with a sign. */
function composeSpelling(piece: Piece) {
  if (SPELLING_MARK.test(piece.marks)) {
    const [base, ...marks] = (piece.base + piece.marks).normalize('NFC');
    if (base !== piece.base && shapesOf(base)) {
      piece.base = base;
      piece.marks = marks.join('');
    }
  } else if (piece.base >= '\u0600' && piece.base < '\u0900' && !shapesOf(piece.base)) {
    const [base, ...marks] = piece.base.normalize('NFD');
    if (marks.length && shapesOf(base)) {
      piece.base = base;
      piece.marks = marks.join('') + piece.marks;
    }
  }
}

/** Lam and the alef after it become one piece, wherever their marks sit. */
function foldLamAlef(pieces: Piece[]): Piece[] {
  const folded: Piece[] = [];
  for (const piece of pieces) {
    const lam = folded.at(-1);
    if (lam?.base === LAM && !lam.joiners && isAlefOfLamAlef(piece.base)) {
      lam.base += piece.base;
      lam.ligature = true;
      lam.lamMarks = lam.marks;
      lam.alefMarks = piece.marks;
      lam.marks += piece.marks;
      lam.joiners = piece.joiners;
      lam.end = piece.end;
    } else folded.push(piece);
  }
  return folded;
}

export interface ClusterOptions { readonly tashkeel: boolean }

/**
 * @param typed  the paragraph as typed
 * @param text   the same paragraph with its digits changed, same length
 */
export function toClusters(typed: string, text: string, classes: Uint8Array, levels: Uint8Array, { tashkeel }: ClusterOptions): Cluster[] {
  const pieces = cut(text, classes);
  for (const piece of pieces) {
    if (!tashkeel) {
      piece.marks = piece.marks.replace(TASHKEEL, '');
      if (piece.base.length === 1) piece.base = piece.base.replace(TASHKEEL, '');
    }
    composeSpelling(piece);
  }
  const letters = foldLamAlef(pieces);
  const traits = letters.map((piece) => traitsOf(piece.base));
  return letters.map((piece, i) => {
    const { base, ligature } = piece;
    const own = traits[i];
    const previous: LetterTraits | undefined = traits[i - 1];
    const next: LetterTraits | undefined = traits[i + 1];
    // A joiner between two letters keeps them apart; each side is then judged on its own.
    const joinersBefore = letters[i - 1]?.joiners ?? '';
    const joinedToPrev = !joinersBefore && !!previous?.reachesForward && own.reachesBack;
    const joinedToNext = !piece.joiners && own.reachesForward && !!next?.reachesBack;
    const fromPrevious = joinedToPrev || (own.reachesBack && joinersBefore.endsWith(ZWJ));
    const toNext = joinedToNext || (own.reachesForward && piece.joiners.startsWith(ZWJ));
    const form = fromPrevious ? (toNext ? MIDDLE : END) : toNext ? START : ALONE;

    const level = levels[piece.baseAt] ?? 0;
    const shape = own.shapes ? String.fromCodePoint(own.shapes[form] || own.shapes[ALONE]) : base;
    return {
      base,
      marks: piece.marks,
      lamMarks: piece.lamMarks,
      alefMarks: piece.alefMarks,
      src: typed.slice(piece.at, piece.end),
      at: piece.at,
      arabic: own.arabic || base === TATWEEL,
      ligature,
      form,
      joinedToPrev,
      level,
      klass: BIDI_CLASS_NAMES[classes[piece.baseAt] ?? Bidi.ON],
      drawn: (level & 1 ? mirrored(shape) : shape) + piece.marks,
      // Only the letter that cannot do its part is reported, not the neighbour that could.
      lacksShape: own.arabic && (
        (!joinersBefore && !own.reachesBack && own.shouldReachBack && !!previous?.shouldReachForward)
        || (!piece.joiners && !own.reachesForward && own.shouldReachForward && !!next?.shouldReachBack)),
    };
  });
}
