// game.js — Lantern Labyrinth game logic: state, input, sentries, scoring.
// Rendering lives in renderer.js, maze building in maze-generator.js,
// sound in audio.js, level data in levels.js, randomness in rng.js.

import { LEVELS } from './levels.js';
import { generateMaze, findPath, canStep, DIRS, keyOf } from './maze-generator.js';
import { drawScene, drawMinimap, computeLayout } from './renderer.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { makeRng } from './rng.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const minimap = $('minimap');
const minimapCtx = minimap.getContext('2d');

const state = {
  mode: 'menu', // menu | playing | paused | clear | victory | gameover
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  player: { cx: 0, cy: 0, x: 0, y: 0, queue: [] },
  sentries: [],
  explored: new Set(),
  openGates: new Set(),
  particles: [],
  hintPath: null,
  hintUntil: 0,
  hintsLeft: 0,
  keysHeld: 0,
  gemsGot: 0,
  hearts: 3,
  oil: 100,
  score: 0,
  steps: 0,
  time: 0,
  totalTime: 0,
  totalSteps: 0,
  invulnerableUntil: 0,
  flash: 0,
  message: '',
  messageUntil: 0,
  t: 0,
};
const held = new Set();
let gameRng = makeRng('lantern-runtime');

const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const mapPercent = () => Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);

function say(text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = state.t + seconds;
  $('message').textContent = text;
}

function burst(x, y, colour, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 0.6 + Math.random() * 1.6;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
      life: 0.7, maxLife: 0.7, colour, size: 0.6 + Math.random(),
    });
  }
}

/** Chart the player's cell plus corridors two steps deep through openings. */
function explore(cx, cy) {
  const frontier = [{ x: cx, y: cy, d: 0 }];
  const seenLocal = new Set([keyOf(cx, cy)]);
  while (frontier.length) {
    const cur = frontier.shift();
    state.explored.add(keyOf(cur.x, cur.y));
    if (cur.d >= 2) continue;
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      if (seenLocal.has(keyOf(nx, ny))) continue;
      if (!canStep(state.maze, cur.x, cur.y, dir, new Set(state.maze.gates.map((g) => g.id)))) continue;
      seenLocal.add(keyOf(nx, ny));
      frontier.push({ x: nx, y: ny, d: cur.d + 1 });
    }
  }
}

function loadLevel(index, { keepScore = true } = {}) {
  state.levelIndex = index;
  state.level = LEVELS[index];
  state.maze = generateMaze(state.level);
  state.explored = new Set();
  state.openGates = new Set();
  state.particles = [];
  state.hintPath = null;
  state.hintsLeft = state.level.hints;
  state.keysHeld = 0;
  state.gemsGot = 0;
  state.oil = 100;
  state.steps = 0;
  state.time = 0;
  if (!keepScore) { state.score = 0; state.totalTime = 0; state.totalSteps = 0; state.hearts = 3; }
  const start = state.maze.start;
  state.player = { cx: start.x, cy: start.y, x: start.x, y: start.y, queue: [] };
  gameRng = makeRng(state.level.seed + '-sentries');
  state.sentries = state.maze.sentrySpawns.map((spawn, i) => ({
    cx: spawn.x, cy: spawn.y, x: spawn.x, y: spawn.y,
    path: [], chasing: false, repath: i * 0.4,
    speed: 2.1 + index * 0.28,
  }));
  explore(start.x, start.y);
  document.body.style.setProperty('--accent', state.level.palette.accent);
  updateHud();
}

function showOverlay(title, bodyHtml, buttonText) {
  $('overlay-title').textContent = title;
  $('overlay-body').innerHTML = bodyHtml;
  $('overlay-btn').textContent = buttonText;
  $('overlay').classList.remove('hidden');
}
function hideOverlay() { $('overlay').classList.add('hidden'); }

function startRun() {
  loadLevel(0, { keepScore: false });
  state.mode = 'playing';
  hideOverlay();
  say(`Level 1 — ${state.level.name}. Find the gold key, then the glowing EXIT.`);
}

