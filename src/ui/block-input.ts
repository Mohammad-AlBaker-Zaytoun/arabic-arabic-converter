import type { Block } from './stage/block';
import type { LightTable } from './stage/light-table';

export interface BlockHooks {
  /** Blocks may be moved and removed only while they stand for the whole text. */
  editable: () => boolean;
  rightToLeft: () => boolean;
  /** The person pointed at a block, or walked to it with the keys. The index is -1 unless it was by keys. */
  chose: (block: Block | null, index: number) => void;
  edited: (blocks: Block[]) => void;
  leftPrint: () => void;
}

interface Drag {
  block: Block;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  moving: boolean;
}

const DRAG_AFTER = 7;

/** Point, tap, drag, or use the keys. */
export class BlockInput {
  private drag: Drag | null = null;
  private picked = -1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly table: LightTable,
    private readonly hooks: BlockHooks,
  ) {
    canvas.addEventListener('pointerdown', (e) => this.press(e));
    canvas.addEventListener('pointermove', (e) => this.point(e));
    canvas.addEventListener('pointerup', () => this.release(true));
    canvas.addEventListener('pointercancel', () => this.release(false));
    canvas.addEventListener('pointerleave', (e) => {
      // A lifted finger also "leaves"; the tapped letter keeps its name on show.
      if (e.pointerType === 'mouse' && !this.drag && this.picked < 0) this.choose(null);
    });
    canvas.addEventListener('blur', () => this.choose(null));
    canvas.addEventListener('keydown', (e) => this.key(e));
  }

  /** New text: nothing is chosen any more. */
  reset(): void {
    this.picked = -1;
  }

  private choose(block: Block | null, index = -1): void {
    this.picked = index;
    this.hooks.chose(block, index);
  }

  private press(e: PointerEvent): void {
    if (e.button !== 0) return;
    if (this.table.printed) {
      this.hooks.leftPrint();
      return;
    }
    const block = this.table.at(e.offsetX, e.offsetY);
    if (block) {
      this.drag = {
        block,
        startX: e.offsetX,
        startY: e.offsetY,
        offsetX: e.offsetX - block.toX,
        offsetY: e.offsetY - block.toY,
        moving: false,
      };
      this.canvas.setPointerCapture(e.pointerId);
    }
    this.choose(block);
  }

  private point(e: PointerEvent): void {
    const { offsetX: x, offsetY: y } = e;
    const { drag } = this;
    if (!drag) {
      const over = this.table.at(x, y);
      if (e.pointerType === 'mouse' && over !== this.table.hot) this.choose(over);
      return;
    }
    if (!drag.moving) {
      if (Math.hypot(x - drag.startX, y - drag.startY) <= DRAG_AFTER || !this.hooks.editable()) return;
      drag.moving = true;
      this.table.hold(drag.block);
      this.canvas.classList.add('held');
    }
    const { block } = drag;
    const follow = (): void => {
      block.x = x - drag.offsetX;
      block.y = y - drag.offsetY;
    };
    follow();
    const target = this.passed(block, y);
    if (target && this.move(block, this.table.blocks.indexOf(target))) {
      follow();
      this.choose(block);
    }
    this.table.wake();
  }

  /** The block whose middle the held one has just crossed. */
  private passed(held: Block, y: number): Block | undefined {
    const centre = held.x + held.w / 2;
    const over = this.table.blocks.find(
      (o) =>
        o !== held &&
        o.seen &&
        centre > o.toX &&
        centre < o.toX + o.toW &&
        y > o.toY - 20 &&
        y < o.toY + this.table.blockHeight + 20,
    );
    if (!over) return undefined;
    const middle = over.toX + over.toW / 2;
    return (over.toX > held.toX ? centre > middle : centre < middle) ? over : undefined;
  }

  private release(tapped: boolean): void {
    const { drag } = this;
    if (!drag) return;
    this.drag = null;
    this.canvas.classList.remove('held');
    this.table.hold(null);
    if (tapped && !drag.moving) this.table.spin(drag.block);
  }

  /** Move a block inside its own line of text. */
  private move(block: Block, to: number): boolean {
    const blocks = [...this.table.blocks];
    const from = blocks.indexOf(block);
    if (from < 0 || blocks[to]?.line !== block.line) return false;
    blocks.splice(from, 1);
    blocks.splice(to, 0, block);
    this.table.blocks = blocks;
    this.hooks.edited(blocks);
    return true;
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey) return;
    if (this.table.printed) {
      if (e.key !== 'Escape' && !e.key.startsWith('Arrow')) return;
      e.preventDefault();
      this.hooks.leftPrint();
      return;
    }
    const seen = this.table.visible;
    if (!seen.length) return;
    const chosen = seen[this.picked] as Block | undefined;
    const forward = this.hooks.rightToLeft() ? 'ArrowLeft' : 'ArrowRight';
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? (e.key === forward ? 1 : -1) : 0;
    const last = seen.length - 1;

    if (step && e.altKey) {
      if (chosen && this.hooks.editable() && this.move(chosen, this.table.blocks.indexOf(chosen) + step)) {
        this.choose(chosen, this.table.visible.indexOf(chosen));
      }
    } else if (step) {
      this.walk(seen, this.picked < 0 ? (step > 0 ? 0 : last) : this.picked + step);
    } else if (e.key === 'Home') {
      this.walk(seen, 0);
    } else if (e.key === 'End') {
      this.walk(seen, last);
    } else if ((e.key === 'Enter' || e.key === ' ') && chosen) {
      this.table.spin(chosen);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && chosen && this.hooks.editable()) {
      const at = this.picked;
      this.hooks.edited(this.table.blocks.filter((b) => b !== chosen));
      const left = this.table.visible;
      if (left.length) this.walk(left, at);
    } else {
      return;
    }
    e.preventDefault();
  }

  private walk(seen: readonly Block[], to: number): void {
    const index = Math.max(0, Math.min(seen.length - 1, to));
    this.choose(seen[index], index);
  }
}
