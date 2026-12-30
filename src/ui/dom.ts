type Kind<T extends Element> = new () => T;

/** An element the page cannot work without, checked once at the start. */
export function part<T extends Element>(selector: string, kind: Kind<T>): T {
  const el = document.querySelector(selector);
  if (!(el instanceof kind)) throw new Error(`The page has no ${selector}`);
  return el;
}

export function button(text: string, press: () => void, className = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  if (className) b.className = className;
  b.addEventListener('click', press);
  return b;
}
