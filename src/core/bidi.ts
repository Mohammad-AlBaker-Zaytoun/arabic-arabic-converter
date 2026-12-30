/**
 * The Unicode Bidirectional Algorithm, written from UAX #9 (https://www.unicode.org/reports/tr9/).
 * Rule names in the comments (X1, W4, N0...) are the ones used there.
 */
import { Bidi } from './bidi-classes';
import { BRACKET_PAIRS } from './unicode-tables';

export type BaseLevel = 0 | 1;

const { L, R, AL, EN, ES, ET, AN, CS, NSM, BN, B, S, WS, ON, LRE, LRO, RLE, RLO, PDF, LRI, RLI, FSI, PDI } = Bidi;
const MAX_DEPTH = 125;
const MAX_OPEN_BRACKETS = 63;

const isIsolateInitiator = (type: number) => type === LRI || type === RLI || type === FSI;
const isRemovedByX9 = (type: number) => type === BN || (type >= LRE && type <= PDF);
const isNeutral = (type: number) => type === B || type === S || type === WS || type === ON || type >= LRI;
const isStrong = (type: number) => type === L || type === R || type === AL;
const directionOf = (level: number) => (level & 1 ? R : L);

/** Closing bracket for each opening one, and the reverse, as UTF-16 units. */
const CLOSING = new Map<number, number>();
const OPENING = new Map<number, number>();
/** U+2329 and U+232A are the same brackets as U+3008 and U+3009 (canonical equivalents). */
const sameBracket = (unit: number) => (unit === 0x2329 ? 0x3008 : unit === 0x232a ? 0x3009 : unit);
for (let i = 0; i < BRACKET_PAIRS.length; i += 2) {
  const open = BRACKET_PAIRS.charCodeAt(i);
  const close = BRACKET_PAIRS.charCodeAt(i + 1);
  CLOSING.set(open, sameBracket(close));
  OPENING.set(close, open);
}

/** BD9: for every isolate initiator the position of its PDI (or the end), for every matched PDI its initiator. */
function matchIsolates(classes: Uint8Array): Map<number, number> {
  const matches = new Map<number, number>();
  const open: number[] = [];
  for (let i = 0; i < classes.length; i++) {
    if (isIsolateInitiator(classes[i])) open.push(i);
    else if (classes[i] === PDI && open.length) {
      const start = open.pop()!;
      matches.set(start, i);
      matches.set(i, start);
    }
  }
  for (const start of open) matches.set(start, classes.length);
  return matches;
}

/** P2, P3: the direction of the first strong letter, passing over isolated parts. */
function firstStrongLevel(classes: Uint8Array, isolates: Map<number, number>, from: number, to: number): BaseLevel | undefined {
  for (let i = from; i < to; i++) {
    if (isIsolateInitiator(classes[i])) i = isolates.get(i)!;
    else if (isStrong(classes[i])) return classes[i] === L ? 0 : 1;
  }
  return undefined;
}

/** X1 to X8: levels from explicit embeddings, overrides and isolates. Overrides also change `types`. */
function applyExplicit(classes: Uint8Array, types: Uint8Array, levels: Uint8Array, base: BaseLevel, isolates: Map<number, number>) {
  interface Status { level: number; override: number; isolate: boolean }
  const stack: Status[] = [{ level: base, override: ON, isolate: false }];
  let overflowIsolates = 0;
  let overflowEmbeddings = 0;
  let validIsolates = 0;
  const top = () => stack[stack.length - 1];
  const place = (i: number) => {
    levels[i] = top().level;
    if (top().override !== ON) types[i] = top().override;
  };
  const nextLevel = (rtl: boolean) => (rtl ? (top().level + 1) | 1 : (top().level + 2) & ~1);

  for (let i = 0; i < classes.length; i++) {
    const type = classes[i];
    if (type >= LRE && type <= RLO) {
      levels[i] = top().level;
      const level = nextLevel(type === RLE || type === RLO);
      if (level <= MAX_DEPTH && !overflowIsolates && !overflowEmbeddings) {
        stack.push({ level, override: type === LRO ? L : type === RLO ? R : ON, isolate: false });
      } else if (!overflowIsolates) overflowEmbeddings++;
    } else if (isIsolateInitiator(type)) {
      place(i);
      const rtl = type === RLI || (type === FSI && firstStrongLevel(classes, isolates, i + 1, isolates.get(i)!) === 1);
      const level = nextLevel(rtl);
      if (level <= MAX_DEPTH && !overflowIsolates && !overflowEmbeddings) {
        validIsolates++;
        stack.push({ level, override: ON, isolate: true });
      } else overflowIsolates++;
    } else if (type === PDI) {
      if (overflowIsolates) overflowIsolates--;
      else if (validIsolates) {
        overflowEmbeddings = 0;
        while (!top().isolate) stack.pop();
        stack.pop();
        validIsolates--;
      }
      place(i);
    } else if (type === PDF) {
      if (overflowIsolates) { /* inside an isolate that was too deep: nothing to close */ }
      else if (overflowEmbeddings) overflowEmbeddings--;
      else if (!top().isolate && stack.length > 1) stack.pop();
      levels[i] = top().level;
    } else if (type === B) levels[i] = base;
    else if (type === BN) levels[i] = top().level;
    else place(i);
  }
}