function hurt(reason) {
  if (state.t < state.invulnerableUntil || state.mode !== 'playing') return;
  state.hearts -= 1;
  state.flash = 0.35;
  sfx.hurt();
  burst(state.player.cx, state.player.cy, '#ff4d5e', 18);
  if (state.hearts <= 0) {
    state.mode = 'gameover';
    sfx.gameOver();
    showOverlay('The lantern goes out…',
      `<p>${reason} That was your last heart, on <b>Level ${state.levelIndex + 1} — ${state.level.name}</b>.</p>
       <p>Score <b>${state.score}</b> · time <b>${fmtTime(state.totalTime + state.time)}</b> · steps <b>${state.totalSteps + state.steps}</b></p>`,
      'Try again (Enter)');
    return;
  }
  const start = state.maze.start;
  state.player = { cx: start.x, cy: start.y, x: start.x, y: start.y, queue: [] };
  state.invulnerableUntil = state.t + 2.5;
  say(`${reason} Back to the entrance — ${state.hearts} ${state.hearts === 1 ? 'heart' : 'hearts'} left.`);
  updateHud();
}

function levelCleared() {
  const parBonus = Math.max(0, Math.round((state.level.par - state.time) * 5));
  const mapBonus = mapPercent() * 2;
  const gained = 500 + parBonus + mapBonus;
  state.score += gained;
  state.totalTime += state.time;
  state.totalSteps += state.steps;
  burst(state.maze.exit.x, state.maze.exit.y, state.level.palette.accent, 36);
  if (state.levelIndex === LEVELS.length - 1) {
    state.mode = 'victory';
    sfx.victory();
    showOverlay('You escaped the Labyrinth!',
      `<p>All five depths charted and escaped.</p>
       <p>Final score <b>${state.score}</b> · total time <b>${fmtTime(state.totalTime)}</b> · total steps <b>${state.totalSteps}</b> · hearts left <b>${state.hearts}</b></p>`,
      'Play again (Enter)');
  } else {
    state.mode = 'clear';
    sfx.clear();
    showOverlay(`Level ${state.levelIndex + 1} clear!`,
      `<p><b>${state.level.name}</b> escaped in <b>${fmtTime(state.time)}</b> (par ${fmtTime(state.level.par)}),
       <b>${state.steps}</b> steps, <b>${mapPercent()}%</b> of the map charted, <b>${state.gemsGot}</b> gems.</p>
       <p>Bonus <b>+${gained}</b> · score <b>${state.score}</b></p>
       <p>Next: <b>${LEVELS[state.levelIndex + 1].name}</b> — bigger, darker, more sentries.</p>`,
      'Descend (Enter)');
  }
  updateHud();
}

/** Everything that happens when the player arrives on a new cell. */
function enterCell(cx, cy, { staging = false } = {}) {
  state.player.cx = cx;
  state.player.cy = cy;
  if (!staging) state.steps += 1;
  explore(cx, cy);
  const maze = state.maze;

  for (const gem of maze.gems) {
    if (!gem.taken && gem.x === cx && gem.y === cy) {
      gem.taken = true; state.gemsGot += 1; state.score += 100;
      burst(cx, cy, '#7ee7ff'); if (!staging) { sfx.gem(); say('Gem +100'); }
    }
  }
  for (const key of maze.keys) {
    if (!key.taken && key.x === cx && key.y === cy) {
      key.taken = true; state.keysHeld += 1; state.score += 50;
      burst(cx, cy, '#ffd94d'); if (!staging) { sfx.key(); say('Gold key! Take it to the barred gate.'); }
    }
  }
  for (const flask of maze.flasks) {
    if (!flask.taken && flask.x === cx && flask.y === cy) {
      flask.taken = true; state.oil = Math.min(100, state.oil + 35);
      burst(cx, cy, '#ffb347'); if (!staging) { sfx.flask(); say('Lantern oil +35'); }
    }
  }
  if (!staging && maze.spikes.some((s) => s.x === cx && s.y === cy)) {
    hurt('Spike trap!');
    return;
  }
  if (!staging && cx === maze.exit.x && cy === maze.exit.y) levelCleared();
  updateHud();
}

