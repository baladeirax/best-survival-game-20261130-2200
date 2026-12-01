// Ember Isle's rules: the clock, hunger and health, gathering, building,
// wolves, and the win/lose conditions. No drawing here — render.js does
// that — and no sound: game.js only queues event names in state.events
// for main.js to play.

import { buildWorld, onIsland, ISLAND_CX, ISLAND_CY, SAND_R } from './world.js';
import { clamp, dist, angleTo } from './util.js';

export const DAY_LEN = 150; // seconds per full day/night cycle
export const PLAYER_SPEED = 175;
export const WOLF_SPEED = 126;
export const CAMPFIRE_COST = { wood: 5, stone: 3 };
export const SIGNAL_COST = { wood: 15, stone: 5 };

const HUNGER_DRAIN = 100 / 220; // 100 hunger lasts ~3.5 minutes
const WOLF_HIT = 11;
const SWING_DAMAGE = 34;

/** A fresh game, ready for the title screen. */
export function newGame() {
  const world = buildWorld();
  return {
    mode: 'title', // title | play | over | rescued
    elapsed: 0,
    day: 1,
    phase: 0.08,
    daylight: 1,
    player: { x: ISLAND_CX, y: ISLAND_CY, fx: 0, fy: 1, hp: 100, hunger: 100, walk: 0, moving: false, swingT: 0, swingA: 0, swingCd: 0, hurtT: 0 },
    inv: { wood: 0, stone: 0, berry: 0 },
    world,
    fires: [], // {x, y, kind: 'camp' | 'signal'}
    wolves: [], // {x, y, hp, cd, flee}
    msgs: [], // {text, ttl}
    floats: [], // {x, y, text, ttl, color}
    events: [], // sound names for main.js to play
    kills: 0,
    gathered: 0,
    built: 0,
    gatherTarget: null,
    gatherProg: 0,
    gatherKind: '',
    rescueT: 0,
    spawnT: 0,
    howled: false,
    frozen: false,
    overReason: '',
  };
}

/** Start (or restart) a run from the title / end screens. */
export function startGame(s) {
  const fresh = newGame();
  Object.assign(s, fresh, { mode: 'play' });
  s.events.push('start');
}

function msg(s, text, ttl = 4) {
  s.msgs.push({ text, ttl });
  if (s.msgs.length > 3) s.msgs.shift();
}

function floatText(s, x, y, text, color = '#ffffff') {
  s.floats.push({ x, y, text, ttl: 1.1, color });
}

/** Daylight 0..1 for a cycle phase: bright morning to noon, dusk, then night. */
function daylightAt(phase) {
  if (phase < 0.5) return 1;
  if (phase < 0.6) return 1 - (phase - 0.5) / 0.1;
  if (phase < 0.97) return 0;
  return (phase - 0.97) / 0.03;
}

function nearestGatherable(s) {
  const p = s.player;
  let best = null;
  let bestD = 82;
  const consider = (list, kind) => {
    for (const o of list) {
      if (o.hp <= 0 || (kind === 'bush' && o.regrow > 0)) continue;
      const d = dist(p.x, p.y, o.x, o.y);
      if (d < bestD) { bestD = d; best = o; s.gatherKind = kind; }
    }
  };
  consider(s.world.trees, 'tree');
  consider(s.world.rocks, 'rock');
  consider(s.world.bushes, 'bush');
  return best;
}

function applyGatherHit(s, target) {
  const kind = s.gatherKind;
  target.hp--;
  s.gathered++;
  if (kind === 'tree') {
    s.inv.wood++;
    floatText(s, target.x, target.y - 30, '+1 wood', '#ffd94d');
    s.events.push('chop');
    if (target.hp <= 0) msg(s, 'Tree felled — +3 wood total');
  } else if (kind === 'rock') {
    s.inv.stone++;
    floatText(s, target.x, target.y - 30, '+1 stone', '#cfd6dd');
    s.events.push('chop');
  } else {
    s.inv.berry += 2;
    target.regrow = 40;
    floatText(s, target.x, target.y - 30, '+2 berries', '#ff8fb0');
    s.events.push('pickup');
  }
}

function tryBuild(s, kind) {
  const cost = kind === 'camp' ? CAMPFIRE_COST : SIGNAL_COST;
  const p = s.player;
  if (s.inv.wood < cost.wood || s.inv.stone < cost.stone) {
    msg(s, `Need ${cost.wood} wood + ${cost.stone} stone for a ${kind === 'camp' ? 'campfire' : 'signal fire'} — you have ${s.inv.wood} wood, ${s.inv.stone} stone`);
    s.events.push('deny');
    return;
  }
  const x = p.x + p.fx * 48;
  const y = p.y + p.fy * 48;
  if (!onIsland(x, y)) { msg(s, 'No room to build here — step back from the shore'); return; }
  s.inv.wood -= cost.wood;
  s.inv.stone -= cost.stone;
  s.fires.push({ x, y, kind });
  s.built++;
  s.events.push('build');
  if (kind === 'camp') {
    msg(s, 'Campfire built — its light keeps wolves away and heals you');
  } else {
    msg(s, 'Signal fire lit — rescue is coming!');
    s.rescueT = 4;
  }
}

