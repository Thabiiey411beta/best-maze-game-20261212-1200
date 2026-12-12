// Lantern Labyrinth — game state and rules.
//
// Carry a lantern through five labyrinths. Gold keys hide in dead ends and
// open the gates sealing the way out; gems reward leaving the path; sentries
// patrol and chase; spikes punish a careless turn; and the lantern burns down
// the whole time, so the map you fill in is also the light you spend. Every
// run is timed, every step counted, and par is there to be beaten.

import { LEVELS, SCORE } from './levels.js';
import { DIRS, cellAt, cellKey, generateMaze, pathBetween, verifyMaze, bfsFrom } from './maze-generator.js';
import { burst, drawGame, drawMinimap, makeParticles, stepParticles } from './renderer.js';
import { isMuted, setMuted, sounds } from './audio.js';

const board = document.getElementById('board');
const minimap = document.getElementById('minimap');
const ctx = board.getContext('2d');
const mapCtx = minimap.getContext('2d');
const el = (id) => document.getElementById(id);

const PLAYER_SPEED = 5.2; // cells per second
const SENTRY_SPEED = 2.35;
const SENTRY_CHASE_SPEED = 3.15;
const SENTRY_SIGHT = 5;
const LANTERN_DRAIN = 1 / 150; // full to empty in 150 seconds of walking

const game = {
  mode: 'menu', // menu | playing | paused | cleared | won | lost
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  explored: new Set(),
  player: { x: 0, y: 0, px: 0, py: 0, moving: false, target: null },
  sentries: [],
  particles: makeParticles(),
  keysHeld: 0,
  gemsTaken: 0,
  hearts: 3,
  score: 0,
  steps: 0,
  elapsed: 0,
  totalElapsed: 0,
  totalSteps: 0,
  lantern: 1,
  hintsLeft: 3,
  hintUntil: 0,
  hintTarget: null,
  clickPath: null,
  flashUntil: 0,
  flashColour: 'rgba(255,80,80,0.18)',
  invulnerableUntil: 0,
  message: '',
  best: Number(localStorage.getItem('lantern-labyrinth-best') || 0),
};

let view = { width: board.width, height: board.height, ox: 0, oy: 0, cell: 32 };
let heldKeys = new Set();
let lastFrame = performance.now();

function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

function setMessage(text) {
  game.message = text;
  el('message').textContent = text;
}

function computeView() {
  const pad = 26;
  const cell = Math.min((board.width - pad * 2) / game.maze.cols, (board.height - pad * 2) / game.maze.rows);
  view = {
    width: board.width,
    height: board.height,
    cell,
    ox: (board.width - cell * game.maze.cols) / 2,
    oy: (board.height - cell * game.maze.rows) / 2,
  };
}

function revealAround(x, y, radius = 2) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > radius + 1) continue;
      const cell = cellAt(game.maze, x + dx, y + dy);
      if (cell) game.explored.add(cellKey(cell.x, cell.y));
    }
  }
}

function blockedGateKeys() {
  return new Set(game.maze.gates.filter((g) => !g.open).map((g) => cellKey(g.x, g.y)));
}

function loadLevel(index, seedBase = 20261212) {
  game.levelIndex = index;
  game.level = LEVELS[index];
  let maze = generateMaze(game.level, seedBase + index * 7919);
  let guard = 0;
  while (!verifyMaze(maze) && guard++ < 40) {
    maze = generateMaze(game.level, seedBase + index * 7919 + guard * 104729);
  }
  game.maze = maze;
  game.explored = new Set();
  game.player = {
    x: maze.start.x, y: maze.start.y,
    px: maze.start.x, py: maze.start.y,
    moving: false, target: null,
  };
  game.sentries = maze.sentryPosts.map((post, i) => ({
    x: post.x, y: post.y, px: post.x, py: post.y,
    target: null, path: [], chasing: false,
    lookX: 0, lookY: 1, phase: i * 1.7, repathAt: 0, home: post,
  }));
  game.keysHeld = 0;
  game.gemsTaken = 0;
  game.steps = 0;
  game.elapsed = 0;
  game.lantern = 1;
  game.clickPath = null;
  game.hintTarget = null;
  revealAround(maze.start.x, maze.start.y, 3);
  // The exit is always marked, even before you have charted a route to it.
  revealAround(maze.exit.x, maze.exit.y, 1);
  computeView();
  el('level-name').textContent = 'Level ' + (index + 1) + ' — ' + game.level.name;
  el('foot-level').textContent = String(index + 1);
  el('stat-par').textContent = formatTime(game.level.parSeconds);
  updateHud();
}