interface Sequence { at: Int32Array; level: number; before: number; after: number }

/** X10: the isolating run sequences, each with the directions around it (sos and eos). */
function isolatingRunSequences(classes: Uint8Array, levels: Uint8Array, base: BaseLevel, isolates: Map<number, number>): Sequence[] {
  const kept: number[] = [];
  for (let i = 0; i < classes.length; i++) if (!isRemovedByX9(classes[i])) kept.push(i);
  if (!kept.length) return [];

  interface Run { from: number; to: number }
  const runs: Run[] = [];
  const runStartingAt = new Map<number, Run>();
  for (let from = 0, k = 1; k <= kept.length; k++) {
    if (k < kept.length && levels[kept[k]] === levels[kept[from]]) continue;
    const run = { from, to: k };
    runs.push(run);
    runStartingAt.set(kept[from], run);
    from = k;
  }

  const sequences: Sequence[] = [];
  for (const run of runs) {
    // A run that starts with a matched PDI continues the sequence of its initiator.
    if (classes[kept[run.from]] === PDI && isolates.has(kept[run.from])) continue;
    const at: number[] = [];
    let last = run;
    for (let next: Run | undefined = run; next; ) {
      last = next;
      for (let k = next.from; k < next.to; k++) at.push(kept[k]);
      const lastKept: number = kept[next.to - 1];
      next = isIsolateInitiator(classes[lastKept]) ? runStartingAt.get(isolates.get(lastKept)!) : undefined;
    }
    const level = levels[at[0]];
    const levelBefore = run.from ? levels[kept[run.from - 1]] : base;
    const openEnded = isIsolateInitiator(classes[at[at.length - 1]]);
    const levelAfter = last.to < kept.length && !openEnded ? levels[kept[last.to]] : base;
    sequences.push({
      at: Int32Array.from(at),
      level,
      before: directionOf(Math.max(level, levelBefore)),
      after: directionOf(Math.max(level, levelAfter)),
    });
  }
  return sequences;
}

/** W1 to W7: marks, numbers and the signs around numbers. */
function resolveWeak({ at, before }: Sequence, types: Uint8Array) {
  const n = at.length;
  let previous = before;
  let strong = before;
  for (let k = 0; k < n; k++) {
    const i = at[k];
    if (types[i] === NSM) types[i] = previous >= LRI ? ON : previous; // W1
    previous = types[i];
    if (isStrong(types[i])) strong = types[i];
    else if (types[i] === EN && strong === AL) types[i] = AN; // W2
  }
  for (let k = 0; k < n; k++) if (types[at[k]] === AL) types[at[k]] = R; // W3
  for (let k = 1; k < n - 1; k++) { // W4
    const type = types[at[k]];
    const left = types[at[k - 1]];
    if ((type !== ES && type !== CS) || left !== types[at[k + 1]]) continue;
    if (left === EN || (left === AN && type === CS)) types[at[k]] = left;
  }
  for (let k = 0; k < n; k++) { // W5
    if (types[at[k]] !== ET) continue;
    let end = k;
    while (end < n && types[at[end]] === ET) end++;
    if ((k > 0 && types[at[k - 1]] === EN) || (end < n && types[at[end]] === EN)) {
      for (let j = k; j < end; j++) types[at[j]] = EN;
    }
    k = end - 1;
  }
  strong = before;
  for (let k = 0; k < n; k++) {
    const i = at[k];
    if (types[i] === ES || types[i] === ET || types[i] === CS) types[i] = ON; // W6
    else if (types[i] === L || types[i] === R) strong = types[i];
    else if (types[i] === EN && strong === L) types[i] = L; // W7
  }
}

/** For the neutral rules numbers count as right-to-left. Neutral types give undefined. */
const strongSide = (type: number) => (type === L ? L : type === R || type === EN || type === AN ? R : undefined);

