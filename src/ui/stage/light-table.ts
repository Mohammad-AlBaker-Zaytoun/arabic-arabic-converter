import type { ConvertedLine } from '../../core';
import { settle, type Block } from './block';
import { arrange, PHONE, type Layout, type Room, type View } from './layout';
import { advance, angleFor, dropIn } from './motion';
import { paintBody, paintClick, paintLetter, paintShadow, type Brush } from './paint-block';
import { paintPaper, poseAt, PRINT_LENGTH } from './paint-paper';
import { reconcile, type Placed } from './reconcile';
import { Ruler } from './ruler';

/** Letters beyond this never fit on the table, so they get no block. All text is still converted and copied. */
const MOST_BLOCKS = 1500;
/** Above this, blocks go straight to their place: a crowd in motion is slow and says nothing. */
const MOST_MOVING = 220;
const MOST_LEAVING = 60;

interface Leaving {
  block: Block;
  gone: number;
}

const NOTHING: Layout = { em: 0, face: 0, height: 0, baseline: 0, rows: [], whole: true };

/** The table the letter blocks stand on. One canvas, drawn only while something moves. */
export class LightTable {
  blocks: Block[] = [];
  view: View = 'set';

  private readonly ctx: CanvasRenderingContext2D;
  private readonly ruler: Ruler;
  private room: Room = { width: 0, height: 0, top: 0, bottom: 0 };
  private words = { top: 0, bottom: 0 };
  private ratio = 1;
  private layout = NOTHING;
  private lines: readonly ConvertedLine[] = [];
  private cut = false;
  private leaving: Leaving[] = [];
  private hotBlock: Block | null = null;
  private heldBlock: Block | null = null;
  /** Milliseconds since the stamp, or null when the blocks are showing. */
  private printTime: number | null = null;
  private frame = 0;
  private last = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly calm: MediaQueryList,
    /** The table changed size, so another number of blocks may fit. */
    resized: () => void,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot draw on a canvas.');
    this.ctx = ctx;
    this.ruler = new Ruler(ctx);
    new ResizeObserver(() => {
      this.resize();
      resized();
    }).observe(canvas);
  }

  get hot(): Block | null {
    return this.hotBlock;
  }

  set hot(block: Block | null) {
    if (block === this.hotBlock) return;
    this.hotBlock = block;
    this.wake();
  }

  get printed(): boolean {
    return this.printTime !== null;
  }

  get blockHeight(): number {
    return this.layout.height;
  }

  /** True when every letter of the text is on the table. */
  get whole(): boolean {
    return !this.cut && this.layout.whole;
  }

  /** Blocks a person can see and choose, in reading order. */
  get visible(): Block[] {
    return this.blocks.filter((b) => b.seen && !b.space);
  }

  resize(): void {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    this.room = { width, height, ...this.margins(width) };
    this.ratio = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(width * this.ratio);
    this.canvas.height = Math.round(height * this.ratio);
    this.arrange({ jump: true });
  }

  /** Keep the blocks clear of the words above and below them, which take this many pixels. */
  keepClear(top: number, bottom: number): void {
    if (top === this.words.top && bottom === this.words.bottom) return;
    this.words = { top, bottom };
    const old = this.room;
    this.room = { ...old, ...this.margins(old.width) };
    if (this.room.top !== old.top || this.room.bottom !== old.bottom) this.arrange({});
  }

  fontsChanged(): void {
    this.ruler.forget();
    this.arrange({ jump: true });
  }

  show(lines: readonly ConvertedLine[]): void {
    const next: Placed[] = [];
    this.cut = false;
    for (const [line, { clusters }] of lines.entries()) {
      if (next.length + clusters.length > MOST_BLOCKS) {
        this.cut = true;
        for (const cluster of clusters.slice(0, MOST_BLOCKS - next.length)) next.push({ cluster, line });
        break;
      }
      for (const cluster of clusters) next.push({ cluster, line });
    }
    const { blocks, removed } = reconcile(this.blocks, next);
    const free = Math.max(0, MOST_LEAVING - this.leaving.length);
    for (const b of removed.filter((r) => r.seen && !r.space).slice(0, free)) this.leaving.push({ block: b, gone: 0 });
    this.blocks = blocks;
    this.lines = this.cut ? lines.slice(0, (next[next.length - 1]?.line ?? 0) + 1) : lines;
    if (this.hotBlock && !blocks.includes(this.hotBlock)) this.hotBlock = null;
    this.printTime = null;
    this.arrange({});
  }

  setView(view: View): void {
    this.view = view;
    this.printTime = null;
    this.arrange({ stagger: true });
  }

  /** The copy has already started when this runs. */
  stamp(): void {
    if (this.view !== 'set') {
      this.view = 'set';
      this.arrange({ jump: true });
    }
    for (const b of this.blocks) if (b.seen) settle(b);
    this.leaving = [];
    this.printTime = this.calm.matches ? PRINT_LENGTH : 0;
    this.wake();
  }

  unprint(): void {
    if (this.printTime === null) return;
    this.printTime = null;
    this.wake();
  }

  /** One full turn, to show the four faces. */
  spin(b: Block): void {
    if (!b.solid) return;
    b.toAngle += Math.PI * 2;
    if (this.calm.matches) settle(b);
    this.wake();
  }

  at(x: number, y: number): Block | null {
    if (this.printed) return null;
    const inside = (b: Block): boolean =>
      b.seen && !b.space && x >= b.toX - 2 && x <= b.toX + b.toW + 2 && y >= b.toY - 6 && y <= b.toY + this.layout.height + 6;
    return this.blocks.find(inside) ?? null;
  }

  hold(b: Block | null): void {
    this.heldBlock = b;
    if (b) b.falling = false;
    this.wake();
  }

  wake(): void {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((t) => this.tick(t));
  }

  private margins(width: number): { top: number; bottom: number } {
    const phone = width < PHONE;
    return { top: Math.max(phone ? 56 : 48, this.words.top), bottom: Math.max(phone ? 50 : 46, this.words.bottom) };
  }

  private arrange({ jump = false, stagger = false }): void {
    if (!this.room.width) return;
    this.layout = arrange(this.blocks, this.lines, this.view, this.room, this.ruler.measure);
    const shown = new Set(this.layout.rows.flatMap((r) => r.blocks));
    const straight = jump || this.calm.matches || shown.size > MOST_MOVING;
    let turn = 0;
    for (const b of this.blocks) {
      b.seen = shown.has(b);
      if (!b.seen) {
        b.fresh = true;
        continue;
      }
      b.toAngle = angleFor(b.face, b.fresh ? 0 : b.toAngle);
      const joined = this.view === 'set' && b.cluster.joinedToPrev && !b.space;
      if (joined && !b.joined) b.willClick = true;
      b.joined = joined;
      if (b.fresh) dropIn(b, this.layout.height, Math.min(turn++ * 45, 420));
      else if (stagger) b.wait = Math.min(turn++ * 28, 320);
      if (straight) settle(b);
    }
    this.wake();
  }

  private tick(now: number): void {
    const dt = Math.min(Math.max(0, now - this.last), 34);
    this.last = now;
    let moving = false;
    for (const b of this.blocks) {
      if (b.seen && advance(b, dt, this.room.height, b === this.heldBlock)) moving = true;
    }
    for (const l of this.leaving) l.gone += dt / 170;
    this.leaving = this.calm.matches ? [] : this.leaving.filter((l) => l.gone < 1);
    if (this.leaving.length) moving = true;
    if (this.printTime !== null && this.printTime < PRINT_LENGTH) {
      this.printTime += dt;
      moving = true;
    }
    this.draw();
    this.frame = moving ? requestAnimationFrame((t) => this.tick(t)) : 0;
  }

  private draw(): void {
    const { ctx, room, layout } = this;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, room.width, room.height);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fontKerning = 'none';
    if (this.printTime === null) {
      this.drawLedges();
      this.drawBlocks(0);
      return;
    }
    const lastRow = layout.rows[layout.rows.length - 1];
    const farthest = lastRow && layout.height ? (lastRow.y + layout.height) / layout.height : 0;
    const pose = poseAt(this.printTime, farthest);
    if (!pose.inked) this.drawLedges();
    ctx.translate(0, pose.jolt);
    paintPaper(ctx, layout, room, pose);
    if (!pose.gone) this.drawBlocks(pose.lift);
  }

  /** The line each row of blocks stands on. */
  private drawLedges(): void {
    this.ctx.fillStyle = '#1a141030';
    for (const r of this.layout.rows) {
      if (r.blocks.length) this.ctx.fillRect(0, Math.round(r.y + this.layout.height), this.room.width, 2);
    }
  }

  private drawBlocks(lift: number): void {
    const { ctx, layout, room, heldBlock: held } = this;
    const brush: Brush = { ctx, layout, measure: this.ruler.measure, hot: this.hotBlock };
    const paint = (b: Block, y: number): void => {
      paintBody(brush, b, y);
      paintLetter(brush, b, y);
    };
    const raise = -lift * layout.height;
    const distance = (b: Block): number => Math.abs(b.toX - b.x) + (b.falling ? 1e4 : 0);
    const seen = this.blocks.filter((b) => b.seen && !b.space && b !== held);
    // Still blocks lie flat, so a letter may reach over the seam. Travelling blocks pass over them whole.
    const still = seen.filter((b) => distance(b) < 3);
    const going = seen.filter((b) => distance(b) >= 3).sort((a, b) => distance(a) - distance(b));

    for (const { block, gone } of this.leaving) {
      ctx.globalAlpha = 1 - gone;
      paint(block, block.y + gone * layout.height * 0.5);
    }
    ctx.globalAlpha = 1;
    if (lift < 0.3) for (const b of seen) paintShadow(brush, b, b.y, lift, room.height);
    for (const b of still) paintBody(brush, b, b.y + raise);
    for (const b of still) paintLetter(brush, b, b.y + raise);
    for (const b of going) paint(b, b.y + raise - (b.falling ? 0 : Math.min(layout.height * 0.2, distance(b) * 0.22)));
    for (const b of still) paintClick(brush, b);
    if (held) {
      paintShadow(brush, held, held.y, 0.3, room.height);
      paint(held, held.y);
    }
  }
}