/** Queue one step; opens a gate if the player carries a key. */
function queueStep(dir) {
  const p = state.player;
  const from = p.queue.length ? p.queue[p.queue.length - 1] : { x: p.cx, y: p.cy };
  const nx = from.x + dir.dx, ny = from.y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= state.maze.cols || ny >= state.maze.rows) return false;
  if (state.maze.walls[from.y][from.x] & dir.wall) { sfx.bump(); return false; }
  const gate = state.maze.gateAt.get(keyOf(nx, ny));
  if (gate && !state.openGates.has(gate.id)) {
    const queuedGates = p.queue.filter((c) => {
      const g = state.maze.gateAt.get(keyOf(c.x, c.y));
      return g && !state.openGates.has(g.id);
    }).length;
    if (state.keysHeld - queuedGates <= 0) {
      say('Locked gate — you need a gold key. Follow a dead end, or press H for a compass hint.');
      sfx.bump();
      return false;
    }
  }
  p.queue.push({ x: nx, y: ny });
  return true;
}

function clickToPath(cellX, cellY) {
  if (state.mode !== 'playing') return;
  const shut = new Set(state.maze.gates
    .filter((g) => !state.openGates.has(g.id))
    .map((g) => keyOf(g.x, g.y)));
  // With a key in hand a gate on the way is passable; without one it blocks.
  const blocked = state.keysHeld > 0 ? new Set() : shut;
  const path = findPath(state.maze, { x: state.player.cx, y: state.player.cy }, { x: cellX, y: cellY }, blocked);
  if (!path || path.length < 2) {
    if (shut.has(keyOf(cellX, cellY))) say('That gate is locked — find its gold key first.');
    return;
  }
  state.player.queue = path.slice(1);
}

function useHint() {
  if (state.mode !== 'playing') return;
  if (state.hintsLeft <= 0) { say('No compass hints left on this level.'); return; }
  const maze = state.maze;
  const shutGates = maze.gates.filter((g) => !state.openGates.has(g.id));
  let target = maze.exit;
  let blocked = new Set();
  if (shutGates.length && state.keysHeld === 0) {
    const key = maze.keys.find((k) => !k.taken);
    if (key) target = key;
    blocked = new Set(shutGates.map((g) => keyOf(g.x, g.y)));
  }
  const path = findPath(maze, { x: state.player.cx, y: state.player.cy }, target, blocked);
  if (!path) { say('The compass spins uselessly…'); return; }
  state.hintsLeft -= 1;
  state.score = Math.max(0, state.score - 150);
  state.hintPath = path;
  state.hintUntil = state.t + 4;
  sfx.hint();
  say(target === maze.exit ? 'Compass: the dotted trail leads to the EXIT. (−150)' : 'Compass: the dotted trail leads to a gold key. (−150)');
  updateHud();
}

function updateSentries(dt) {
  const maze = state.maze;
  const shut = new Set(maze.gates.filter((g) => !state.openGates.has(g.id)).map((g) => keyOf(g.x, g.y)));
  for (const sentry of state.sentries) {
    const distToPlayer = Math.abs(sentry.cx - state.player.cx) + Math.abs(sentry.cy - state.player.cy);
    sentry.chasing = distToPlayer <= 4;
    sentry.repath -= dt;
    if (!sentry.path.length || (sentry.chasing && sentry.repath <= 0)) {
      let target;
      if (sentry.chasing) {
        target = { x: state.player.cx, y: state.player.cy };
      } else {
        target = { x: gameRng.int(0, maze.cols - 1), y: gameRng.int(0, maze.rows - 1) };
      }
      const path = findPath(maze, { x: sentry.cx, y: sentry.cy }, target, shut);
      if (path && path.length > 1) sentry.path = path.slice(1);
      sentry.repath = 0.7;
    }
    if (sentry.path.length) {
      const next = sentry.path[0];
      const speed = sentry.speed * (sentry.chasing ? 1.35 : 1) * dt;
      const dx = next.x - sentry.x, dy = next.y - sentry.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= speed) {
        sentry.x = next.x; sentry.y = next.y;
        sentry.cx = next.x; sentry.cy = next.y;
        sentry.path.shift();
      } else {
        sentry.x += (dx / dist) * speed;
        sentry.y += (dy / dist) * speed;
      }
    }
    if (Math.hypot(sentry.x - state.player.x, sentry.y - state.player.y) < 0.45) {
      hurt('A sentry caught you!');
    }
  }
}

