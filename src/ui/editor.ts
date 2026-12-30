import type { ConvertOptions } from '../core';

const PHONE = matchMedia('(max-width: 820px)');
/** Measuring a very long field costs more than the conversion, and it is at full height anyway. */
const MEASURE_UP_TO = 3000;
const ONE_LINE = 64;

/** The text field and its settings. */
export class Editor {
  constructor(
    private readonly field: HTMLTextAreaElement,
    private readonly form: HTMLFormElement,
    private readonly sample: HTMLSelectElement,
    private readonly changed: () => void,
  ) {}

  get text(): string {
    return this.field.value;
  }

  /** Replace everything. The text is no longer one of the samples. */
  set text(value: string) {
    this.field.value = value;
    this.sample.value = '';
  }

  get options(): ConvertOptions & { breakAt: number } {
    const data = new FormData(this.form);
    const digits = data.get('digits');
    return {
      tashkeel: data.get('tashkeel') !== 'drop',
      digits: digits === 'western' || digits === 'arabic' ? digits : 'keep',
      breakAt: Number(data.get('breakAt')) || 0,
      direction: data.get('direction') === 'ltr' ? 'ltr' : 'rtl',
    };
  }

  breakAt(letters: number): void {
    const select = this.form.elements.namedItem('breakAt');
    if (select instanceof HTMLSelectElement) select.value = String(letters);
  }

  /** Type at the caret without opening a phone's own keyboard. */
  type(value: string): void {
    this.replace(this.field.selectionStart, this.field.selectionEnd, value);
  }

  /** Delete the selection, or the one character before the caret. */
  erase(): void {
    const { selectionStart: start, selectionEnd: end } = this.field;
    if (start !== end) {
      this.replace(start, end, '');
      return;
    }
    const before = [...this.field.value.slice(Math.max(0, start - 2), start)].pop();
    if (before) this.replace(start - before.length, start, '');
  }

  focus(): void {
    this.field.focus();
  }

  /** Grow with the text, up to a limit, and tell the page how much. */
  fit(): void {
    const { field } = this;
    const most = PHONE.matches ? 120 : 152;
    field.style.height = 'auto';
    const wanted = field.value.length > MEASURE_UP_TO ? most : Math.min(field.scrollHeight, most);
    field.style.height = `${wanted}px`;
    const grown = PHONE.matches ? 0 : Math.max(0, field.offsetHeight - ONE_LINE);
    document.documentElement.style.setProperty('--grow', `${grown}px`);
  }

  private replace(start: number, end: number, value: string): void {
    this.field.setRangeText(value, start, end, 'end');
    this.sample.value = '';
    this.changed();
  }
}
