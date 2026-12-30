import type { HelpSection } from './i18n/words';

/** Id of the heading above the pasting advice: the third section in every language. */
export const WHERE_TO_PASTE = 'help-2';

const LINK = /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g;

/** Plain text with `[text](address)` links, as page nodes. */
function fill<T extends HTMLElement>(el: T, text: string): T {
  let at = 0;
  for (const match of text.matchAll(LINK)) {
    const [whole, label = '', address = ''] = match;
    const a = document.createElement('a');
    a.href = address;
    a.textContent = label;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    el.append(text.slice(at, match.index), a);
    at = match.index + whole.length;
  }
  el.append(text.slice(at));
  return el;
}

/** The first section is the title of the dialog; the others are smaller headings. */
export function helpNodes(sections: readonly HelpSection[]): Node[] {
  return sections.flatMap((s, i) => {
    const heading = document.createElement(i ? 'h3' : 'h2');
    heading.textContent = s.title;
    heading.id = i ? `help-${i}` : 'info-title';
    const paragraphs = (texts: string[] = []): HTMLElement[] => texts.map((t) => fill(document.createElement('p'), t));
    const nodes: Node[] = [heading, ...paragraphs(s.before)];
    if (s.list) {
      const ul = document.createElement('ul');
      ul.append(...s.list.map((t) => fill(document.createElement('li'), t)));
      nodes.push(ul);
    }
    return [...nodes, ...paragraphs(s.after)];
  });
}