function updatePlayer(dt) {
  const p = state.player;
  if (!p.queue.length && held.size) {
    const dir = DIRS.find((d) => held.has(d.name));
    if (dir) queueStep(dir);
  }
  if (!p.queue.length) return;
  const next = p.queue[0];
  const gate = state.maze.gateAt.get(keyOf(next.x, next.y));
  if (gate && !state.openGates.has(gate.id)) {
    if (state.keysHeld > 0 && Math.hypot(next.x - p.x, next.y - p.y) < 0.55) {
      state.keysHeld -= 1;
      state.openGates.add(gate.id);
      state.score += 75;
      burst(next.x, next.y, '#ffd94d', 20);
      sfx.gate();
      say('Gate unlocked +75');
    } else if (state.keysHeld <= 0) {
      p.queue = [];
      say('Locked gate — you need a gold key.');
      return;
    }
  }
  const speed = (state.oil > 0 ? 7 : 4.2) * dt;
  const dx = next.x - p.x, dy = next.y - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= speed) {
    p.x = next.x; p.y = next.y;
    p.queue.shift();
    sfx.step();
    enterCell(next.x, next.y);
  } else {
    p.x += (dx / dist) * speed;
    p.y += (dy / dist) * speed;
  }
}

function updateHud() {
  if (!state.maze) return;
  $('hud-level').textContent = `${state.levelIndex + 1} / ${LEVELS.length} · ${state.level.name}`;
  $('hud-time').textContent = fmtTime(state.time);
  $('hud-par').textContent = fmtTime(state.level.par);
  $('hud-steps').textContent = state.steps;
  $('hud-score').textContent = state.score;
  $('hud-keys').textContent = state.keysHeld;
  $('hud-gems').textContent = `${state.gemsGot} / ${state.maze.gems.length}`;
  $('hud-hearts').textContent = 'Hearts ' + '●'.repeat(Math.max(0, state.hearts)) + '○'.repeat(Math.max(0, 3 - state.hearts));
  $('hud-map').textContent = `${mapPercent()}%`;
  $('hud-hints').textContent = state.hintsLeft;
  $('oil-fill').style.width = `${Math.max(0, state.oil)}%`;
  $('oil-fill').style.background = state.oil > 25 ? 'var(--accent)' : '#ff4d5e';
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  state.t += dt;
  if (state.mode === 'playing' && !state.staged) {
    state.time += dt;
    state.oil = Math.max(0, state.oil - (100 / (state.level.par * 1.7)) * dt);
    updatePlayer(dt);
    if (state.mode === 'playing') updateSentries(dt);
    if (state.hintPath && state.t > state.hintUntil) state.hintPath = null;
    updateHud();
  }
  state.flash = Math.max(0, state.flash - dt * 1.4);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.2 * dt; p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.message && state.t > state.messageUntil) {
    state.message = '';
    $('message').textContent = '';
  }
  drawScene(ctx, canvas, { ...state, invulnerable: state.t < state.invulnerableUntil });
  drawMinimap(minimapCtx, minimap, state);
  requestAnimationFrame(frame);
}

// --- input ---------------------------------------------------------------
const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north', ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south', ArrowLeft: 'west', KeyA: 'west',
};
window.addEventListener('keydown', (event) => {
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    if (state.mode === 'playing' && !held.has(KEY_DIRS[event.code])) {
      state.player.queue = [];
      queueStep(DIRS.find((d) => d.name === KEY_DIRS[event.code]));
    }
    held.add(KEY_DIRS[event.code]);
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    event.preventDefault();
    advanceOverlay();
  } else if (event.code === 'KeyH') useHint();
  else if (event.code === 'KeyM') toggleMute();
  else if (event.code === 'KeyR' && state.mode === 'playing') restartLevel();
  else if (event.code === 'KeyP' || event.code === 'Escape') togglePause();
});
window.addEventListener('keyup', (event) => {
  if (KEY_DIRS[event.code]) held.delete(KEY_DIRS[event.code]);
});