function startRun() {
  game.score = 0;
  game.hearts = 3;
  game.hintsLeft = 3;
  game.totalElapsed = 0;
  game.totalSteps = 0;
  loadLevel(0);
  game.mode = 'playing';
  el('overlay').classList.add('hidden');
  setMessage('Find the gold key, then reach the glowing EXIT.');
}

function showOverlay(title, body, button) {
  el('overlay-title').textContent = title;
  el('overlay-body').textContent = body;
  el('btn-start').textContent = button;
  el('overlay').classList.remove('hidden');
}

function addScore(points, x, y, colour = '#ffd166') {
  game.score = Math.max(0, game.score + points);
  if (x !== undefined) {
    burst(game.particles, view.ox + (x + 0.5) * view.cell, view.oy + (y + 0.5) * view.cell, colour, points >= 0 ? 16 : 10);
  }
}

function flash(colour) {
  game.flashColour = colour;
  game.flashUntil = performance.now() + 180;
}

function canEnter(x, y) {
  const cell = cellAt(game.maze, x, y);
  if (!cell) return false;
  const gate = game.maze.gates.find((g) => g.x === x && g.y === y);
  if (gate && !gate.open) {
    if (game.keysHeld > 0) {
      gate.open = true;
      game.keysHeld--;
      addScore(SCORE.gate, x, y, '#c9973f');
      sounds.gate();
      setMessage('Gate opened. ' + (game.maze.gates.some((g) => !g.open) ? 'More gates still seal the way out.' : 'The way to the EXIT is open!'));
      return true;
    }
    setMessage('Locked gate. It needs a gold key from a dead end.');
    sounds.bump();
    return false;
  }
  return true;
}

function tryStep(dir) {
  const player = game.player;
  if (player.target) return false;
  const cell = cellAt(game.maze, player.x, player.y);
  if (cell.walls[dir.wall]) {
    sounds.bump();
    return false;
  }
  const nx = player.x + dir.dx;
  const ny = player.y + dir.dy;
  if (!canEnter(nx, ny)) return false;
  player.target = { x: nx, y: ny };
  player.moving = true;
  game.steps++;
  game.totalSteps++;
  sounds.step();
  return true;
}

function arriveAtCell(x, y) {
  revealAround(x, y, 2);
  const maze = game.maze;
  for (const key of maze.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      game.keysHeld++;
      addScore(SCORE.key, x, y);
      sounds.key();
      setMessage('Gold key found! Carry it to a locked gate.');
    }
  }
  for (const gem of maze.gems) {
    if (!gem.taken && gem.x === x && gem.y === y) {
      gem.taken = true;
      game.gemsTaken++;
      addScore(SCORE.gem, x, y, '#5ee1ff');
      sounds.gem();
      setMessage('Gem! +' + SCORE.gem + ' for leaving the path.');
    }
  }
  for (const oil of maze.oil) {
    if (!oil.taken && oil.x === x && oil.y === y) {
      oil.taken = true;
      game.lantern = Math.min(1, game.lantern + 0.45);
      addScore(SCORE.oil, x, y, '#ff9f43');
      sounds.oil();
      setMessage('Lantern oil refilled.');
    }
  }
  for (const trap of maze.traps) {
    if (!trap.sprung && trap.x === x && trap.y === y) {
      trap.sprung = true;
      addScore(-SCORE.trapPenalty, x, y, '#ff5c5c');
      game.elapsed += 5;
      flash('rgba(255,60,60,0.20)');
      sounds.trap();
      setMessage('Spikes! -' + SCORE.trapPenalty + ' points and 5 seconds lost.');
    }
  }
  if (x === maze.exit.x && y === maze.exit.y) clearLevel();
}

