import { shapesOf, type Cluster } from '../../core';

const JOINER = '\u200D';
const NON_JOINER = '\u200C';

/** The lam-alef block uses its second face to show lam and alef still apart. */
export const APART = 1;

/** One letter on the table: a bar with four faces that rolls until the right one is up. */
export interface Block {
  cluster: Cluster;
  /** Index of the output line it belongs to. */
  line: number;
  /** Text on each face: alone, start, middle, end. Letters that never change have one face. */
  faces: readonly string[];
  /** Has faces to roll. English, digits and signs do not. */
  solid: boolean;
  /** Drawn as a light block: left as typed. */
  pale: boolean;
  space: boolean;

  /** Where it is now. Angles are in radians, one face every quarter turn. */
  x: number;
  y: number;
  w: number;
  angle: number;
  /** Where it is going. */
  toX: number;
  toY: number;
  toW: number;
  toAngle: number;
  /** Free space, in font sizes, left of the letter so that a vowel does not hang off the block. */
  padLeft: number;
  face: number;

  rollSpeed: number;
  fallSpeed: number;
  wait: number;
  flash: number;
  /** Not placed yet: it will fall in from above. */
  fresh: boolean;
  falling: boolean;
  joined: boolean;
  /** Flash the seam as soon as it arrives. */
  willClick: boolean;
  seen: boolean;
}

export function facesOf(c: Cluster): string[] {
  const shapes = c.arabic ? shapesOf(c.base) : undefined;
  if (!shapes) return [c.arabic ? c.base + c.marks : c.drawn];
  if (c.ligature) {
    const [lam = '', alef = ''] = c.base;
    const first = lam + c.lamMarks;
    const second = alef + c.alefMarks;
    return [first + second, second + NON_JOINER + first, '', JOINER + first + second];
  }
  const letter = c.base + c.marks;
  return [
    letter,
    shapes[1] ? letter + JOINER : '',
    shapes[2] ? JOINER + letter + JOINER : '',
    shapes[3] ? JOINER + letter : '',
  ];
}

export function newBlock(cluster: Cluster, line: number): Block {
  const block: Block = {
    cluster, line, faces: [], solid: false, pale: false, space: false,
    x: 0, y: 0, w: 0, angle: 0, toX: 0, toY: 0, toW: 0, toAngle: 0, padLeft: 0, face: 0,
    rollSpeed: 0, fallSpeed: 0, wait: 0, flash: 0,
    fresh: true, falling: false, joined: false, willClick: false, seen: false,
  };
  dress(block, cluster, line);
  return block;
}

/** Give a block its letter, keeping its place and motion. */
export function dress(block: Block, cluster: Cluster, line: number): void {
  block.cluster = cluster;
  block.line = line;
  block.faces = facesOf(cluster);
  block.space = /^\s$/.test(cluster.base) || !block.faces[0];
  block.solid = cluster.arabic && !!shapesOf(cluster.base);
  block.pale = /\p{N}/u.test(cluster.base) || (!cluster.arabic && /\p{L}/u.test(cluster.base));
}

/** Put a block straight on its target. */
export function settle(b: Block): void {
  b.x = b.toX;
  b.y = b.toY;
  b.w = b.toW;
  b.angle = b.toAngle;
  b.rollSpeed = b.fallSpeed = b.wait = b.flash = 0;
  b.falling = b.willClick = false;
}
