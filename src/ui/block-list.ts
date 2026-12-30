import type { Block } from './stage/block';
import type { Words } from './i18n/words';

const codePoints = (s: string): string =>
  [...s].map((c) => `U+${(c.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');

export const letterOf = (b: Block): string => b.cluster.base + b.cluster.marks;

/** Shape and character codes, such as "end shape, U+FEFC". */
export function detailsOf(b: Block, words: Words): string {
  const shape = b.solid ? words.shapes[b.cluster.form] : words.asTyped;
  return shape + words.comma + codePoints(b.cluster.drawn);
}

const idOf = (i: number): string => `block-${i}`;

/** A canvas says nothing to a screen reader, so every block also exists as a hidden list item. */
export class BlockList {
  private timer = 0;
  private write: (() => void) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly list: HTMLElement,
  ) {}

  /** Written after a short pause, so that it never slows typing. */
  update(blocks: readonly Block[], words: Words): void {
    this.write = () => this.fill(blocks, words);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.flush(), 200);
  }

  choose(index: number): void {
    if (index < 0) {
      this.canvas.removeAttribute('aria-activedescendant');
      return;
    }
    this.flush();
    this.canvas.setAttribute('aria-activedescendant', idOf(index));
  }

  private flush(): void {
    clearTimeout(this.timer);
    this.write?.();
    this.write = null;
  }

  private fill(blocks: readonly Block[], words: Words): void {
    this.list.replaceChildren(
      ...blocks.map((b, i) => {
        const item = document.createElement('li');
        item.role = 'option';
        item.id = idOf(i);
        item.textContent = letterOf(b) + words.comma + detailsOf(b, words);
        return item;
      }),
    );
    // An empty list box is an error to a screen reader.
    this.canvas.setAttribute('role', blocks.length ? 'listbox' : 'img');
    if (blocks.length) this.canvas.setAttribute('aria-owns', blocks.map((_, i) => idOf(i)).join(' '));
    else this.canvas.removeAttribute('aria-owns');
  }
}