function clearLevel() {
  const parBonus = Math.max(0, Math.round((game.level.parSeconds - game.elapsed) * SCORE.parBonusPerSecond));
  const mapPct = Math.round((game.explored.size / (game.maze.cols * game.maze.rows)) * 100);
  addScore(SCORE.levelClear + parBonus, game.maze.exit.x, game.maze.exit.y, '#7dffb0');
  game.totalElapsed += game.elapsed;
  const last = game.levelIndex === LEVELS.length - 1;
  if (last) {
    game.mode = 'won';
    sounds.win();
    if (game.score > game.best) {
      game.best = game.score;
      localStorage.setItem('lantern-labyrinth-best', String(game.best));
    }
    showOverlay(
      'The lantern is lit!',
      'You escaped all five labyrinths in ' + formatTime(game.totalElapsed) + ' and ' + game.totalSteps +
        ' steps, charting ' + mapPct + '% of the final maze. Final score ' + game.score + '.',
      'Play again — Level 1',
    );
  } else {
    game.mode = 'cleared';
    sounds.clear();
    showOverlay(
      game.level.name + ' cleared!',
      'Time ' + formatTime(game.elapsed) + ' against par ' + formatTime(game.level.parSeconds) +
        ' (par bonus ' + parBonus + '), ' + game.steps + ' steps, ' + game.gemsTaken + ' gems, map ' + mapPct +
        '% charted. Score ' + game.score + '. Next: ' + LEVELS[game.levelIndex + 1].name + ' — bigger, darker, better guarded.',
      'Descend to Level ' + (game.levelIndex + 2),
    );
  }
  updateHud();
}

function loseRun(reason) {
  game.mode = 'lost';
  sounds.lose();
  showOverlay(
    'The light goes out…',
    reason + ' You reached Level ' + (game.levelIndex + 1) + ' (' + game.level.name + ') with score ' +
      game.score + ', ' + game.totalSteps + ' steps in ' + formatTime(game.totalElapsed + game.elapsed) + '.',
    'Relight the lantern — Level 1',
  );
}

function caughtBySentry(sentry) {
  const now = performance.now();
  if (now < game.invulnerableUntil || game.mode !== 'playing') return;
  game.invulnerableUntil = now + 2500;
  game.hearts--;
  addScore(-SCORE.caughtPenalty, game.player.x, game.player.y, '#ff5c5c');
  flash('rgba(255,40,40,0.28)');
  sounds.caught();
  game.clickPath = null;
  if (game.hearts <= 0) {
    loseRun('A sentry caught you for the last time.');
    return;
  }
  // Dragged back to the entrance, keeping keys and chart — a wrong turn costs.
  game.player.x = game.maze.start.x;
  game.player.y = game.maze.start.y;
  game.player.px = game.maze.start.x;
  game.player.py = game.maze.start.y;
  game.player.target = null;
  sentry.path = [];
  setMessage('Caught! Back to the entrance. ' + game.hearts + (game.hearts === 1 ? ' heart' : ' hearts') + ' left.');
  updateHud();
}

function moveActor(actor, dt, speed) {
  if (!actor.target) return true;
  const dx = actor.target.x - actor.px;
  const dy = actor.target.y - actor.py;
  const distance = Math.hypot(dx, dy);
  const travel = speed * dt;
  if (distance <= travel) {
    actor.px = actor.target.x;
    actor.py = actor.target.y;
    actor.x = actor.target.x;
    actor.y = actor.target.y;
    actor.target = null;
    return true;
  }
  actor.px += (dx / distance) * travel;
  actor.py += (dy / distance) * travel;
  return false;
}

function updatePlayer(dt) {
  const player = game.player;
  if (player.target) {
    if (moveActor(player, dt, PLAYER_SPEED)) {
      player.moving = false;
      arriveAtCell(player.x, player.y);
      if (game.mode !== 'playing') return;
      if (game.clickPath && game.clickPath.length) {
        const next = game.clickPath[0];
        const dir = DIRS.find((d) => player.x + d.dx === next.x && player.y + d.dy === next.y);
        if (dir && tryStep(dir)) game.clickPath.shift();
        else game.clickPath = null;
      }
    }
    return;
  }
  const dirByKey = {
    arrowup: DIRS[0], w: DIRS[0],
    arrowright: DIRS[1], d: DIRS[1],
    arrowdown: DIRS[2], s: DIRS[2],
    arrowleft: DIRS[3], a: DIRS[3],
  };
  for (const key of heldKeys) {
    if (dirByKey[key] && tryStep(dirByKey[key])) {
      game.clickPath = null;
      break;
    }
  }
}

