import type { Block } from './block';
import type { Layout } from './layout';
import { QUARTER } from './motion';
import { fontOf, type Measure } from './ruler';

/** Seen a little from above, so the next face shows as a thin edge. */
const TILT = 0.2;

export interface Brush {
  ctx: CanvasRenderingContext2D;
  layout: Layout;
  measure: Measure;
  hot: Block | null;
}

interface Side {
  face: number;
  /** 1 when it faces you, 0 when it is edge on. */
  tall: number;
  turn: number;
  y: number;
}

const isRolling = (b: Block): boolean => Math.abs(b.angle - b.toAngle) > 0.05;

function sidesOf(b: Block, y: number, height: number): Side[] {
  const angle = b.angle + TILT;
  const middle = y + height * 0.59;
  const first = Math.round(angle / QUARTER);
  const sides: Side[] = [];
  for (let k = first - 1; k <= first + 1; k++) {
    const turn = k * QUARTER - angle;
    const tall = Math.cos(turn);
    if (tall >= 0.02) sides.push({ face: ((k % 4) + 4) % 4, tall, turn, y: middle + (Math.sin(turn) * height) / 2 });
  }
  return sides.sort((p, q) => p.tall - q.tall);
}

export function paintBody({ ctx, layout }: Brush, b: Block, y: number): void {
  const still = !isRolling(b);
  for (const side of sidesOf(b, y, layout.face)) {
    const h = side.tall * layout.face;
    const top = side.y - h / 2;
    const away = Math.min(1, Math.abs(side.turn) / 1.4);
    ctx.fillStyle = b.pale
      ? `rgb(${255 - 38 * away},${254 - 62 * away},${249 - 130 * away})`
      : `rgb(${26 + 78 * away},${20 + 58 * away},${16 + 8 * away})`;
    ctx.fillRect(b.x, top, b.w + 0.5, h + 0.5);
    if (side.tall <= 0.6) continue;

    // The lamp falls on the upper half.
    const light = ctx.createLinearGradient(0, top, 0, top + h * 0.75);
    light.addColorStop(0, b.pale ? 'rgba(255,255,255,.9)' : 'rgba(255,205,100,.13)');
    light.addColorStop(1, 'rgba(255,205,100,0)');
    ctx.fillStyle = light;
    ctx.fillRect(b.x, top, b.w + 0.5, h);
    if (!still) continue;
    ctx.fillStyle = b.pale ? '#fff' : '#ffdf8055';
    ctx.fillRect(b.x, top, b.w, Math.max(1, layout.em * 0.012));
    ctx.fillStyle = b.pale ? '#1a141040' : '#000';
    ctx.fillRect(b.x, top, 1, h);
    if (b.pale) ctx.fillRect(b.x + b.w - 1, top, 1, h);
  }
}

export function paintLetter({ ctx, layout, measure, hot }: Brush, b: Block, y: number): void {
  const { em, face, baseline } = layout;
  const rolling = isRolling(b);
  for (const side of sidesOf(b, y, face)) {
    const front = side.tall >= 0.6;
    const text = b.faces[b.solid ? side.face : 0];
    if (!text || (!front && (!b.solid || (em < 70 && !rolling)))) continue;
    const width = measure(text, b.cluster.arabic).width * em;
    const h = side.tall * face;
    // The face that is up sits where the layout put it. The others are centred.
    const left = b.solid && side.face !== b.face ? (b.w - width) / 2 : b.padLeft * em + (b.w - b.toW) / 2;
    ctx.save();
    if (rolling || !front || Math.abs(b.toX - b.x) >= 3) {
      ctx.beginPath();
      ctx.rect(b.x, side.y - h / 2, b.w, h);
      ctx.clip();
    }
    ctx.translate(b.x + left, side.y);
    ctx.scale(1, side.tall);
    ctx.direction = b.cluster.arabic ? 'rtl' : 'ltr';
    ctx.font = fontOf(em);
    ctx.fillStyle = b.pale ? '#1a1410' : b === hot ? '#fff' : front ? '#ffd24d' : '#ffc62960';
    ctx.fillText(text, 0, baseline - face / 2);
    ctx.restore();
  }
}

export function paintShadow({ ctx, layout }: Brush, b: Block, y: number, lift: number, tableHeight: number): void {
  const far = layout.em * (0.07 + lift * 0.5);
  const drop = b.falling ? Math.max(0, (b.toY - b.y) / tableHeight) : 0;
  const base = (b.falling ? b.toY : y) + layout.height - 1;
  ctx.fillStyle = `rgba(120,70,0,${0.36 * (1 - Math.min(0.8, lift + drop))})`;
  ctx.beginPath();
  ctx.moveTo(b.x, base);
  ctx.lineTo(b.x + b.w, base);
  ctx.lineTo(b.x + b.w - far, base + far * 1.6);
  ctx.lineTo(b.x - far, base + far * 1.6);
  ctx.fill();
}

/** The white spark where two letters have just clicked together. */
export function paintClick({ ctx, layout }: Brush, b: Block): void {
  if (b.flash <= 0) return;
  ctx.globalAlpha = b.flash;
  ctx.fillStyle = '#fff';
  ctx.fillRect(b.x + b.w - 2, b.y - layout.height * 0.06 * b.flash, 4, layout.height * (1 + 0.12 * b.flash));
  ctx.globalAlpha = 1;
}
