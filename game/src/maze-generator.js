// maze-generator.js — seeded maze building and solvability for Lantern Labyrinth.
//
// A maze is a grid of cells; each cell stores a wall bitmask
// (N=1, E=2, S=4, W=8). Generation is a recursive backtracker, then a
// "braiding" pass knocks through some dead-end walls so the maze has loops
// to dodge sentries in instead of one forced corridor.
//
// Placement rules that keep every level fair:
//   * the exit is the cell farthest (by corridor distance) from the entrance;
//   * locked gates sit ON the entrance→exit solution path;
//   * each gate's gold key hides in a dead end that is reachable while that
//     gate (and every later gate) is still shut — verified with BFS here,
//     and re-verified over hundreds of seeds in the Node test run;
//   * gems and oil flasks sit off the solution path, so detours pay;
//   * spike traps never sit on the solution path, so a careful run is safe.

import { makeRng } from './rng.js';

export const NORTH = 1, EAST = 2, SOUTH = 4, WEST = 8;
export const DIRS = [
  { dx: 0, dy: -1, wall: NORTH, opposite: SOUTH, name: 'north' },
  { dx: 1, dy: 0, wall: EAST, opposite: WEST, name: 'east' },
  { dx: 0, dy: 1, wall: SOUTH, opposite: NORTH, name: 'south' },
  { dx: -1, dy: 0, wall: WEST, opposite: EAST, name: 'west' },
];

export const keyOf = (x, y) => `${x},${y}`;
export const inBounds = (maze, x, y) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;

/** Can the player step from (x,y) in direction `dir`? Locked gates block. */
export function canStep(maze, x, y, dir, openGates = new Set()) {
  const nx = x + dir.dx, ny = y + dir.dy;
  if (!inBounds(maze, nx, ny)) return false;
  if (maze.walls[y][x] & dir.wall) return false;
  const gate = maze.gateAt.get(keyOf(nx, ny));
  if (gate && !openGates.has(gate.id)) return false;
  return true;
}

/**
 * Breadth-first search over corridors. `blocked` is a Set of "x,y" cells
 * that cannot be entered (e.g. shut gates). Returns { dist, prev } maps.
 */
export function bfs(maze, start, blocked = new Set()) {
  const dist = new Map([[keyOf(start.x, start.y), 0]]);
  const prev = new Map();
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(keyOf(cur.x, cur.y));
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      if (!inBounds(maze, nx, ny)) continue;
      if (maze.walls[cur.y][cur.x] & dir.wall) continue;
      const k = keyOf(nx, ny);
      if (dist.has(k) || blocked.has(k)) continue;
      dist.set(k, d + 1);
      prev.set(k, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return { dist, prev };
}

/** Shortest corridor path from start to goal (inclusive), or null. */
export function findPath(maze, start, goal, blocked = new Set()) {
  if (start.x === goal.x && start.y === goal.y) return [{ x: start.x, y: start.y }];
  const { dist, prev } = bfs(maze, start, blocked);
  if (!dist.has(keyOf(goal.x, goal.y))) return null;
  const path = [{ x: goal.x, y: goal.y }];
  let cur = { x: goal.x, y: goal.y };
  while (!(cur.x === start.x && cur.y === start.y)) {
    cur = prev.get(keyOf(cur.x, cur.y));
    if (!cur) return null;
    path.push({ x: cur.x, y: cur.y });
  }
  return path.reverse();
}

function carveMaze(cols, rows, rng) {
  const walls = Array.from({ length: rows }, () => new Array(cols).fill(NORTH | EAST | SOUTH | WEST));
  const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
  const stack = [{ x: 0, y: rows - 1 }];
  visited[rows - 1][0] = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny][nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = rng.pick(options);
    const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
    walls[cur.y][cur.x] &= ~dir.wall;
    walls[ny][nx] &= ~dir.opposite;
    visited[ny][nx] = true;
    stack.push({ x: nx, y: ny });
  }
  return walls;
}

function openDegree(walls, cols, rows, x, y) {
  let degree = 0;
  for (const dir of DIRS) {
    const nx = x + dir.dx, ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    if (!(walls[y][x] & dir.wall)) degree++;
  }
  return degree;
}

/** Knock through a share of dead-end walls so the maze gains loops. */
function braid(walls, cols, rows, amount, rng) {
  const deadEnds = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      if (openDegree(walls, cols, rows, x, y) === 1) deadEnds.push({ x, y });
  rng.shuffle(deadEnds);
  for (const cell of deadEnds) {
    if (!rng.chance(amount)) continue;
    if (openDegree(walls, cols, rows, cell.x, cell.y) !== 1) continue;
    const closed = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx, ny = cell.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (walls[cell.y][cell.x] & dir.wall);
    });
    if (!closed.length) continue;
    const dir = rng.pick(closed);
    walls[cell.y][cell.x] &= ~dir.wall;
    walls[cell.y + dir.dy][cell.x + dir.dx] &= ~dir.opposite;
  }
}

/**
 * Build one level. `level` is a LEVELS entry; `seed` overrides its seed
 * (the solvability sweep uses this). Returns the maze plus every placed
 * feature, ready for the game and renderer.
 */