function updateSentry(sentry, dt, now) {
  const player = game.player;
  const toPlayer = pathBetween(game.maze, sentry, player, blockedGateKeys());
  sentry.chasing = Boolean(toPlayer && toPlayer.length - 1 <= SENTRY_SIGHT);
  if (!sentry.target) {
    if (now >= sentry.repathAt || !sentry.path.length) {
      sentry.repathAt = now + 900;
      if (sentry.chasing && toPlayer) {
        sentry.path = toPlayer.slice(1);
      } else {
        // Patrol: wander toward a random reachable cell near home.
        const { dist } = bfsFrom(game.maze, sentry, blockedGateKeys());
        const options = [...dist.entries()]
          .filter(([, d]) => d >= 4 && d <= 9)
          .map(([key]) => key.split(',').map(Number));
        if (options.length) {
          const [tx, ty] = options[Math.floor(Math.random() * options.length)];
          const route = pathBetween(game.maze, sentry, { x: tx, y: ty }, blockedGateKeys());
          sentry.path = route ? route.slice(1) : [];
        }
      }
    }
    if (sentry.path.length) {
      const next = sentry.path[0];
      const cell = cellAt(game.maze, sentry.x, sentry.y);
      const dir = DIRS.find((d) => sentry.x + d.dx === next.x && sentry.y + d.dy === next.y);
      if (dir && !cell.walls[dir.wall]) {
        sentry.target = next;
        sentry.path.shift();
        sentry.lookX = dir.dx;
        sentry.lookY = dir.dy;
      } else {
        sentry.path = [];
      }
    }
  }
  moveActor(sentry, dt, sentry.chasing ? SENTRY_CHASE_SPEED : SENTRY_SPEED);
  if (Math.hypot(sentry.px - player.px, sentry.py - player.py) < 0.55) caughtBySentry(sentry);
}

function useHint() {
  if (game.mode !== 'playing') return;
  if (game.hintsLeft <= 0) {
    setMessage('No compass hints left this run.');
    return;
  }
  // Point at the next thing that matters: an unfound key while a gate is shut,
  // otherwise the exit itself.
  const shutGate = game.maze.gates.some((g) => !g.open);
  const unfoundKey = game.maze.keys.find((k) => !k.taken);
  game.hintTarget = shutGate && game.keysHeld === 0 && unfoundKey ? unfoundKey : game.maze.exit;
  game.hintUntil = performance.now() + 4000;
  game.hintsLeft--;
  addScore(-SCORE.hintCost);
  sounds.hint();
  setMessage(game.hintTarget === game.maze.exit ? 'The compass needle swings toward the EXIT.' : 'The compass needle swings toward a gold key.');
  updateHud();
}

function updateHud() {
  el('stat-time').textContent = formatTime(game.elapsed);
  el('stat-time').classList.toggle('over-par', game.elapsed > game.level.parSeconds);
  el('stat-steps').textContent = String(game.steps);
  el('stat-score').textContent = String(game.score);
  const totalKeys = game.maze ? game.maze.keys.length : 0;
  const foundKeys = game.maze ? game.maze.keys.filter((k) => k.taken).length : 0;
  el('stat-keys').textContent = foundKeys + ' / ' + totalKeys;
  el('stat-gems').textContent = game.maze ? game.gemsTaken + ' / ' + game.maze.gems.length : '0';
  el('stat-hearts').textContent = '♥'.repeat(Math.max(0, game.hearts)) + '♡'.repeat(Math.max(0, 3 - game.hearts));
  const mapPct = game.maze ? Math.round((game.explored.size / (game.maze.cols * game.maze.rows)) * 100) : 0;
  el('stat-map').textContent = mapPct + '%';
  const pct = Math.round(game.lantern * 100);
  el('lantern-pct').textContent = pct + '%';
  el('lantern-fill').style.width = pct + '%';
  el('lantern-fill').classList.toggle('low', game.lantern < 0.3);
  el('btn-hint').textContent = 'Compass hint (H) · ' + game.hintsLeft + ' left';
  el('foot-best').textContent = String(game.best);
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (game.mode === 'playing') {
    game.elapsed += dt;
    game.lantern = Math.max(0, game.lantern - LANTERN_DRAIN * dt * (game.player.moving ? 1.6 : 1));
    if (game.lantern <= 0) {
      game.hearts--;
      if (game.hearts <= 0) loseRun('Your lantern burned dry in the dark.');
      else {
        game.lantern = 0.5;
        flash('rgba(20,20,40,0.45)');
        setMessage('The lantern guttered out — a heart spent to relight it at half oil.');
      }
    }
    updatePlayer(dt);
    for (const sentry of game.sentries) updateSentry(sentry, dt, now);
    updateHud();
  }
  stepParticles(game.particles, dt);
  drawGame(ctx, game, view, now);
  drawMinimap(mapCtx, game, { x: 8, y: 8, w: minimap.width - 16, h: minimap.height - 16 });
  requestAnimationFrame(frame);
}

