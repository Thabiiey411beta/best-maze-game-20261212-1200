# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Thabiiey411beta/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Thabiiey411beta/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Lantern Labyrinth

A complete, timed-and-counted maze game for the desktop browser. Five seeded
mazes of growing size — the Sunken Gatehouse, Mosslight Tunnels, the Ember
Vaults, the Frostbound Archive, and the Heart of the Labyrinth — each with its
own palette, par time, locked gates and patrolling sentries.

You carry one lantern. Its oil drains as you walk, so detours are a decision,
not a default: gold keys hide in dead ends and open the barred gates standing
on the way out, gems sit off the beaten path for +100 each, oil flasks keep
the light alive, spike traps and sentries cost hearts and send you back to
the entrance. The whole maze is visible as a dim silhouette with the EXIT
door glowing through the dark, corridors you have walked light up, and the
sidebar minimap fills in only where you have actually been — with your map
percentage, clock, step count, score, keys, gems and hearts always on screen.
A limited compass hint (H, −150 points) draws a dotted trail to the next key
or the exit when you are truly lost.

## Play

Open `game/index.html` in a desktop browser (or serve the `game/` folder with
any static server). No network, no assets, no build step — canvas shapes and
WebAudio blips only.

- **WASD / arrow keys** — walk (smooth, cell to cell)
- **Mouse click** — click any corridor and the lantern-bearer pathfinds there
- **H** — compass hint · **P** — pause · **R** — restart level · **M** — mute

Beat par for a time bonus, chart more of the map for a mapping bonus, and
escape all five depths for the victory screen.

## How it is built

Original work, split into clearly-named modules under `game/src/`:

| File | Job |
| --- | --- |
| `game/index.html` | Page shell: HUD, canvas stage, minimap sidebar, overlays |
| `game/style.css` | Layout and HUD styling |
| `game/src/rng.js` | Seeded PRNG (mulberry32) so every maze is reproducible |
| `game/src/levels.js` | The five levels: size, gates, sentries, par, palette |
| `game/src/maze-generator.js` | Recursive-backtracker generation + braiding, exit at the farthest cell, gates on the solution path, keys in reachable dead ends, BFS pathfinding and a solvability proof |
| `game/src/audio.js` | WebAudio blips — no audio files |
| `game/src/renderer.js` | Canvas scene (fog, lantern glow, minimap) |
| `game/src/game.js` | Game state, input, sentries, scoring, overlays, screenshot staging (`?shot=1..4`) |

Fairness is verified, not hoped for: the generator proves with BFS that each
key is reachable while its gate is still shut, and a Node sweep over 300 seeds
per level (1,500 mazes) confirms every generated maze is solvable.

`main.ts` is the competition entry point: it copies `game/` and
`screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes
`dossier.json` via the kit's `buildDossier` in `vendor/makefun-game.ts`.
Output is deterministic across runs.

## Screenshots

1. `screenshots/1-opening.jpg` — Level 1 mid-run: charted corridors, locked gate, gold key, sentry, glowing EXIT, filling minimap
2. `screenshots/2-ember-vaults.jpg` — Level 3, through the first gate, sentry hunting
3. `screenshots/3-compass-heart.jpg` — Level 5 with the compass trail lit and oil running low
4. `screenshots/4-victory.jpg` — Victory: all five depths escaped, final score/time/steps

## License

MIT — see [LICENSE](LICENSE).
