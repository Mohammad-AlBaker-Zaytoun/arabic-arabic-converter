import { visualOrder, type ConvertedLine } from '../../core';
import { APART, type Block } from './block';
import type { Measure } from './ruler';

export type View = 'broken' | 'set';

export interface Row {
  /** From the left edge to the right edge. */
  blocks: Block[];
  x: number;
  y: number;
  /** The part of the copied text this row shows. */
  output: string;
}

export interface Layout {
  /** Font size in pixels. */
  em: number;
  /** Height of a face, and of the block with the edge you see below it. */
  face: number;
  height: number;
  /** From the top of a face to the baseline. */
  baseline: number;
  rows: Row[];
  /** False when only the beginning fits. */
  whole: boolean;
}

export interface Room {
  width: number;
  height: number;
  /** Kept free for the words above and below the blocks. */
  top: number;
  bottom: number;
}

const ROW_GAP = 0.18;
const EDGE = 1.18;
const SPACE = 0.3;
export const PHONE = 600;

interface Size {
  wide: number;
  gap: number;
  padLeft: number;
  face: number;
}

const faceFor = (b: Block, view: View): number => {
  if (!b.solid) return 0;
  if (view === 'broken') return b.cluster.ligature ? APART : 0;
  return b.cluster.form;
};

function sizeOf(b: Block, view: View, measure: Measure): Size {
  const face = faceFor(b, view);
  if (!b.cluster.base) return { wide: 0, gap: 0, padLeft: 0, face }; // a hidden character
  if (b.space) return { wide: SPACE, gap: view === 'broken' ? 0.1 : 0, padLeft: 0, face };
  const ink = measure(b.faces[face] ?? '', b.cluster.arabic);
  // A vowel can be wider than its letter. Make room for it, but never on a side that touches a neighbour.
  const joinsLeft = view === 'set' && b.solid && (b.cluster.form === 1 || b.cluster.form === 2);
  const joinsRight = view === 'set' && b.cluster.joinedToPrev;
  const room = (spill: number, joins: boolean): number => (!b.cluster.marks || joins || spill <= 0.01 ? 0 : spill + 0.04);
  const padLeft = room(ink.spillLeft, joinsLeft) + (b.solid ? 0 : 0.02);
  const padRight = room(ink.spillRight, joinsRight) + (b.solid ? 0 : 0.02);
  // A joined pair touches. A pair that cannot join keeps a small gap.
  const gap = view === 'broken' ? 0.1 : b.cluster.joinedToPrev ? 0 : b.solid ? 0.07 : 0.02;
  return { wide: ink.width + padLeft + padRight, gap, padLeft, face };
}

/** Break lines so that no row is wider than `max`. Null when a single word is too wide. */
function wrap(lines: readonly Block[][], sizes: Map<Block, Size>, max: number): Block[][] | null {
  const span = (b: Block): number => {
    const s = sizes.get(b);
    return s ? s.wide + s.gap : 0;
  };
  const rows: Block[][] = [];
  for (const line of lines) {
    let row: Block[] = [];
    let width = 0;
    let cut = 0;
    for (const b of line) {
      row.push(b);
      width += span(b);
      if (b.space && b.cluster.base) cut = row.length;
      if (width <= max) continue;
      if (row.length === 1) return null;
      if (b.space) continue;
      if (!cut) return null;
      rows.push(row.slice(0, cut));
      row = row.slice(cut);
      cut = 0;
      width = row.reduce((sum, x) => sum + span(x), 0);
    }
    rows.push(row);
  }
  return rows;
}

/** Tall enough for the highest and lowest vowel in the text, never smaller than for plain letters. */
function faceHeight(blocks: readonly Block[], measure: Measure): { up: number; face: number } {
  let up = 1.02;
  let down = 0.48;
  for (const b of blocks) {
    if (!b.cluster.marks || b.space) continue;
    for (const text of b.faces) {
      if (!text) continue;
      const ink = measure(text, b.cluster.arabic);
      up = Math.max(up, ink.up + 0.1);
      down = Math.max(down, ink.down + 0.08);
    }
  }
  return { up, face: up + down };
}

/** Find the largest size that fits, then give every block its target. */
export function arrange(
  blocks: readonly Block[],
  text: readonly ConvertedLine[],
  view: View,
  room: Room,
  measure: Measure,
): Layout {
  const phone = room.width < PHONE;
  const side = phone ? 12 : 40;
  const roomW = room.width - side * 2;
  const roomH = room.height - room.top - room.bottom;

  const { up, face } = faceHeight(blocks, measure);
  const tall = face * EDGE;
  const pitch = tall + ROW_GAP;
  const sizes = new Map(blocks.map((b) => [b, sizeOf(b, view, measure)]));
  const lines: Block[][] = text.map(() => []);
  for (const b of blocks) lines[b.line]?.push(b);

  const least = phone ? 17 : 21;
  let em = Math.min(roomH / (tall + 0.16), phone ? 118 : 250);
  let rows: Block[][] | null = null;
  for (; em > least; em *= 0.95) {
    rows = wrap(lines, sizes, roomW / em);
    if (rows && rows.length * pitch * em <= roomH) break;
    rows = null;
  }
  let whole = true;
  if (!rows) {
    em = least;
    rows = wrap(lines, sizes, roomW / em);
    while (!rows && em > 7) {
      em *= 0.9;
      rows = wrap(lines, sizes, roomW / em);
    }
    rows ??= lines;
    const fit = Math.max(1, Math.floor(roomH / (pitch * em)));
    whole = rows.length <= fit;
    rows = rows.slice(0, fit);
  }

  const firstY = room.top + (roomH - rows.length * pitch * em) / 2 + (ROW_GAP / 2) * em;
  const placed = rows.map((row, r): Row => {
    const clusters = row.map((b) => b.cluster);
    const order = visualOrder(clusters, text[row[0]?.line ?? 0]?.baseLevel ?? 1);
    const output = order.map((i) => clusters[i].drawn).join('').trim();
    const seenOrder = view === 'broken' ? row.map((_, i) => i) : order;
    // A space at the end of a row takes no room, so that the letters stay in the middle.
    const hanging = row.length > 1 && row[row.length - 1].space ? row.length - 1 : -1;
    const width = row.reduce((sum, b, i) => {
      const s = sizes.get(b);
      return s && i !== hanging ? sum + (s.wide + (i ? s.gap : 0)) * em : sum;
    }, 0);
    const y = firstY + r * pitch * em;
    const x = (room.width - width) / 2;
    let at = x;
    const visual: Block[] = [];
    seenOrder.forEach((i, k) => {
      const b = row[i];
      const s = b && sizes.get(b);
      if (!b || !s) return;
      if (i === hanging) {
        Object.assign(b, { toX: at, toY: y, toW: 0 });
        visual.push(b);
        return;
      }
      if (k) {
        // The gap belongs between a letter and the one before it in reading order.
        const later = row[Math.max(i, seenOrder[k - 1])];
        at += (later ? (sizes.get(later)?.gap ?? 0) : 0) * em;
      }
      b.toX = at;
      b.toY = y;
      b.toW = s.wide * em;
      b.padLeft = s.padLeft;
      b.face = s.face;
      at += b.toW;
      visual.push(b);
    });
    return { blocks: visual, x, y, output };
  });
  return { em, face: face * em, height: tall * em, baseline: up * em, rows: placed, whole };
}