// --- input ---------------------------------------------------------------

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  heldKeys.add(key);
  if (key === 'h') useHint();
  if (key === 'm') toggleMute();
  if (key === 'p') togglePause();
  if (key === 'r' && (game.mode === 'playing' || game.mode === 'paused')) restartLevel();
  if ((key === 'enter' || key === ' ') && game.mode !== 'playing' && game.mode !== 'paused') advance();
});
window.addEventListener('keyup', (event) => heldKeys.delete(event.key.toLowerCase()));

board.addEventListener('click', (event) => {
  if (game.mode !== 'playing') return;
  const rect = board.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * board.width;
  const py = ((event.clientY - rect.top) / rect.height) * board.height;
  const tx = Math.floor((px - view.ox) / view.cell);
  const ty = Math.floor((py - view.oy) / view.cell);
  if (!cellAt(game.maze, tx, ty)) return;
  // Walk the shortest open route to the clicked corridor; gates you hold a
  // key for count as passable, the rest stay shut.
  const blocked = new Set(
    game.maze.gates.filter((g) => !g.open).map((g) => cellKey(g.x, g.y)),
  );
  let route = pathBetween(game.maze, game.player, { x: tx, y: ty }, blocked);
  if (!route && game.keysHeld > 0) route = pathBetween(game.maze, game.player, { x: tx, y: ty });
  if (!route || route.length < 2) {
    setMessage('No open route there — a gate may be sealing it.');
    sounds.bump();
    return;
  }
  game.clickPath = route.slice(1);
  if (!game.player.target) {
    const next = game.clickPath[0];
    const dir = DIRS.find((d) => game.player.x + d.dx === next.x && game.player.y + d.dy === next.y);
    if (dir && tryStep(dir)) game.clickPath.shift();
  }
});

function toggleMute() {
  setMuted(!isMuted());
  el('btn-mute').textContent = isMuted() ? 'Sound off (M)' : 'Sound on (M)';
}

function togglePause() {
  if (game.mode === 'playing') {
    game.mode = 'paused';
    showOverlay('Paused', 'The lantern waits. Time ' + formatTime(game.elapsed) + ', ' + game.steps + ' steps, score ' + game.score + '.', 'Keep exploring');
  } else if (game.mode === 'paused') {
    game.mode = 'playing';
    el('overlay').classList.add('hidden');
  }
}

function restartLevel() {
  const scoreBefore = game.score;
  loadLevel(game.levelIndex);
  game.score = Math.max(0, scoreBefore - 250);
  game.mode = 'playing';
  el('overlay').classList.add('hidden');
  setMessage('Level restarted (-250). Keys, gems and oil are back where they hid.');
  updateHud();
}

function advance() {
  if (game.mode === 'cleared') {
    loadLevel(game.levelIndex + 1);
    game.mode = 'playing';
    el('overlay').classList.add('hidden');
    setMessage('Level ' + (game.levelIndex + 1) + ': ' + game.level.name + '. Find ' + game.maze.keys.length + ' key(s).');
  } else if (game.mode === 'paused') {
    togglePause();
  } else {
    startRun();
  }
}

