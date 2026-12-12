# Lantern Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Thabiiey411beta/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Thabiiey411beta/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A complete, original maze game for the make.fun **best maze game** bounty
(`best-maze-game-20261212-1200`). Carry your lantern through five labyrinths —
The Sunken Gate, Mosslight Halls, The Drowned Library, Ember Vaults and the
Heart of the Lantern — each bigger, darker and better guarded than the last.

![Mid-run: charted corridors, a locked gate, a sentry and the glowing exit](screenshots/2-key-and-sentry.jpg)

## The game

- **A maze you can see, a way out worth finding.** The glowing EXIT is always
  marked; the route to it is sealed by locked gates, and the gold keys that
  open them hide in dead ends off the solution path.
- **A map that fills as you go.** Explored corridors light up on the board and
  fill in on the minimap, cell by cell, with a charted percentage in the HUD.
- **A run that is timed and counted.** Timer against par, step counter, score,
  keys, gems, hearts and lantern oil are always on screen; beating par pays a
  bonus, and the victory card totals your time and steps across all five levels.
- **Wrong turns cost something.** Sentries patrol and chase (caught = a heart
  and a trip back to the entrance), spikes bite for points and seconds, and
  your lantern burns down the whole time — orange oil flasks refill it.
- **Tools that change the route.** Three compass hints per run point at the
  next key or the exit, at a score cost. Gems reward leaving the path.
- **Keyboard and mouse.** WASD / arrow keys to walk, or click any corridor and
  you pathfind there. Pause (P), restart (R), mute (M), hint (H).

Everything is drawn and sounded in code — canvas shapes and synthesized
WebAudio blips, no image or audio assets, no network requests.

## Play it

Serve the `game/` folder with any static file server and open `index.html` in
a desktop browser:

```sh
npx serve game        # or: python3 -m http.server -d game
```

`game/index.html?shot=1` … `?shot=4` rebuild the four entry screenshots from
the game's own code (same generator, same renderer, fixed seeds).

## Structure

| File | Job |
| --- | --- |
| `game/index.html` | Page shell: HUD, minimap panel, legend, overlays |
| `game/style.css` | Layout and theme |
| `game/src/game.js` | State and rules: movement, sentries, scoring, levels, input |
| `game/src/maze-generator.js` | Seeded maze generation, braiding, placement, solvability check |
| `game/src/renderer.js` | Canvas drawing: maze, fog of exploration, minimap, particles |
| `game/src/levels.js` | The five depths: sizes, guards, pars, palettes |
| `game/src/audio.js` | Synthesized sound effects |
| `game/src/rng.js` | Seeded random numbers |
| `main.ts` | Hand-in program: copies `game/` + `screenshots/`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's dossier library, unchanged |

Mazes are generated with a recursive backtracker, braided so dead ends loop,
and verified solvable before play: every key is reachable with the gates shut,
and the exit is the farthest cell from the entrance. A 200-seed sweep per
level passes 200/200.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22.18 or later. MIT licensed — see [LICENSE](LICENSE).