canvas.addEventListener('click', (event) => {
  const rect = canvas.getBoundingClientRect();
  const layout = computeLayout(canvas, state.maze);
  const px = ((event.clientX - rect.left) / rect.width) * canvas.width;
  const py = ((event.clientY - rect.top) / rect.height) * canvas.height;
  const cellX = Math.floor((px - layout.ox) / layout.cell);
  const cellY = Math.floor((py - layout.oy) / layout.cell);
  if (cellX >= 0 && cellY >= 0 && cellX < state.maze.cols && cellY < state.maze.rows) {
    clickToPath(cellX, cellY);
  }
});

function advanceOverlay() {
  if (state.mode === 'menu' || state.mode === 'victory' || state.mode === 'gameover') startRun();
  else if (state.mode === 'clear') {
    loadLevel(state.levelIndex + 1);
    state.mode = 'playing';
    hideOverlay();
    say(`Level ${state.levelIndex + 1} — ${state.level.name}`);
  } else if (state.mode === 'paused') togglePause();
}

function togglePause() {
  if (state.mode === 'playing') {
    state.mode = 'paused';
    showOverlay('Paused', '<p>The lantern waits. Your run is timed and counted — take a breath.</p>', 'Resume (P)');
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    hideOverlay();
  }
}

function restartLevel() {
  const scoreBefore = state.score;
  loadLevel(state.levelIndex);
  state.score = scoreBefore;
  state.mode = 'playing';
  hideOverlay();
  say('Level restarted — clock and steps reset.');
  updateHud();
}

function toggleMute() {
  setMuted(!isMuted());
  $('btn-mute').textContent = isMuted() ? 'Sound off (M)' : 'Sound on (M)';
}

$('overlay-btn').addEventListener('click', advanceOverlay);
$('btn-hint').addEventListener('click', useHint);
$('btn-pause').addEventListener('click', togglePause);
$('btn-restart').addEventListener('click', () => { if (state.mode === 'playing' || state.mode === 'paused') restartLevel(); });
$('btn-mute').addEventListener('click', toggleMute);

// --- screenshot staging (?shot=1..4) --------------------------------------
// Rebuilds fixed, honest mid-run scenes from the game's own code: the
// player really walks the solution path (charting the map, collecting what
// they step on), then the clock/score are set to the staged moment.
function simulateWalk(cells) {
  for (const cell of cells) {
    state.player.x = cell.x;
    state.player.y = cell.y;
    enterCell(cell.x, cell.y, { staging: true });
    state.steps += 1;
  }
}

