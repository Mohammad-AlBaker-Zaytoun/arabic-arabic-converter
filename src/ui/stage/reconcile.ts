import type { Cluster } from '../../core';
import { dress, newBlock, type Block } from './block';

export interface Placed {
  cluster: Cluster;
  line: number;
}

/** How far ahead to look for a block that only shifted. */
const REACH = 24;

const same = (b: Block | undefined, n: Placed | undefined): boolean =>
  !!b && !!n && b.cluster.base === n.cluster.base && b.cluster.marks === n.cluster.marks;

/**
 * New text, old blocks. Letters before and after the edit keep their block, so they only roll;
 * letters inside the edit reuse a nearby block with the same first letter.
 */
export function reconcile(old: readonly Block[], next: readonly Placed[]): { blocks: Block[]; removed: Block[] } {
  let head = 0;
  while (head < old.length && head < next.length && same(old[head], next[head])) head++;
  let tail = 0;
  const most = Math.min(old.length, next.length) - head;
  while (tail < most && same(old[old.length - 1 - tail], next[next.length - 1 - tail])) tail++;

  const middle = old.slice(head, old.length - tail);
  const reused = new Set<Block>();
  let from = 0;

  const pick = (n: Placed, i: number): Block | undefined => {
    if (i < head) return old[i];
    if (i >= next.length - tail) return old[old.length - (next.length - i)];
    for (let k = from; k < Math.min(middle.length, from + REACH); k++) {
      const b = middle[k];
      if (b && b.cluster.base[0] === n.cluster.base[0]) {
        from = k + 1;
        reused.add(b);
        return b;
      }
    }
    return undefined;
  };

  const blocks = next.map((n, i) => {
    const b = pick(n, i);
    if (!b) return newBlock(n.cluster, n.line);
    dress(b, n.cluster, n.line);
    return b;
  });
  return { blocks, removed: middle.filter((b) => !reused.has(b)) };
}
