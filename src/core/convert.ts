import { type BaseLevel, reorder, resetTrailingSpaces, resolveLevels } from './bidi';
import { Bidi, type BidiClassName, bidiClassesOf } from './bidi-classes';
import { type Cluster, toClusters } from './clusters';
import { TATWEEL } from './letters';
import { keepNumbersWhole } from './numbers';

export interface ConvertOptions {
  /** Keep the vowel signs (default) or leave them out. */
  readonly tashkeel?: boolean;
  /** Digits as typed (default), all 0-9, or all ٠-٩. */
  readonly digits?: 'keep' | 'western' | 'arabic';
  /** The side a line starts from. A line with Latin letters and nothing Arabic always reads from the left. */
  readonly direction?: 'rtl' | 'ltr';
  /** Numbers written 0-9 keep their signs as typed: 25% (default), or follow the strict Unicode order: %25. */
  readonly signs?: 'together' | 'unicode';
  /** Longest line in letters, cut at spaces. 0 (default) never cuts. */
  readonly breakAt?: number;
}
export type ResolvedOptions = Required<ConvertOptions>;

export interface ConvertedLine {
  readonly clusters: readonly Cluster[];
  /** Positions in `clusters` from the left edge to the right edge. */
  readonly order: readonly number[];
  readonly output: string;
  /** Number of the typed line this one comes from. */
  readonly paragraph: number;
  readonly baseLevel: BaseLevel;
  /** Spaces left out where `breakAt` cut the line. Empty for a line that ends where the typed one ends. */
  readonly dropped: string;
}

export interface Conversion {
  readonly output: string;
  readonly lines: readonly ConvertedLine[];
  /** Letters that should join but have no ready-made shape in Unicode, so they stay apart. */
  readonly missing: readonly string[];
  readonly stats: { readonly letters: number; readonly joins: number; readonly ligatures: number };
}

type ParagraphLine = Omit<ConvertedLine, 'paragraph'>;
interface ConvertedParagraph {
  lines: ParagraphLine[];
  missing: string[];
  letters: number;
  joins: number;
  ligatures: number;
}

export const withDefaults = (options: ConvertOptions): ResolvedOptions => ({
  tashkeel: options.tashkeel ?? true,
  digits: options.digits ?? 'keep',
  direction: options.direction ?? 'rtl',
  signs: options.signs ?? 'together',
  breakAt: Math.max(0, Math.floor(options.breakAt || 0)),
});

/** Line ends of every system, and the line break Adobe text boxes copy (U+0003, or U+000B). */
// eslint-disable-next-line no-control-regex -- Adobe really uses these two
const LINE_END = /\r\n|[\n\r\v\u0003\u0085\u2028\u2029]/;
export const toParagraphs = (text: string): string[] => text.split(LINE_END);

const ARABIC_ZERO = 0x0660;
function changeDigits(text: string, digits: ResolvedOptions['digits']): string {
  if (digits === 'western') return text.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15));
  if (digits === 'arabic') return text.replace(/[0-9۰-۹]/g, (d) => String.fromCharCode(ARABIC_ZERO + (d.charCodeAt(0) & 15)));
  return text;
}

/** Latin letters and nothing written from the right. */
function readsOnlyLeftToRight(classes: Uint8Array): boolean {
  let latin = false;
  for (const type of classes) {
    if (type === Bidi.R || type === Bidi.AL || type === Bidi.AN) return false;
    if (type === Bidi.L) latin = true;
  }
  return latin;
}

/** Cuts and orders one paragraph; the shapes and levels are inside the clusters. */
export function analyse(typed: string, options: ResolvedOptions): { clusters: Cluster[]; baseLevel: BaseLevel } {
  const text = changeDigits(typed, options.digits);
  const classes = bidiClassesOf(text);
  const wanted: BaseLevel = options.direction === 'ltr' || readsOnlyLeftToRight(classes) ? 0 : 1;
  const { levels, baseLevel } = resolveLevels(text, classes, wanted);
  if (options.signs === 'together') keepNumbersWhole(text, levels);
  return { clusters: toClusters(typed, text, classes, levels, options), baseLevel };
}

