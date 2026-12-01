// Every pixel of Ember Isle: the island, the trees and fires, the wolves,
// the player, the night lightmap, and the HUD. Reads the state game.js
// owns; draws nothing it does not know. `now` drives the gentle animation
// (waves, flames) and is frozen for screenshots.

import { WORLD_W, WORLD_H, ISLAND_CX, ISLAND_CY, LAND_R, SAND_R } from './world.js';
import { clamp, dist } from './util.js';
import { objectiveLine, gatherHint } from './game.js';

export const VIEW_W = 960;
export const VIEW_H = 600;

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW_W;
lightCanvas.height = VIEW_H;
const lightCtx = lightCanvas.getContext('2d');

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0.01) {
    roundRect(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, 4);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
}

function drawTree(ctx, t, now) {
  const sway = Math.sin(now * 0.8 + t.sway) * 2 * t.size;
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(t.x - 4 * t.size, t.y - 6, 8 * t.size, 16 * t.size);
  ctx.fillStyle = '#3f7d2e';
  ctx.beginPath(); ctx.arc(t.x + sway, t.y - 22 * t.size, 17 * t.size, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4c9440';
  ctx.beginPath(); ctx.arc(t.x + sway - 10 * t.size, t.y - 10 * t.size, 12 * t.size, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(t.x + sway + 10 * t.size, t.y - 10 * t.size, 12 * t.size, 0, Math.PI * 2); ctx.fill();
  if (t.hp < t.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(t.x - 14, t.y - 44 * t.size, 28, 5);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(t.x - 13, t.y - 43 * t.size, 26 * (t.hp / t.maxHp), 3);
  }
}

function drawRock(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.rot);
  ctx.fillStyle = '#8b939c';
  ctx.beginPath();
  ctx.moveTo(-14 * r.size, 8 * r.size);
  ctx.lineTo(-10 * r.size, -8 * r.size);
  ctx.lineTo(6 * r.size, -12 * r.size);
  ctx.lineTo(15 * r.size, 2 * r.size);
  ctx.lineTo(8 * r.size, 10 * r.size);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#aab2bb';
  ctx.beginPath();
  ctx.moveTo(-8 * r.size, -6 * r.size);
  ctx.lineTo(2 * r.size, -10 * r.size);
  ctx.lineTo(8 * r.size, -2 * r.size);
  ctx.lineTo(-2 * r.size, 2 * r.size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  if (r.hp < r.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(r.x - 14, r.y - 24 * r.size, 28, 5);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(r.x - 13, r.y - 23 * r.size, 26 * (r.hp / r.maxHp), 3);
  }
}

function drawBush(ctx, b, now) {
  ctx.fillStyle = '#2e6b2a';
  ctx.beginPath(); ctx.arc(b.x, b.y, 15 * b.size, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a8540';
  ctx.beginPath(); ctx.arc(b.x - 7 * b.size, b.y - 4, 9 * b.size, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + 7 * b.size, b.y - 3, 9 * b.size, 0, Math.PI * 2); ctx.fill();
  if (b.hp > 0) {
    ctx.fillStyle = '#ff5f7e';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + now * 0.2;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * 8 * b.size, b.y + Math.sin(a) * 5 * b.size - 2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function flame(ctx, x, y, size, now, seed) {
  const f = Math.sin(now * 9 + seed) * 0.25 + Math.sin(now * 23 + seed * 2) * 0.12;
  const h = size * (1 + f * 0.35);
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.55, y);
  ctx.quadraticCurveTo(x - size * 0.7, y - h * 0.7, x, y - h);
  ctx.quadraticCurveTo(x + size * 0.7, y - h * 0.7, x + size * 0.55, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.3, y);
  ctx.quadraticCurveTo(x - size * 0.35, y - h * 0.5, x, y - h * 0.62);
  ctx.quadraticCurveTo(x + size * 0.35, y - h * 0.5, x + size * 0.3, y);
  ctx.closePath();
  ctx.fill();
}

function drawFire(ctx, f, now) {
  const big = f.kind === 'signal';
  const r = big ? 30 : 20;
  // Stone ring.
  ctx.fillStyle = '#7d838a';
  for (let i = 0; i < (big ? 10 : 8); i++) {
    const a = (i / (big ? 10 : 8)) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.7, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(f.x - 12, f.y + 4); ctx.lineTo(f.x + 12, f.y - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(f.x - 12, f.y - 4); ctx.lineTo(f.x + 12, f.y + 4); ctx.stroke();
  flame(ctx, f.x, f.y - 2, big ? 22 : 14, now, f.x * 0.01 + f.y * 0.013);
  if (big) {
    // Signal smoke, rising grey puffs.
    ctx.fillStyle = 'rgba(200,200,200,0.35)';
    for (let i = 0; i < 4; i++) {
      const t = ((now * 0.35 + i * 0.25) % 1);
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(i * 2.4) * 8 - t * 14, f.y - 30 - t * 90, 6 + t * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWolf(ctx, w, now) {
  const moving = true;
  const bob = moving ? Math.sin(now * 10 + w.x) * 1.5 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(w.x, w.y + 12, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6f7680';
  ctx.beginPath(); ctx.ellipse(w.x, w.y + bob, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(w.x + 18, w.y - 6 + bob, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5c636d';
  ctx.beginPath(); ctx.moveTo(w.x + 12, w.y - 12 + bob); ctx.lineTo(w.x + 15, w.y - 22 + bob); ctx.lineTo(w.x + 20, w.y - 12 + bob); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w.x + 20, w.y - 12 + bob); ctx.lineTo(w.x + 24, w.y - 22 + bob); ctx.lineTo(w.x + 27, w.y - 11 + bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath(); ctx.arc(w.x + 21, w.y - 7 + bob, 2, 0, Math.PI * 2); ctx.fill();
  // At night the eyes glow, so the threat reads even in the dark.
  if (now !== undefined) {
    ctx.fillStyle = 'rgba(255,80,60,0.9)';
    ctx.beginPath(); ctx.arc(w.x + 21, w.y - 7 + bob, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(w.x + 21, w.y - 7 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#6f7680';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(w.x - 20, w.y + bob); ctx.quadraticCurveTo(w.x - 32, w.y - 6 + bob, w.x - 26, w.y - 14 + bob); ctx.stroke();
  if (w.hp < 100) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(w.x - 16, w.y - 30, 32, 5);
    ctx.fillStyle = '#ff6b5e';
    ctx.fillRect(w.x - 15, w.y - 29, 30 * (w.hp / 100), 3);
  }
}

function drawPlayer(ctx, p, now) {
  const bob = p.moving ? Math.abs(Math.sin(p.walk)) * 3 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 14, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Legs.
  ctx.fillStyle = '#4a3b2a';
  const step = p.moving ? Math.sin(p.walk) * 5 : 0;
  ctx.fillRect(p.x - 8, p.y + 4 - bob + step * 0.4, 6, 10);
  ctx.fillRect(p.x + 2, p.y + 4 - bob - step * 0.4, 6, 10);
  // Torso (orange shirt) and arms.
  ctx.fillStyle = p.hurtT > 0 ? '#ff8a7a' : '#e8712a';
  ctx.beginPath(); ctx.arc(p.x, p.y - 2 - bob, 11, 0, Math.PI * 2); ctx.fill();
  // Head and straw hat.
  ctx.fillStyle = '#e8b06a';
  ctx.beginPath(); ctx.arc(p.x, p.y - 16 - bob, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e3c565';
  ctx.beginPath(); ctx.ellipse(p.x, p.y - 20 - bob, 12, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.x, p.y - 21 - bob, 6.5, Math.PI, 0); ctx.fill();
  // Facing tick.
  ctx.fillStyle = '#2c2118';
  ctx.beginPath(); ctx.arc(p.x + p.fx * 5, p.y - 16 - bob + p.fy * 3, 1.8, 0, Math.PI * 2); ctx.fill();
  // Swing arc while attacking.
  if (p.swingT > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 4, 44, p.swingA - 0.9, p.swingA + 0.9);
    ctx.stroke();
  }
}

function drawNight(ctx, s, cam) {
  const dark = (1 - s.daylight) * 0.66;
  if (dark <= 0.01) return;
  const lc = lightCtx;
  lc.clearRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'source-over';
  lc.fillStyle = `rgba(5,10,32,${dark.toFixed(3)})`;
  lc.fillRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'destination-out';
  const hole = (wx, wy, r) => {
    const sx = wx - cam.x;
    const sy = wy - cam.y;
    const g = lc.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.beginPath(); lc.arc(sx, sy, r, 0, Math.PI * 2); lc.fill();
  };
  hole(s.player.x, s.player.y, 150);
  for (const f of s.fires) hole(f.x, f.y, f.kind === 'signal' ? 280 : 200);
  ctx.drawImage(lightCanvas, 0, 0);
}

function drawHud(ctx, s) {
  const p = s.player;
  // Day + clock.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, 12, 12, 200, 66, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const clockIcon = s.daylight > 0.5 ? '☀' : '☾';
  ctx.fillText(`DAY ${s.day}  ${clockIcon}`, 22, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(22, 42, 180, 6);
  ctx.fillStyle = s.daylight > 0.5 ? '#ffd94d' : '#9db8ff';
  ctx.fillRect(22, 42, 180 * s.phase, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(s.daylight > 0.5 ? 'Daytime — gather & build' : 'Night — wolves are out', 22, 68);
  // Health and hunger bars.
  bar(ctx, 12, 86, 200, 20, p.hp / 100, '#e5484d', `HP ${Math.ceil(p.hp)}`);
  bar(ctx, 12, 112, 200, 20, p.hunger / 100, '#f5a623', `FOOD ${Math.ceil(p.hunger)}`);
  // Inventory chips, top right.
  const chips = [
    ['WOOD', s.inv.wood, '#b07a3a'],
    ['STONE', s.inv.stone, '#9aa3ad'],
    ['BERRY', s.inv.berry, '#ff5f7e'],
  ];
  let cx = VIEW_W - 12;
  for (const [label, n, color] of chips) {
    const w = 92;
    cx -= w + 8;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, cx, 12, w, 26, 7);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(cx + 9, 21, 10, 10);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${label} ${n}`, cx + 25, 26);
  }
  // Objective + context hint, bottom centre.
  const obj = objectiveLine(s);
  const hint = gatherHint(s);
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const lines = hint ? [obj, hint] : [obj];
  const bw = 620;
  const bh = lines.length * 20 + 14;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, (VIEW_W - bw) / 2, VIEW_H - bh - 12, bw, bh, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, VIEW_H - bh + 8 + (i + 1) * 20 - 4));
  // Toasts under the top bar.
  ctx.font = 'bold 14px system-ui, sans-serif';
  s.msgs.forEach((m, i) => {
    ctx.globalAlpha = clamp(m.ttl, 0, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(m.text, VIEW_W / 2, 156 + i * 22);
    ctx.globalAlpha = 1;
  });
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(8,14,26,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText(title, VIEW_W / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '17px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 240 + i * 30));
}

/** Draw one frame of the game. */
export function render(ctx, s, now) {
  const p = s.player;
  const cam = {
    x: clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
    y: clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
  };
  ctx.save();
  // --- water ---
  ctx.fillStyle = '#2e6fb0';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const wy = ((i * 173 + now * 12) % (WORLD_H + 200)) - 100 - cam.y;
    const wx = ((i * 311) % (WORLD_W + 200)) - 100 - cam.x;
    ctx.beginPath();
    ctx.arc(wx, wy, 26 + (i % 3) * 8, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.translate(-cam.x, -cam.y);
  // --- sand and grass ---
  ctx.fillStyle = '#e0c98f';
  ctx.beginPath(); ctx.arc(ISLAND_CX, ISLAND_CY, SAND_R, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6fae4e';
  ctx.beginPath(); ctx.arc(ISLAND_CX, ISLAND_CY, LAND_R, 0, Math.PI * 2); ctx.fill();
  for (const g of s.world.grassPatches) {
    ctx.fillStyle = g.shade;
    ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.fill();
  }
  // --- flowers ---
  for (const f of s.world.flowers) {
    ctx.fillStyle = f.color;
    ctx.beginPath(); ctx.arc(f.x, f.y, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  // --- gatherables, sorted by depth ---
  const drawables = [];
  for (const b of s.world.bushes) drawables.push({ y: b.y, f: () => drawBush(ctx, b, now) });
  for (const r of s.world.rocks) drawables.push({ y: r.y, f: () => drawRock(ctx, r) });
  for (const t of s.world.trees) drawables.push({ y: t.y, f: () => drawTree(ctx, t, now) });
  for (const f of s.fires) drawables.push({ y: f.y, f: () => drawFire(ctx, f, now) });
  for (const w of s.wolves) drawables.push({ y: w.y, f: () => drawWolf(ctx, w, now) });
  drawables.push({ y: p.y, f: () => drawPlayer(ctx, p, now) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f();
  // --- gather progress ring ---
  if (s.gatherTarget && s.gatherProg > 0) {
    const t = s.gatherTarget;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(t.x, t.y - 18, 20, -Math.PI / 2, -Math.PI / 2 + s.gatherProg * Math.PI * 2);
    ctx.stroke();
  }
  // --- floating +1 texts ---
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of s.floats) {
    ctx.globalAlpha = clamp(f.ttl, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // --- night lightmap (screen space) ---
  drawNight(ctx, s, cam);
  // --- HUD and screens ---
  if (s.mode === 'play') drawHud(ctx, s);
  if (s.mode === 'title') {
    overlay(ctx, 'EMBER ISLE', [
      'A tiny survival game — gather, build, survive the night.',
      '',
      'WASD / arrows — move      E — gather      SPACE / click — attack',
      'Q — eat a berry      B — campfire (5 wood, 3 stone)',
      'F — signal fire (15 wood, 5 stone) — get rescued!',
      '',
      'Press ENTER or click to begin',
    ], '#ffd94d');
  } else if (s.mode === 'over') {
    overlay(ctx, 'THE ISLE CLAIMS YOU', [
      s.overReason,
      `Days: ${s.day}   ·   Gathered: ${s.gathered}   ·   Wolves driven off: ${s.kills}   ·   Fires built: ${s.built}`,
      '',
      'Press R to try again',
    ], '#ff6b5e');
  } else if (s.mode === 'rescued') {
    overlay(ctx, 'RESCUED!', [
      `You built a signal fire and escaped Ember Isle after ${s.day} day${s.day === 1 ? '' : 's'}.`,
      `Gathered: ${s.gathered}   ·   Wolves driven off: ${s.kills}   ·   Fires built: ${s.built}`,
      '',
      'Press R to play again',
    ], '#7ddc8a');
  }
}