export function generateMaze(level, seed = level.seed) {
  const rng = makeRng(seed);
  const { cols, rows } = level;
  const walls = carveMaze(cols, rows, rng);
  braid(walls, cols, rows, level.braid, rng);

  const maze = {
    cols, rows, walls,
    start: { x: 0, y: rows - 1 },
    exit: null, solution: [], gates: [], gateAt: new Map(),
    keys: [], gems: [], flasks: [], spikes: [], sentrySpawns: [],
  };

  // Exit: the farthest cell from the entrance by corridor distance.
  const fromStart = bfs(maze, maze.start);
  let best = -1;
  for (const [k, d] of fromStart.dist) {
    if (d > best) { best = d; const [x, y] = k.split(',').map(Number); maze.exit = { x, y }; }
  }
  maze.solution = findPath(maze, maze.start, maze.exit);
  const onSolution = new Set(maze.solution.map((c) => keyOf(c.x, c.y)));
  const taken = new Set([keyOf(maze.start.x, maze.start.y), keyOf(maze.exit.x, maze.exit.y)]);

  // Gates on the solution path, spread along its length.
  const path = maze.solution;
  for (let i = 0; i < level.gates; i++) {
    const at = Math.floor(((i + 1) / (level.gates + 1)) * (path.length - 2)) + 1;
    let cell = path[Math.min(at, path.length - 2)];
    let guard = 0;
    while (taken.has(keyOf(cell.x, cell.y)) && guard++ < path.length) {
      cell = path[(at + guard) % (path.length - 1) || 1];
    }
    const gate = { id: i, x: cell.x, y: cell.y };
    maze.gates.push(gate);
    maze.gateAt.set(keyOf(cell.x, cell.y), gate);
    taken.add(keyOf(cell.x, cell.y));
  }

  // Keys: dead ends reachable while this gate and all later gates are shut.
  const deadEnds = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      if (openDegree(walls, cols, rows, x, y) === 1) deadEnds.push({ x, y });

  for (const gate of maze.gates) {
    const shut = new Set(maze.gates.filter((g) => g.id >= gate.id).map((g) => keyOf(g.x, g.y)));
    const reach = bfs(maze, maze.start, shut).dist;
    let pool = deadEnds.filter((c) => reach.has(keyOf(c.x, c.y)) && !taken.has(keyOf(c.x, c.y)));
    if (!pool.length) { // fall back to any reachable off-path cell
      pool = [...reach.keys()].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; })
        .filter((c) => !taken.has(keyOf(c.x, c.y)) && !onSolution.has(keyOf(c.x, c.y)));
    }
    if (!pool.length) { // last resort: any reachable free cell (a snake maze)
      pool = [...reach.keys()].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; })
        .filter((c) => !taken.has(keyOf(c.x, c.y)));
    }
    // Prefer the deepest detour: farthest reachable dead end, with jitter.
    pool.sort((a, b) => (reach.get(keyOf(b.x, b.y)) + rng.range(0, 6)) - (reach.get(keyOf(a.x, a.y)) + rng.range(0, 6)));
    const cell = pool[0];
    maze.keys.push({ id: gate.id, x: cell.x, y: cell.y, taken: false });
    taken.add(keyOf(cell.x, cell.y));
  }

  // Off-path loot and hazards, scattered by distance from the entrance.
  const scatter = (count, { offPath = true, minDist = 4 } = {}) => {
    const pool = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const k = keyOf(x, y);
      if (taken.has(k)) continue;
      if (offPath && onSolution.has(k)) continue;
      if ((fromStart.dist.get(k) ?? 0) < minDist) continue;
      pool.push({ x, y });
    }
    rng.shuffle(pool);
    const chosen = pool.slice(0, count);
    for (const c of chosen) taken.add(keyOf(c.x, c.y));
    return chosen;
  };

  maze.gems = scatter(level.gems).map((c, i) => ({ id: i, ...c, taken: false }));
  maze.flasks = scatter(level.flasks).map((c, i) => ({ id: i, ...c, taken: false }));
  maze.spikes = scatter(level.spikes, { minDist: 6 }).map((c, i) => ({ id: i, ...c }));

  // Sentries spawn far from the entrance so the opening moves are safe.
  const farCells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const k = keyOf(x, y);
    if (!taken.has(k) && (fromStart.dist.get(k) ?? 0) >= Math.floor(best * 0.45)) farCells.push({ x, y });
  }
  rng.shuffle(farCells);
  maze.sentrySpawns = farCells.slice(0, level.sentries);

  return maze;
}

/**
 * Prove a generated maze can be finished: walk gate by gate, checking each
 * key is reachable with the gates still shut, then that the exit is
 * reachable once every gate is open. Returns true/false, never throws.
 */
export function verifySolvable(maze) {
  const open = new Set();
  for (const gate of maze.gates) {
    const shut = new Set(maze.gates.filter((g) => !open.has(g.id)).map((g) => keyOf(g.x, g.y)));
    const key = maze.keys.find((k) => k.id === gate.id);
    if (!key) return false;
    if (!findPath(maze, maze.start, key, shut)) return false;
    open.add(gate.id);
  }
  return findPath(maze, maze.start, maze.exit) !== null;
}
