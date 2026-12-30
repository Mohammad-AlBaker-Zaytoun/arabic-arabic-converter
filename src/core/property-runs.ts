/** Code points below this are looked up directly; the few above by search. */
const DIRECT = 0x20000;

/** Reads "length in base 36, then a letter" runs. The result gives the letter's character code. */
export function readRuns(runs: string): (codePoint: number) => number {
  const direct = new Uint8Array(DIRECT);
  const starts: number[] = [];
  const values: number[] = [];
  let at = 0;
  for (const [, length, letter] of runs.matchAll(/([0-9a-z]+)([A-Z])/g)) {
    const value = letter.charCodeAt(0);
    const end = at + Number.parseInt(length, 36);
    direct.fill(value, at, Math.min(end, DIRECT));
    starts.push(at);
    values.push(value);
    at = end;
  }
  return (codePoint) => {
    if (codePoint < DIRECT) return direct[codePoint];
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (starts[middle] <= codePoint) low = middle;
      else high = middle - 1;
    }
    return values[low];
  };
}
