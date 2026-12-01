// Small helpers shared by the game: a seeded random generator so every run
// builds the same island, plus the math bits the other modules lean on.

/** mulberry32: a tiny deterministic PRNG. Seed it once per island. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random number in [min, max) from a seeded generator. */
export function rand(rng, min, max) {
  return min + rng() * (max - min);
}

/** Random integer in [min, max] from a seeded generator. */
export function randInt(rng, min, max) {
  return Math.floor(rand(rng, min, max + 1));
}

/** Pick one item from an array with a seeded generator. */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Smoothstep 0..1 between edge0 and edge1. */
export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Angle from (ax,ay) to (bx,by). */
export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
