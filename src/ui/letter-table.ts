import { shapesOf, type ConvertedLine } from '../core';
import type { Block } from './stage/block';
import type { View } from './stage/layout';
import { button } from './dom';
import { MARKS, SIGNS, type Words } from './i18n/words';

const LAM_ALEF = 'لا';
const LETTERS = [...'ابتثجحخدذرزسشصضطظعغفقكلمنهوي', LAM_ALEF, ...'ءأإآؤئةى'];
const MORE_LETTERS = [...'پچژگکیڤٹڈڑے'];
const NON_JOINER = '\u200C';
const JOINER = '\u200D';
/** Letters outside the table get a column of their own while they are in use, up to this many. */
const MOST_COLUMNS = 46;

export interface TableKeys {
  type: (text: string) => void;
  erase: () => void;
}

const columnOf = (b: { base: string; ligature: boolean }): string => (b.ligature ? LAM_ALEF : b.base);

/** The joiner asks the font for the real joined shape. */
function shapeText(letter: string, form: number): string {
  if (!shapesOf(letter)?.[form]) return '';
  return (form > 1 ? JOINER : '') + letter + (form === 1 || form === 2 ? JOINER : '');
}

/** Every letter with its four shapes. It lights up what the text uses, and it is the keyboard. */
export class LetterTable {
  private readonly columns = new Map<string, HTMLButtonElement>();
  /** For each letter in the text, the shapes it takes, as bits. */
  private used = new Map<string, number>();

  constructor(
    private readonly letters: HTMLElement,
    private readonly small: HTMLElement,
    private readonly keys: TableKeys,
  ) {
    for (const l of LETTERS) this.addColumn(l);
    // Pressing a key must not take the caret, or close a phone's own keyboard.
    for (const box of [letters, small]) box.addEventListener('mousedown', (e) => e.preventDefault());
  }

  translate(words: Words): void {
    const named = (face: string, value: string, name: string): HTMLButtonElement => {
      const b = button(face, () => this.keys.type(value));
      b.setAttribute('aria-label', name);
      b.title = name;
      return b;
    };
    this.small.replaceChildren(
      ...MORE_LETTERS.map((l) => button(l, () => this.keys.type(l))),
      ...MARKS.map((m, i) => named(`ـ${m}`, m, words.marks[i] ?? '')),
      ...SIGNS.map((s, i) => named(s, s, words.signs[i] ?? '')),
      button(words.noJoin, () => this.keys.type(NON_JOINER), 'word'),
      button(words.space, () => this.keys.type(' '), 'word'),
      button(words.back, () => this.keys.erase(), 'word'),
    );
  }

  /** Remember which shapes the text uses. Call `light` to show them. */
  count(lines: readonly ConvertedLine[], view: View): void {
    this.used = new Map();
    for (const { clusters } of lines) {
      for (const c of clusters) {
        if (!c.arabic || !shapesOf(c.base)) continue;
        const key = columnOf(c);
        this.used.set(key, (this.used.get(key) ?? 0) | (1 << (view === 'broken' ? 0 : c.form)));
      }
    }
    for (const [letter, column] of this.columns) {
      if (LETTERS.includes(letter) || this.used.has(letter)) continue;
      column.remove();
      this.columns.delete(letter);
    }
    for (const letter of this.used.keys()) {
      if (!this.columns.has(letter) && this.columns.size < MOST_COLUMNS) this.addColumn(letter);
    }
  }

  light(hot: Block | null): void {
    for (const [letter, column] of this.columns) {
      const shapes = this.used.get(letter) ?? 0;
      const isHot = !!hot && columnOf(hot.cluster) === letter;
      [...column.children].forEach((cell, form) => {
        cell.classList.toggle('on', !!(shapes & (1 << form)));
        cell.classList.toggle('hot', isHot && hot.cluster.form === form);
      });
    }
  }

  private addColumn(letter: string): void {
    const b = button('', () => this.keys.type(letter));
    b.setAttribute('aria-label', letter);
    b.lang = 'ar';
    b.dataset['l'] = letter;
    for (let form = 0; form < 4; form++) {
      const cell = document.createElement('span');
      cell.textContent = shapeText(letter, form);
      b.append(cell);
    }
    this.columns.set(letter, b);
    this.letters.append(b);
  }
}
