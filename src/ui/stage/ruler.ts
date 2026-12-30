/** Measures of one piece of text at a font size of 1. Any other size is one multiplication. */
export interface Ink {
  width: number;
  /** Ink above and below the baseline. */
  up: number;
  down: number;
  /** Ink that sticks out past the left and right end of the text, usually a vowel. */
  spillLeft: number;
  spillRight: number;
}

export type Measure = (text: string, rtl: boolean) => Ink;

export const FAMILY = 'Kufi, Vazirmatn, sans-serif';
export const fontOf = (size: number): string => `800 ${size}px ${FAMILY}`;

const SIZE = 100;

export class Ruler {
  private readonly known = new Map<string, Ink>();

  constructor(private readonly ctx: CanvasRenderingContext2D) {}

  /** Call when a font arrives: earlier measures belong to the fallback font. */
  forget(): void {
    this.known.clear();
  }

  readonly measure: Measure = (text, rtl) => {
    const key = (rtl ? 'r' : 'l') + text;
    const known = this.known.get(key);
    if (known) return known;
    const { ctx } = this;
    ctx.font = fontOf(SIZE);
    ctx.fontKerning = 'none';
    ctx.textAlign = 'left';
    ctx.direction = rtl ? 'rtl' : 'ltr';
    const m = ctx.measureText(text);
    const ink: Ink = {
      width: m.width / SIZE,
      up: m.actualBoundingBoxAscent / SIZE,
      down: m.actualBoundingBoxDescent / SIZE,
      spillLeft: Math.max(0, m.actualBoundingBoxLeft) / SIZE,
      spillRight: Math.max(0, m.actualBoundingBoxRight - m.width) / SIZE,
    };
    this.known.set(key, ink);
    return ink;
  };
}
