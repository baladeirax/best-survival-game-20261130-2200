// The island itself: one seeded generation pass lays out the land, the
// trees, rocks and berry bushes, and the decorative grass and flowers.
// Everything is placed once at load, so the world is identical every run.

import { mulberry32, rand, randInt, dist } from './util.js';

export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const ISLAND_CX = 1200;
export const ISLAND_CY = 900;
export const LAND_R = 860; // grass ends here
export const SAND_R = 960; // sand ring ends here, water beyond

/** Build the whole island from a fixed seed. */
export function buildWorld(seed = 20261201) {
  const rng = mulberry32(seed);
  const trees = [];
  const rocks = [];
  const bushes = [];
  const flowers = [];
  const grassPatches = [];

  // A point on land, at least `minR` from the island centre and inside
  // the grass, with a little jitter so nothing lines up in rows.
  const landPoint = (minR = 90) => {
    for (let tries = 0; tries < 60; tries++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * (LAND_R - 70);
      const x = ISLAND_CX + Math.cos(a) * r;
      const y = ISLAND_CY + Math.sin(a) * r;
      if (dist(x, y, ISLAND_CX, ISLAND_CY) < minR) continue;
      return { x, y };
    }
    return { x: ISLAND_CX + 200, y: ISLAND_CY };
  };

  const farEnough = (list, x, y, gap) =>
    list.every((o) => dist(o.x, o.y, x, y) > gap);

  for (let i = 0; i < 58; i++) {
    const p = landPoint(120);
    if (!farEnough(trees, p.x, p.y, 52) || !farEnough(rocks, p.x, p.y, 40)) continue;
    trees.push({ x: p.x, y: p.y, hp: 3, maxHp: 3, size: rand(rng, 0.85, 1.25), sway: rng() * Math.PI * 2 });
  }
  for (let i = 0; i < 30; i++) {
    const p = landPoint(120);
    if (!farEnough(rocks, p.x, p.y, 58) || !farEnough(trees, p.x, p.y, 44)) continue;
    rocks.push({ x: p.x, y: p.y, hp: 3, maxHp: 3, size: rand(rng, 0.8, 1.3), rot: rng() * Math.PI });
  }
  for (let i = 0; i < 24; i++) {
    const p = landPoint(120);
    if (!farEnough(bushes, p.x, p.y, 60) || !farEnough(trees, p.x, p.y, 40)) continue;
    bushes.push({ x: p.x, y: p.y, hp: 1, maxHp: 1, size: rand(rng, 0.9, 1.2), regrow: 0 });
  }
  for (let i = 0; i < 90; i++) {
    const p = landPoint(60);
    flowers.push({ x: p.x, y: p.y, color: ['#ff8fb0', '#ffd94d', '#c9a7ff', '#ffffff'][randInt(rng, 0, 3)] });
  }
  // Darker grass blobs so the ground is not one flat colour.
  for (let i = 0; i < 46; i++) {
    const p = landPoint(40);
    grassPatches.push({ x: p.x, y: p.y, r: rand(rng, 40, 130), shade: rng() < 0.5 ? 'rgba(0,60,0,0.10)' : 'rgba(255,255,120,0.07)' });
  }

  return { trees, rocks, bushes, flowers, grassPatches };
}

/** True when (x, y) is on dry land (inside the grass circle). */
export function onLand(x, y) {
  return dist(x, y, ISLAND_CX, ISLAND_CY) <= LAND_R;
}

/** True when (x, y) is on the island at all (grass or sand). */
export function onIsland(x, y) {
  return dist(x, y, ISLAND_CX, ISLAND_CY) <= SAND_R;
}
