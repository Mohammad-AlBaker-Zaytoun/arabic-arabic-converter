/** Runs inside the page: things that stick out, or words that cover each other. */
export function misfits() {
  const box = (s) => document.querySelector(s).getBoundingClientRect();
  const cut = [...document.querySelectorAll('button,select,p,legend,label,h1,summary,i,#letters span')]
    .filter((e) => e.offsetParent && !e.closest('.sr'))
    .filter((e) => {
      const r = e.getBoundingClientRect();
      const clipped = e.matches('button,h1') && !e.closest('#letters') && e.scrollWidth > e.clientWidth + 2;
      return r.width > 1 && (r.left < -1 || r.right > innerWidth + 1 || clipped);
    })
    .map((e) => e.textContent.trim().slice(0, 20));
  const over = (a, b) =>
    a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const foot = box('.foot');
  return {
    wide: document.documentElement.scrollWidth > innerWidth,
    cut,
    covered: over(box('.top'), foot) || foot.bottom > box('#stage').bottom || over(box('.switch'), box('#partly')),
    stampBelow: box('#stamp').bottom > innerHeight,
  };
}

/** Runs inside the page: the whole output is selected, ready to be copied by hand. */
export function outputSelected() {
  const o = document.querySelector('#output');
  return document.activeElement === o && o.value.length > 0 && o.selectionStart === 0 && o.selectionEnd === o.value.length;
}