/** Positions of a line's clusters from the left edge to the right edge. */
export function visualOrder(clusters: readonly Pick<Cluster, 'level' | 'klass'>[], baseLevel: BaseLevel): number[] {
  const levels = Uint8Array.from(clusters, (cluster) => cluster.level);
  resetTrailingSpaces(levels, clusters.map((cluster) => Bidi[cluster.klass]), baseLevel);
  return reorder(levels);
}

const isSpace = (klass: BidiClassName) => klass === 'WS' || klass === 'S';

/** Cuts at spaces so that no line is longer than `longest`, except a single word that is longer by itself. */
function breakLines(clusters: Cluster[], longest: number): { clusters: Cluster[]; dropped: string }[] {
  if (!longest || clusters.length <= longest) return [{ clusters, dropped: '' }];
  const lines: { clusters: Cluster[]; dropped: string }[] = [];
  let start = 0;
  while (start < clusters.length) {
    let cutAt = -1;
    for (let i = start + 1; i < clusters.length; i++) {
      if (cutAt > 0 && i - start > longest) break;
      if (isSpace(clusters[i].klass) && !isSpace(clusters[i - 1].klass)) cutAt = i;
    }
    if (cutAt < 0 || clusters.length - start <= longest) cutAt = clusters.length;
    let next = cutAt;
    while (next < clusters.length && isSpace(clusters[next].klass)) next++;
    // Spaces that end the paragraph are part of its last line, not of a cut.
    if (next === clusters.length) cutAt = next;
    lines.push({
      clusters: clusters.slice(start, cutAt),
      dropped: clusters.slice(cutAt, next).map((cluster) => cluster.src).join(''),
    });
    start = next;
  }
  return lines;
}

/** Converts one typed line, without remembering it. */
export function convertParagraph(typed: string, options: ResolvedOptions): ConvertedParagraph {
  const { clusters, baseLevel } = analyse(typed, options);
  const result: ConvertedParagraph = { lines: [], missing: [], letters: 0, joins: 0, ligatures: 0 };
  for (const cluster of clusters) {
    if (cluster.joinedToPrev) result.joins++;
    if (cluster.ligature) result.ligatures++;
    if (cluster.arabic && cluster.base !== TATWEEL) result.letters += cluster.ligature ? 2 : 1;
    if (cluster.lacksShape && !result.missing.includes(cluster.base)) result.missing.push(cluster.base);
  }
  for (const line of breakLines(clusters, options.breakAt)) {
    const order = visualOrder(line.clusters, baseLevel);
    result.lines.push({ ...line, order, output: order.map((i) => line.clusters[i].drawn).join(''), baseLevel });
  }
  return result;
}

/** Paragraphs of the last call. Typing changes one paragraph, so the others are taken from here. */
let remembered = { options: '', paragraphs: new Map<string, ConvertedParagraph>() };

/** Converts normal Arabic text for a program that draws characters one by one from the left. */
export function convert(text: string, options: ConvertOptions = {}): Conversion {
  const settings = withDefaults(options);
  const optionsKey = JSON.stringify(settings);
  const known = remembered.options === optionsKey ? remembered.paragraphs : new Map<string, ConvertedParagraph>();
  const paragraphs = new Map<string, ConvertedParagraph>();

  const lines: ConvertedLine[] = [];
  const missing = new Set<string>();
  const stats = { letters: 0, joins: 0, ligatures: 0 };
  toParagraphs(text).forEach((typed, paragraph) => {
    const converted = paragraphs.get(typed) ?? known.get(typed) ?? convertParagraph(typed, settings);
    paragraphs.set(typed, converted);
    for (const line of converted.lines) lines.push({ ...line, paragraph });
    for (const letter of converted.missing) missing.add(letter);
    stats.letters += converted.letters;
    stats.joins += converted.joins;
    stats.ligatures += converted.ligatures;
  });
  remembered = { options: optionsKey, paragraphs };
  return { output: lines.map((line) => line.output).join('\n'), lines, missing: [...missing], stats };
}
