// Ember Isle's entry point: keyboard and mouse input, the game loop, and
// the ?shot= presets that stage a frozen frame for the screenshots.

import { newGame, startGame, updateGame } from './game.js';
import { render, VIEW_W, VIEW_H } from './render.js';
import { playSound, setMuted, isMuted } from './audio.js';
import { ISLAND_CX, ISLAND_CY } from './world.js';
import { dist } from './util.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const state = newGame();

// --- input ---
const keys = new Set();
let aimAngle = null;
let mouseWorld = { x: ISLAND_CX, y: ISLAND_CY };

const input = {
  up: false, down: false, left: false, right: false,
  gather: false, attack: false, eat: false,
  buildCamp: false, buildSignal: false,
  aimAngle: null,
};

function refreshKeys() {
  input.up = keys.has('KeyW') || keys.has('ArrowUp');
  input.down = keys.has('KeyS') || keys.has('ArrowDown');
  input.left = keys.has('KeyA') || keys.has('ArrowLeft');
  input.right = keys.has('KeyD') || keys.has('ArrowRight');
  input.gather = keys.has('KeyE');
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  refreshKeys();
  if (e.code === 'Space') {
    input.attack = true;
    input.aimAngle = aimAngle;
  }
  if (e.code === 'KeyQ') input.eat = true;
  if (e.code === 'KeyB') input.buildCamp = true;
  if (e.code === 'KeyF') input.buildSignal = true;
  if (e.code === 'KeyM') setMuted(!isMuted());
  if (e.code === 'Enter' && state.mode === 'title') startGame(state);
  if (e.code === 'KeyR' && (state.mode === 'over' || state.mode === 'rescued')) startGame(state);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  refreshKeys();
});

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * VIEW_W,
    y: ((e.clientY - r.top) / r.height) * VIEW_H,
  };
}

canvas.addEventListener('mousemove', (e) => {
  const p = canvasPos(e);
  const camX = Math.max(0, Math.min(state.player.x - VIEW_W / 2, 2400 - VIEW_W));
  const camY = Math.max(0, Math.min(state.player.y - VIEW_H / 2, 1800 - VIEW_H));
  mouseWorld = { x: p.x + camX, y: p.y + camY };
  aimAngle = Math.atan2(mouseWorld.y - state.player.y, mouseWorld.x - state.player.x);
});

canvas.addEventListener('mousedown', (e) => {
  if (state.mode === 'title') { startGame(state); return; }
  if (state.mode === 'over' || state.mode === 'rescued') return;
  const p = canvasPos(e);
  const camX = Math.max(0, Math.min(state.player.x - VIEW_W / 2, 2400 - VIEW_W));
  const camY = Math.max(0, Math.min(state.player.y - VIEW_H / 2, 1800 - VIEW_H));
  mouseWorld = { x: p.x + camX, y: p.y + camY };
  input.attack = true;
  input.aimAngle = Math.atan2(mouseWorld.y - state.player.y, mouseWorld.x - state.player.x);
});

// --- screenshot staging: ?shot=day|night|build|wolf freezes one frame ---
function applyShot(name) {
  const s = state;
  s.mode = 'play';
  s.frozen = true;
  const p = s.player;
  const nearTree = () => {
    let best = null;
    let bestD = Infinity;
    for (const t of s.world.trees) {
      const d = dist(p.x, p.y, t.x, t.y);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  };
  if (name === 'day') {
    s.elapsed = 14; // morning
    s.inv = { wood: 3, stone: 1, berry: 2 };
    const t = nearTree();
    if (t) {
      p.x = t.x - 52; p.y = t.y + 30; p.fx = 1; p.fy = 0.2;
      // Mid-chop, so the frame shows gathering in progress.
      s.gatherTarget = t;
      s.gatherKind = 'tree';
      s.gatherProg = 0.45;
    }
    p.hunger = 82;
  } else if (name === 'night') {
    s.elapsed = 98; // deep night
    s.inv = { wood: 7, stone: 4, berry: 3 };
    p.hunger = 70;
    s.fires.push({ x: p.x + 90, y: p.y + 40, kind: 'camp' });
    s.wolves.push({ x: p.x + 250, y: p.y - 120, hp: 100, cd: 0, flee: false });
    s.wolves.push({ x: p.x - 220, y: p.y + 150, hp: 100, cd: 0, flee: false });
  } else if (name === 'build') {
    s.elapsed = 62; // afternoon
    s.inv = { wood: 11, stone: 6, berry: 5 };
    p.hunger = 88;
    s.fires.push({ x: p.x + 80, y: p.y + 60, kind: 'camp' });
    s.fires.push({ x: p.x - 110, y: p.y - 40, kind: 'signal' });
  } else if (name === 'wolf') {
    s.elapsed = 104; // night, mid-attack
    s.inv = { wood: 2, stone: 0, berry: 1 };
    p.hp = 76;
    p.hunger = 42;
    s.wolves.push({ x: p.x + 48, y: p.y - 12, hp: 66, cd: 0, flee: false });
    s.wolves.push({ x: p.x - 260, y: p.y + 180, hp: 100, cd: 0, flee: false });
  }
  s.day = Math.floor(s.elapsed / 150) + 1;
  s.phase = (s.elapsed / 150) % 1;
  s.daylight = s.phase < 0.5 ? 1 : 0;
  if (name === 'wolf' || name === 'night') s.daylight = 0;
}

// --- the loop ---
let last = performance.now();
let animNow = 0;

function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  animNow = state.frozen ? 1.7 : now / 1000;
  // Drain one-shot inputs after the update reads them.
  updateGame(state, input, dt);
  input.attack = false;
  input.eat = false;
  input.buildCamp = false;
  input.buildSignal = false;
  for (const ev of state.events.splice(0)) playSound(ev);
  render(ctx, state, animNow);
  if (!state.frozen) requestAnimationFrame(frame);
}

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) applyShot(shot);
requestAnimationFrame(frame);
