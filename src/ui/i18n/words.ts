export type Language = 'en' | 'ar';

/** Marks and signs on the small keys, in the order they appear. */
export const MARKS = ['\u064E', '\u064F', '\u0650', '\u0652', '\u0651', '\u064B', '\u064C', '\u064D', '\u0670'] as const;
export const SIGNS = ['ـ', '،', '؛', '؟', '«', '»'] as const;

/** A help section. `[text](address)` inside a string is a link. */
export interface HelpSection {
  title: string;
  before?: string[];
  list?: string[];
  after?: string[];
}

/** Text that sits in the page as it is. The page marks each place with data-t. */
export interface Labels {
  name: string;
  tag: string;
  about: string;
  label: string;
  stamp: string;
  keys: string;
  settings: string;
  tashkeel: string;
  keep: string;
  drop: string;
  digits: string;
  typed: string;
  break: string;
  never: string;
  direction: string;
  rtl: string;
  ltr: string;
  try: string;
  clear: string;
  view: string;
  without: string;
  with: string;
  howto: string;
  case: string;
  shapesHint: string;
  f0: string;
  f1: string;
  f2: string;
  f3: string;
  raw: string;
  rawnote: string;
  close: string;
}

export interface Words {
  title: string;
  description: string;
  labels: Labels;
  blocks: string;
  comma: string;
  space: string;
  back: string;
  noJoin: string;
  lettersPerLine: (n: number) => string;
  marks: readonly string[];
  signs: readonly string[];
  ownText: string;
  samples: readonly string[];
  shapes: readonly [string, string, string, string];
  asTyped: string;

  empty: string;
  nothing: string;
  ready: (letters: number, joins: number) => string;
  broken: string;
  partly: (drawn: number, all: number) => string;
  wraps: string;
  wrapsAct: string;
  missing: (letters: string) => string;
  lamAlefVowel: string;
  converted: string;
  convertedAct: string;
  copied: (lines: number) => string;
  again: string;
  whereToPaste: string;
  refusedKeys: (shortcut: string) => string;
  refusedTouch: string;
  selectAgain: string;
  cleared: string;
  undo: string;
  help: readonly HelpSection[];
}
