export interface Action {
  label: string;
  run: () => void;
}

/** The line under the blocks that says what is going on, with up to two things to press. */
export class Report {
  constructor(
    private readonly line: HTMLElement,
    private readonly actions: HTMLElement,
    private readonly spoken: HTMLElement,
  ) {}

  say(message: string, ...actions: Action[]): void {
    this.line.textContent = message;
    this.offer(actions);
  }

  /** A letter in larger type, then what it is. */
  describe(letter: string, details: string): void {
    const big = document.createElement('bdi');
    big.textContent = letter;
    this.line.replaceChildren(big, ` ${details}`);
    this.offer([]);
  }

  /** Read aloud by screen readers. Kept apart, so that typing is not interrupted by every count. */
  announce(message: string): void {
    this.spoken.textContent = '';
    requestAnimationFrame(() => {
      this.spoken.textContent = message;
    });
  }

  private offer(actions: Action[]): void {
    const old = [...this.actions.children];
    const unchanged = old.length === actions.length && old.every((b, i) => b.textContent === actions[i]?.label);
    // Keep the same buttons when nothing changed, so that focus is not lost.
    const buttons = actions.map((a, i) => {
      const kept = unchanged ? old[i] : undefined;
      const b = kept instanceof HTMLButtonElement ? kept : document.createElement('button');
      b.type = 'button';
      b.textContent = a.label;
      b.onclick = a.run;
      return b;
    });
    if (!unchanged) this.actions.replaceChildren(...buttons);
  }
}
