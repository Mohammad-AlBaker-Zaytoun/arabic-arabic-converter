import { PHONE, type Layout, type Room } from './layout';
import { fontOf } from './ruler';

const FORCE_LTR = '\u202D';
const END_FORCE = '\u202C';

/** The stamp, in milliseconds after the press. */
const SHEET_IN = 170;
const PRESSED = 250;
const JOLT_END = 380;
const LIFT = { from: 400, to: 660 };
export const PRINT_LENGTH = 900;

export interface PrintPose {
  /** How far the sheet has slid in, 0 to 1. */
  slide: number;
  /** How far the blocks are above the paper, in block heights. */
  lift: number;
  jolt: number;
  inked: boolean;
  /** The blocks have left the picture. */
  gone: boolean;
}

export function poseAt(t: number, farthest: number): PrintPose {
  const part = (a: number, b: number): number => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const slide = 1 - (1 - part(0, SHEET_IN)) ** 3;
  const off = part(LIFT.from, LIFT.to);
  let lift = 0;
  if (off > 0) lift = off * off * (farthest + 0.1);
  else if (t < SHEET_IN) lift = slide * 0.16;
  else if (t < PRESSED) lift = 0.16 * (1 - part(SHEET_IN, PRESSED) ** 2);
  const jolt = t > PRESSED && t < JOLT_END ? Math.sin((t - PRESSED) / 14) * 5 * (1 - part(PRESSED, JOLT_END)) : 0;
  return { slide, lift, jolt, inked: t >= PRESSED, gone: off >= 1 };
}

/** The sheet, printed from the very text that was copied, forced left to right. */
export function paintPaper(ctx: CanvasRenderingContext2D, layout: Layout, room: Room, pose: PrintPose): void {
  const rows = layout.rows.filter((r) => r.output);
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last) return;
  const { em, baseline, height } = layout;
  const phone = room.width < PHONE;
  const margin = Math.min(em * 0.5, phone ? 8 : 46);
  const left = Math.max(6, Math.min(...rows.map((r) => r.x)) - margin);
  const width = room.width - left * 2;
  const top = Math.max(phone ? room.top - 2 : 8, first.y - margin * 0.5);
  const bottom = Math.min(room.height - room.bottom + 6, last.y + height + margin * 0.5);

  ctx.save();
  ctx.translate((1 - pose.slide) * room.width, 0);
  ctx.fillStyle = 'rgba(120,70,0,.3)';
  ctx.fillRect(left - 7, top + 9, width, bottom - top);
  ctx.fillStyle = '#fffef9';
  ctx.fillRect(left, top, width, bottom - top);
  ctx.restore();
  if (!pose.inked) return;

  ctx.direction = 'ltr';
  ctx.fillStyle = '#1a1410';
  ctx.font = fontOf(em);
  for (const row of rows) {
    const text = FORCE_LTR + row.output + END_FORCE;
    ctx.fillText(text, (room.width - ctx.measureText(text).width) / 2, row.y + baseline);
  }
  speckle(ctx, em, left, top, width, bottom - top);
}

/** Small gaps in the ink, the same every time. */
function speckle(ctx: CanvasRenderingContext2D, em: number, x: number, y: number, w: number, h: number): void {
  const fine = Math.min(1, em / 150);
  let seed = 7;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255,254,249,.5)';
  for (let i = 0; i < 1400 * fine; i++) {
    const size = (0.4 + random() * 1.1) * Math.max(0.45, fine);
    ctx.fillRect(x + random() * w, y + random() * h, size, size);
  }
  ctx.restore();
}