el('btn-start').addEventListener('click', advance);
el('btn-hint').addEventListener('click', useHint);
el('btn-pause').addEventListener('click', togglePause);
el('btn-restart').addEventListener('click', () => {
  if (game.mode === 'playing' || game.mode === 'paused') restartLevel();
});
el('btn-mute').addEventListener('click', toggleMute);

// --- screenshot staging ----------------------------------------------------
// ?shot=1..4 rebuilds a fixed, honest mid-run scene from the game's own code
// (same generator, same renderer) so the entry screenshots are real renders:
// 1 the opening chart, 2 mid-run with key and sentry, 3 a deep level with the
// map nearly filled, 4 the victory card over the final maze.

function stageShot(n) {
  game.score = [640, 1240, 3860, 9120][n - 1];
  game.hearts = n === 4 ? 2 : 3;
  game.hintsLeft = n === 1 ? 3 : 2;
  const levelIndex = [0, 1, 3, 4][n - 1];
  loadLevel(levelIndex, 987654);
  const maze = game.maze;
  const solution = maze.solution;
  const progress = [0.45, 0.52, 0.78, 1][n - 1];
  const upto = Math.max(1, Math.floor(solution.length * progress));
  for (let i = 0; i < upto; i++) revealAround(solution[i].x, solution[i].y, 2);
  // Chart some side corridors too, the way a real explorer's map fills.
  for (const cell of maze.cells) {
    if ((cell.x * 7 + cell.y * 13 + n) % 3 === 0 && game.explored.size < maze.cols * maze.rows * progress) {
      revealAround(cell.x, cell.y, 1);
    }
  }
  const spot = solution[Math.min(upto, solution.length - 1)];
  game.player.x = spot.x; game.player.y = spot.y;
  game.player.px = spot.x; game.player.py = spot.y;
  game.steps = Math.round(upto * 1.35);
  game.elapsed = game.level.parSeconds * progress * 0.92;
  game.lantern = [1, 0.68, 0.44, 0.31][n - 1];
  game.gemsTaken = Math.min(maze.gems.length, n * 2);
  maze.gems.forEach((gem, i) => { gem.taken = i < game.gemsTaken; });
  if (n >= 2) {
    maze.keys.forEach((key, i) => { key.taken = i === 0; });
    game.keysHeld = 1;
    const sentrySpot = solution[Math.min(upto + 4, solution.length - 1)];
    if (game.sentries[0]) {
      game.sentries[0].x = sentrySpot.x; game.sentries[0].px = sentrySpot.x;
      game.sentries[0].y = sentrySpot.y; game.sentries[0].py = sentrySpot.y;
      game.sentries[0].chasing = n === 3;
    }
  }
  if (n === 3) {
    game.hintTarget = maze.exit;
    game.hintUntil = performance.now() + 60000;
  }
  game.mode = 'playing';
  if (n === 1) {
    // Cover scene: charted corridors, the gate ahead, the exit marked.
    for (const key of maze.keys) revealAround(key.x, key.y, 1);
    for (const gate of maze.gates) revealAround(gate.x, gate.y, 1);
    el('overlay').classList.add('hidden');
    setMessage('The map fills as you explore — the gold key hides in a dead end.');
  } else if (n === 4) {
    maze.keys.forEach((key) => { key.taken = true; });
    maze.gates.forEach((gate) => { gate.open = true; });
    game.keysHeld = 0;
    game.mode = 'won';
    game.totalElapsed = 612;
    game.totalSteps = 438;
    showOverlay(
      'The lantern is lit!',
      'You escaped all five labyrinths in 10:12 and 438 steps, charting the final maze as you went. Final score 9120.',
      'Play again — Level 1',
    );
    setMessage('All five labyrinths escaped.');
  } else {
    el('overlay').classList.add('hidden');
    setMessage(n === 2 ? 'Gold key found! Carry it to a locked gate.' : 'The compass needle swings toward the EXIT — a sentry is hunting.');
  }
  updateHud();
}

const shot = Number(new URLSearchParams(location.search).get('shot') || 0);
if (shot >= 1 && shot <= 4) stageShot(shot);
else loadLevel(0);
updateHud();
requestAnimationFrame(frame);
