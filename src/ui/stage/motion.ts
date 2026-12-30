import type { Block } from './block';

export const QUARTER = Math.PI / 2;

/** The angle that brings a face up, going the short way round from where the block is now. */
export function angleFor(face: number, from: number): number {
  const now = from / QUARTER;
  let to = face;
  while (to < now - 2) to += 4;
  while (to > now + 2) to -= 4;
  return to * QUARTER;
}

/** Lift the block above the table. It falls in after `wait` milliseconds. */
export function dropIn(b: Block, height: number, wait: number): void {
  b.x = b.toX;
  b.w = b.toW;
  b.y = -height * 1.3;
  b.angle = b.fallSpeed = b.rollSpeed = 0;
  b.falling = true;
  b.wait = wait;
  b.fresh = false;
}

/** Move one block by `dt` milliseconds. Returns true while it still moves. */
export function advance(b: Block, dt: number, tableHeight: number, held: boolean): boolean {
  if (b.wait > 0) {
    b.wait -= dt;
    return true;
  }
  const ease = 1 - Math.exp(-dt / 55);
  const seconds = dt / 1000;
  b.w += (b.toW - b.w) * ease;
  if (!held) {
    b.x += (b.toX - b.x) * ease;
    if (b.falling) fall(b, seconds, tableHeight);
    else b.y += (b.toY - b.y) * ease;
  }
  if (!b.falling) roll(b, seconds);

  const distance = Math.abs(b.toX - b.x) + Math.abs(b.toY - b.y) + Math.abs(b.toW - b.w);
  const turning = Math.abs(b.toAngle - b.angle) + Math.abs(b.rollSpeed);
  let moving = held || distance >= 0.4 || turning >= 0.02;
  if (!moving) {
    b.x = b.toX;
    b.y = b.toY;
    b.w = b.toW;
    b.angle = b.toAngle;
    b.rollSpeed = 0;
    if (b.willClick) {
      b.willClick = false;
      b.flash = 1;
    }
  }
  if (b.flash > 0) {
    b.flash = Math.max(0, b.flash - dt / 260);
    moving = true;
  }
  return moving;
}

function fall(b: Block, seconds: number, tableHeight: number): void {
  b.fallSpeed += tableHeight * 16 * seconds;
  b.y += b.fallSpeed * seconds;
  if (b.y < b.toY) return;
  b.y = b.toY;
  if (b.fallSpeed > tableHeight * 0.9) {
    b.fallSpeed *= -0.16; // one small bounce
  } else {
    b.fallSpeed = 0;
    b.falling = false;
  }
}

/** A damped spring, in two half steps so that it stays calm on slow frames. */
function roll(b: Block, seconds: number): void {
  for (let i = 0; i < 2; i++) {
    b.rollSpeed += (((b.toAngle - b.angle) * 420 - b.rollSpeed * 30) * seconds) / 2;
    b.angle += (b.rollSpeed * seconds) / 2;
  }
}
