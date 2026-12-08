[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ruofanliu2027-cyber/makefun-soccer/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ruofanliu2027-cyber/makefun-soccer/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# Riverside Cup — Street Strikers Soccer

An original 5-a-side arcade soccer game, built from scratch for the make.fun
"Make the best soccer game" bounty. The Riverside Rovers take on the Harbor
Hawks in a two-minute match on a marked pitch: pass to shape a move, sprint
(and watch your stamina), charge a shot and watch it rise, and hear the crowd
roar when the ball crosses the line.

## Play

Open `game/index.html` in desktop Chrome — no build step, no network request,
every asset is a file under `game/`.

- **WASD / arrow keys** — move the ringed player (control switches to the
  teammate nearest the ball)
- **Shift** — sprint; sprinting drains stamina and a tired player runs slower
- **Hold Space, release to shoot** — longer charge means a faster, higher shot
- **X or click** — pass toward your movement, or toward the clicked spot
- **P** — pause

The match ends at full time after two minutes; goals pause play for a
celebration, then the conceding team kicks off.

## How it is built

Plain ES modules under `game/src/`, one file per job: `config.js` (pitch,
teams and tuning), `world.js` (match simulation, AI, stamina, goals),
`render.js` (pitch, kits, ball, crowd, scoreboard), `input.js` (keyboard and
mouse), `audio.js` (synthesised WebAudio sounds), `shots.js` (the staged
screenshot scenes) and `main.js` (boot and the game loop). Sounds are
synthesised, so the game loads nothing over the network.

## Screenshots

`shots.json` lists the four staged scenes; `node shots-capture.mjs` retakes
them with headless Chromium over CDP. `node serve.ts` is not included — serve
`game/` with any static server, or open `game/index.html` directly.

## Hand in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