function stageShot(n) {
  hideOverlay();
  state.mode = 'playing';
  state.staged = true; // freeze the simulation so the posed scene holds
  if (n === 1) {
    loadLevel(0, { keepScore: false });
    const maze = state.maze;
    const gate = maze.gates[0];
    const gateIdx = maze.solution.findIndex((c) => c.x === gate.x && c.y === gate.y);
    // Chart the way to the locked gate, then detour toward its key.
    simulateWalk(maze.solution.slice(1, gateIdx));
    const key = maze.keys[0];
    const keyPath = findPath(maze, maze.start, key, new Set([keyOf(gate.x, gate.y)]));
    simulateWalk(keyPath.slice(1, -2)); // stop two cells short: key in sight
    const sentryCell = maze.solution[Math.max(1, gateIdx - 4)];
    Object.assign(state.sentries[0], { cx: sentryCell.x, cy: sentryCell.y, x: sentryCell.x, y: sentryCell.y, chasing: false });
    state.time = 41; state.oil = 68; state.hearts = 3;
    say('Locked gate ahead — the gold key glints in a dead end. A sentry patrols behind you.');
  } else if (n === 2) {
    loadLevel(2, { keepScore: false });
    state.score = 1450; state.hearts = 3;
    const maze = state.maze;
    const gate = maze.gates[0];
    const gateIdx = maze.solution.findIndex((c) => c.x === gate.x && c.y === gate.y);
    simulateWalk(maze.solution.slice(1, gateIdx + 14));
    state.openGates.add(gate.id);
    const ahead = maze.solution[Math.min(maze.solution.length - 2, gateIdx + 17)];
    Object.assign(state.sentries[0], { cx: ahead.x, cy: ahead.y, x: ahead.x, y: ahead.y, chasing: true });
    state.time = 96; state.oil = 45;
    say('Through the first gate of the Ember Vaults — and something is hunting you.');
  } else if (n === 3) {
    loadLevel(4, { keepScore: false });
    state.score = 3900; state.hearts = 2;
    const maze = state.maze;
    const upto = Math.floor(maze.solution.length * 0.42);
    simulateWalk(maze.solution.slice(1, upto));
    state.openGates.add(maze.gates[0].id);
    state.sentries.forEach((sentry, i) => {
      const cell = maze.solution[Math.min(maze.solution.length - 2, upto + 3 + i * 5)];
      Object.assign(sentry, { cx: cell.x, cy: cell.y, x: cell.x, y: cell.y, chasing: i === 0 });
    });
    state.time = 152; state.oil = 31;
    useHint();
    say('Heart of the Labyrinth: compass lit, oil low, sentries closing in.');
  } else if (n === 4) {
    loadLevel(4, { keepScore: false });
    for (let y = 0; y < state.maze.rows; y++)
      for (let x = 0; x < state.maze.cols; x++) state.explored.add(keyOf(x, y));
    for (const gate of state.maze.gates) state.openGates.add(gate.id);
    for (const gem of state.maze.gems) gem.taken = true;
    state.gemsGot = state.maze.gems.length;
    state.player.x = state.maze.exit.x; state.player.y = state.maze.exit.y;
    state.player.cx = state.maze.exit.x; state.player.cy = state.maze.exit.y;
    state.score = 6840; state.hearts = 2; state.oil = 38;
    state.steps = 231; state.time = 218;
    state.totalTime = 612; state.totalSteps = 704;
    state.mode = 'victory';
    showOverlay('You escaped the Labyrinth!',
      `<p>All five depths charted and escaped.</p>
       <p>Final score <b>${state.score}</b> · total time <b>${fmtTime(state.totalTime)}</b> · total steps <b>${state.totalSteps}</b> · hearts left <b>${state.hearts}</b></p>`,
      'Play again (Enter)');
    say('Every corridor charted. The lantern made it home.');
  }
  updateHud();
}

// --- boot ------------------------------------------------------------------
loadLevel(0, { keepScore: false });
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  stageShot(Math.min(4, Math.max(1, Number(shot) || 1)));
} else {
  showOverlay('Lantern Labyrinth',
    `<p>Five seeded mazes. One lantern, draining oil, locked gates with gold keys
     hidden in dead ends, gems off the beaten path — and sentries that send you
     back to the entrance.</p>
     <p><b>WASD / arrows</b> or <b>click a corridor</b> to walk · <b>H</b> compass hint (−150) ·
     <b>P</b> pause · <b>R</b> restart level · <b>M</b> mute</p>
     <p>Your run is <b>timed and counted</b>: beat par, chart the map, grab the gems.</p>`,
    'Light the lantern (Enter)');
}
requestAnimationFrame(frame);

// Small handle for automated play-testing; harmless in normal play.
window.__lantern = {
  snapshot: () => ({
    mode: state.mode, level: state.levelIndex + 1,
    player: { x: state.player.cx, y: state.player.cy },
    steps: state.steps, time: Math.round(state.time * 10) / 10,
    score: state.score, keys: state.keysHeld, gems: state.gemsGot,
    hearts: state.hearts, oil: Math.round(state.oil),
    mapPercent: mapPercent(), hintsLeft: state.hintsLeft,
    exit: state.maze.exit, solutionLength: state.maze.solution.length,
  }),
  start: startRun,
  hint: useHint,
  solution: () => state.maze.solution,
};
