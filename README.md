# Ember Isle — a tiny survival game

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/baladeirax/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/baladeirax/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

An original 2D canvas survival game, built for the
[best-survival-game-20261130-2200](https://make.fun/bounty/best-survival-game-20261130-2200)
make.fun bounty. You are a castaway on Ember Isle: gather wood, stone and
berries by day, build a campfire before dark, keep the wolves at bay, and
raise a signal fire to get rescued.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No network, no build step — plain HTML, CSS and JavaScript.

- **WASD / arrows** — move
- **E** (hold) — gather: chop trees for wood, mine rocks for stone, pick berries
- **SPACE / click** — swing at wolves
- **Q** — eat a berry (+food, +a little health)
- **B** — build a campfire (5 wood + 3 stone): light keeps wolves away, heals you nearby
- **F** — build a signal fire (15 wood + 5 stone): get rescued and win
- **M** — mute

Hunger drains steadily; eat before it hits zero or your health follows.
Wolves come out at night and fear firelight. The day/night clock in the
top-left HUD tells you how long until dark.

## Files

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `game/` — the playable game as static files (`index.html` + `src/*.js`).
- `screenshots/` — four real renders of the game: a morning gather, a night
  at the campfire with wolves closing in, the campfire and signal fire built,
  and a wolf attack.
- `vendor/makefun-game.ts` — the kit's library, copied unchanged.

Run it locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
(needs Node.js 22.18 or later).