function spawnWolf(s) {
  const p = s.player;
  for (let tries = 0; tries < 20; tries++) {
    const a = Math.random() * Math.PI * 2;
    const x = ISLAND_CX + Math.cos(a) * (SAND_R - 80);
    const y = ISLAND_CY + Math.sin(a) * (SAND_R - 80);
    if (dist(x, y, p.x, p.y) > 420) {
      s.wolves.push({ x, y, hp: 100, cd: 0, flee: false });
      return;
    }
  }
  s.wolves.push({ x: ISLAND_CX + SAND_R - 90, y: ISLAND_CY, hp: 100, cd: 0, flee: false });
}

function fireNear(s, x, y, r) {
  return s.fires.some((f) => dist(x, y, f.x, f.y) < r);
}

/** One simulation step. `input` carries the keys main.js tracks. */
export function updateGame(s, input, dt) {
  if (s.mode !== 'play' || s.frozen) return;
  dt = Math.min(dt, 0.05);
  s.elapsed += dt;
  s.day = Math.floor(s.elapsed / DAY_LEN) + 1;
  s.phase = (s.elapsed / DAY_LEN) % 1;
  s.daylight = daylightAt(s.phase);

  const p = s.player;

  // --- hunger and health ---
  s.player.hunger = clamp(s.player.hunger - HUNGER_DRAIN * dt, 0, 100);
  if (s.player.hunger <= 0) s.player.hp -= 2 * dt;
  if (fireNear(s, p.x, p.y, 150) && s.player.hunger > 40) {
    s.player.hp = clamp(s.player.hp + 3 * dt, 0, 100);
  }
  if (s.player.hp <= 0) {
    s.player.hp = 0;
    s.mode = 'over';
    s.overReason = `You survived ${s.day - 1} day${s.day - 1 === 1 ? '' : 's'} on Ember Isle.`;
    s.events.push('die');
    return;
  }

  // --- movement ---
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(mx, my);
  if (len > 0) { mx /= len; my /= len; }
  p.moving = len > 0;
  if (p.moving) {
    p.fx = mx; p.fy = my;
    p.walk += dt * 11;
    let nx = p.x + mx * PLAYER_SPEED * dt;
    let ny = p.y + my * PLAYER_SPEED * dt;
    // Stay on the island.
    const dc = dist(nx, ny, ISLAND_CX, ISLAND_CY);
    if (dc > SAND_R - 24) {
      const a = angleTo(ISLAND_CX, ISLAND_CY, nx, ny);
      nx = ISLAND_CX + Math.cos(a) * (SAND_R - 24);
      ny = ISLAND_CY + Math.sin(a) * (SAND_R - 24);
    }
    // Push out of solid trees and rocks.
    const solids = [...s.world.trees, ...s.world.rocks].filter((o) => o.hp > 0);
    for (const o of solids) {
      const d = dist(nx, ny, o.x, o.y);
      const min = 30 * o.size;
      if (d < min && d > 0.01) {
        const a = angleTo(o.x, o.y, nx, ny);
        nx = o.x + Math.cos(a) * min;
        ny = o.y + Math.sin(a) * min;
      }
    }
    p.x = nx; p.y = ny;
  }

  // --- gathering (hold E near a tree, rock or bush) ---
  if (input.gather) {
    const target = nearestGatherable(s);
    if (target) {
      s.gatherTarget = target;
      s.gatherProg += dt / 0.7;
      if (s.gatherProg >= 1) {
        s.gatherProg = 0;
        applyGatherHit(s, target);
      }
    } else {
      s.gatherTarget = null;
      s.gatherProg = 0;
    }
  } else {
    s.gatherTarget = null;
    s.gatherProg = 0;
  }

  // --- attack (Space or click): a short swing toward the aim ---
  p.swingCd = Math.max(0, p.swingCd - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  if (input.attack && p.swingCd <= 0) {
    p.swingCd = 0.45;
    p.swingT = 0.28;
    const aim = input.aimAngle !== null ? input.aimAngle : Math.atan2(p.fy, p.fx);
    p.swingA = aim;
    s.events.push('swing');
    for (const w of s.wolves) {
      const d = dist(p.x, p.y, w.x, w.y);
      if (d > 78) continue;
      let diff = Math.abs(Math.atan2(w.y - p.y, w.x - p.x) - aim);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.1) continue;
      w.hp -= SWING_DAMAGE;
      const ka = angleTo(p.x, p.y, w.x, w.y);
      w.x += Math.cos(ka) * 26;
      w.y += Math.sin(ka) * 26;
      floatText(s, w.x, w.y - 24, '-34', '#ff6b5e');
      if (w.hp <= 0) {
        s.kills++;
        floatText(s, w.x, w.y - 44, 'Wolf driven off!', '#ffd94d');
        s.events.push('kill');
      }
    }
    s.wolves = s.wolves.filter((w) => w.hp > 0);
  }

  // --- eat a berry (Q) ---
  if (input.eat) {
    if (s.inv.berry > 0 && s.player.hunger < 100) {
      s.inv.berry--;
      s.player.hunger = clamp(s.player.hunger + 28, 0, 100);
      s.player.hp = clamp(s.player.hp + 2, 0, 100);
      floatText(s, p.x, p.y - 30, '+28 food', '#ff8fb0');
      s.events.push('eat');
    } else if (s.inv.berry <= 0) {
      msg(s, 'No berries — pick some from the pink bushes');
    }
  }

  // --- building (B campfire, F signal fire) ---
  if (input.buildCamp) tryBuild(s, 'camp');
  if (input.buildSignal) tryBuild(s, 'signal');

  // --- signal fire rescue ---
  if (s.rescueT > 0) {
    s.rescueT -= dt;
    if (s.rescueT <= 0) {
      s.mode = 'rescued';
      s.events.push('win');
      return;
    }
  }

  // --- wolves: they come out at night, fear firelight, flee at dawn ---
  const want = s.daylight < 0.25 ? 2 + Math.min(s.day - 1, 2) : 0;
  if (want > 0) {
    if (!s.howled) { s.howled = true; s.events.push('howl'); }
    s.spawnT -= dt;
    if (s.wolves.length < want && s.spawnT <= 0) {
      spawnWolf(s);
      s.spawnT = 6;
    }
  } else {
    s.howled = false;
  }
  for (const w of s.wolves) {
    w.cd = Math.max(0, w.cd - dt);
    const nearFire = fireNear(s, w.x, w.y, 150);
    let tx;
    let ty;
    if (s.daylight > 0.6 || nearFire) {
      // Daybreak or firelight: run for the treeline.
      const a = angleTo(ISLAND_CX, ISLAND_CY, w.x, w.y);
      tx = ISLAND_CX + Math.cos(a) * (SAND_R + 40);
      ty = ISLAND_CY + Math.sin(a) * (SAND_R + 40);
    } else {
      tx = p.x; ty = p.y;
    }
    const a = angleTo(w.x, w.y, tx, ty);
    const d = dist(w.x, w.y, tx, ty);
    const step = Math.min(WOLF_SPEED * dt, d);
    w.x += Math.cos(a) * step;
    w.y += Math.sin(a) * step;
    if (d < 30 && !nearFire && s.daylight < 0.6 && w.cd <= 0) {
      w.cd = 1.1;
      s.player.hp = clamp(s.player.hp - WOLF_HIT, 0, 100);
      p.hurtT = 0.35;
      const ka = angleTo(w.x, w.y, p.x, p.y);
      p.x += Math.cos(ka) * 22;
      p.y += Math.sin(ka) * 22;
      floatText(s, p.x, p.y - 30, '-11', '#ff6b5e');
      s.events.push('hurt');
    }
  }
  s.wolves = s.wolves.filter((w) => dist(w.x, w.y, ISLAND_CX, ISLAND_CY) < SAND_R + 120);

  // --- bush regrowth ---
  for (const b of s.world.bushes) {
    if (b.hp <= 0 && b.regrow > 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.hp = 1;
    }
  }

  // --- timers ---
  p.hurtT = Math.max(0, p.hurtT - dt);
  for (const m of s.msgs) m.ttl -= dt;
  s.msgs = s.msgs.filter((m) => m.ttl > 0);
  for (const f of s.floats) { f.ttl -= dt; f.y -= 22 * dt; }
  s.floats = s.floats.filter((f) => f.ttl > 0);
}

/** What the HUD's context line should say right now. */
export function objectiveLine(s) {
  if (s.mode !== 'play') return '';
  const hasCamp = s.fires.some((f) => f.kind === 'camp');
  const hasSignal = s.fires.some((f) => f.kind === 'signal');
  if (hasSignal) return 'Signal fire lit — rescue is coming! Hold on.';
  if (!hasCamp) return 'Gather 5 wood + 3 stone, then press B to build a campfire before night.';
  return 'Now gather 15 wood + 5 stone and press F to build a signal fire.';
}

/** The nearest thing E would gather, for the hint line. */
export function gatherHint(s) {
  const t = s.gatherTarget;
  if (!t) return '';
  if (s.gatherKind === 'tree') return 'Hold E — chopping wood…';
  if (s.gatherKind === 'rock') return 'Hold E — mining stone…';
  return 'Hold E — picking berries…';
}