/** BD16: matching bracket pairs, as positions in the sequence, sorted by the opening one. */
function bracketPairs(at: Int32Array, types: Uint8Array, text: string): [number, number][] {
  const open: { close: number; k: number }[] = [];
  const pairs: [number, number][] = [];
  for (let k = 0; k < at.length; k++) {
    if (types[at[k]] !== ON) continue;
    const unit = text.charCodeAt(at[k]);
    const close = CLOSING.get(unit);
    if (close !== undefined) {
      if (open.length === MAX_OPEN_BRACKETS) return [];
      open.push({ close, k });
    } else if (OPENING.has(unit)) {
      const match = open.findLastIndex((bracket) => bracket.close === sameBracket(unit));
      if (match < 0) continue;
      pairs.push([open[match].k, k]);
      open.length = match;
    }
  }
  return pairs.sort((a, b) => a[0] - b[0]);
}

/** N0: both brackets of a pair take one direction. */
function resolveBrackets({ at, level, before }: Sequence, types: Uint8Array, classes: Uint8Array, text: string) {
  const embedding = directionOf(level);
  for (const [open, close] of bracketPairs(at, types, text)) {
    let inside: number | undefined;
    for (let k = open + 1; k < close && inside !== embedding; k++) inside = strongSide(types[at[k]]) ?? inside;
    if (inside === undefined) continue;
    let direction: number = embedding;
    if (inside !== embedding) {
      let context: number | undefined;
      for (let k = open - 1; k >= 0 && context === undefined; k--) context = strongSide(types[at[k]]);
      if ((context ?? before) === inside) direction = inside;
    }
    for (const bracket of [open, close]) {
      types[at[bracket]] = direction;
      for (let k = bracket + 1; k < at.length && classes[at[k]] === NSM; k++) types[at[k]] = direction;
    }
  }
}

/** N1, N2: what is left takes the direction around it, or the direction of the line. */
function resolveNeutral({ at, level, before, after }: Sequence, types: Uint8Array) {
  for (let k = 0; k < at.length; k++) {
    if (!isNeutral(types[at[k]])) continue;
    let end = k;
    while (end < at.length && isNeutral(types[at[end]])) end++;
    const left = k ? strongSide(types[at[k - 1]]) : before;
    const right = end < at.length ? strongSide(types[at[end]]) : after;
    const direction = left === right ? left! : directionOf(level);
    for (let j = k; j < end; j++) types[at[j]] = direction;
    k = end - 1;
  }
}

export interface ResolvedLevels { levels: Uint8Array; baseLevel: BaseLevel }

/** Embedding levels of one paragraph: even is left to right, odd is right to left. */
export function resolveLevels(text: string, classes: Uint8Array, base: BaseLevel | 'auto'): ResolvedLevels {
  const isolates = matchIsolates(classes);
  const baseLevel = base === 'auto' ? (firstStrongLevel(classes, isolates, 0, classes.length) ?? 0) : base;
  const types = classes.slice();
  const levels = new Uint8Array(classes.length);
  applyExplicit(classes, types, levels, baseLevel, isolates);
  for (const sequence of isolatingRunSequences(classes, levels, baseLevel, isolates)) {
    resolveWeak(sequence, types);
    resolveBrackets(sequence, types, classes, text);
    resolveNeutral(sequence, types);
    for (const i of sequence.at) { // I1, I2
      if (levels[i] & 1) levels[i] += types[i] === R ? 0 : 1;
      else levels[i] += types[i] === L ? 0 : types[i] === R ? 1 : 2;
    }
  }
  return { levels, baseLevel };
}

/** L1: tabs, and spaces before a tab or at the end of the line, go back to the direction of the line. */
export function resetTrailingSpaces(levels: Uint8Array, classes: ArrayLike<number>, baseLevel: BaseLevel) {
  let trailing = true;
  for (let i = levels.length - 1; i >= 0; i--) {
    const type = classes[i];
    if (type === S || type === B) {
      levels[i] = baseLevel;
      trailing = true;
    } else if (type === WS || type >= LRI || isRemovedByX9(type)) {
      if (trailing) levels[i] = baseLevel;
    } else trailing = false;
  }
}

/** L2: positions in the order they are seen, from the left edge to the right edge. */
export function reorder(levels: Uint8Array): number[] {
  const order = Array.from(levels, (_, i) => i);
  let highest = 0;
  for (const level of levels) if (level > highest) highest = level;
  for (let level = highest; level > 0; level--) {
    for (let i = 0; i < order.length; i++) {
      if (levels[order[i]] < level) continue;
      let end = i;
      while (end < order.length && levels[order[end]] >= level) end++;
      for (let a = i, b = end - 1; a < b; a++, b--) [order[a], order[b]] = [order[b], order[a]];
      i = end;
    }
  }
  return order;
}
