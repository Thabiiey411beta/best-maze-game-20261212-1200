// Maze generation: a recursive backtracker carves a perfect maze, a braiding
// pass knocks out some dead ends so wrong turns loop instead of stopping, and
// then keys, gates, gems, traps, oil and sentry posts are placed by distance
// from the entrance so the interesting things are never next to the door.

import { makeRng, shuffle } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function cellKey(x, y) {
  return x + ',' + y;
}

function blankGrid(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  return cells;
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

function carvePassages(rng, maze) {
  const stack = [cellAt(maze, 0, 0)];
  stack[0].visited = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const next = cellAt(maze, current.x + dir.dx, current.y + dir.dy);
      return next && !next.visited;
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(rng() * options.length)];
    const next = cellAt(maze, current.x + dir.dx, current.y + dir.dy);
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
}

function braidDeadEnds(rng, maze, fraction) {
  for (const cell of maze.cells) {
    const open = DIRS.filter((dir) => !cell.walls[dir.wall]);
    if (open.length !== 1 || rng() > fraction) continue;
    const closed = DIRS.filter((dir) => {
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      return next && cell.walls[dir.wall];
    });
    if (!closed.length) continue;
    const dir = closed[Math.floor(rng() * closed.length)];
    const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
  }
}

// Breadth-first distances (and parents) from a cell, honouring walls and any
// locked gates the caller says are shut.
export function bfsFrom(maze, start, blocked = new Set()) {
  const dist = new Map([[cellKey(start.x, start.y), 0]]);
  const parent = new Map();
  const queue = [{ x: start.x, y: start.y }];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const d = dist.get(cellKey(current.x, current.y));
    const cell = cellAt(maze, current.x, current.y);
    for (const dir of DIRS) {
      if (cell.walls[dir.wall]) continue;
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      const key = cellKey(nx, ny);
      if (dist.has(key) || blocked.has(key)) continue;
      dist.set(key, d + 1);
      parent.set(key, cellKey(current.x, current.y));
      queue.push({ x: nx, y: ny });
    }
  }
  return { dist, parent };
}

export function pathBetween(maze, start, goal, blocked = new Set()) {
  const { dist, parent } = bfsFrom(maze, start, blocked);
  const goalKey = cellKey(goal.x, goal.y);
  if (!dist.has(goalKey)) return null;
  const path = [];
  let key = goalKey;
  while (key) {
    const [x, y] = key.split(',').map(Number);
    path.push({ x, y });
    key = parent.get(key);
  }
  return path.reverse();
}

function farCells(maze, dist, used, minDist) {
  return maze.cells
    .filter((cell) => {
      const d = dist.get(cellKey(cell.x, cell.y));
      return d !== undefined && d >= minDist && !used.has(cellKey(cell.x, cell.y));
    })
    .sort((a, b) => dist.get(cellKey(b.x, b.y)) - dist.get(cellKey(a.x, a.y)));
}

export function generateMaze(level, seed) {
  const rng = makeRng(seed);
  const maze = { cols: level.cols, rows: level.rows, cells: blankGrid(level.cols, level.rows) };
  carvePassages(rng, maze);
  braidDeadEnds(rng, maze, level.braid);

  const start = { x: 0, y: level.rows - 1 };
  const fromStart = bfsFrom(maze, start);
  // The exit is the farthest cell from the entrance: the way out is worth finding.
  const byDistance = farCells(maze, fromStart.dist, new Set([cellKey(start.x, start.y)]), 1);
  const exitCell = byDistance[0];
  const exit = { x: exitCell.x, y: exitCell.y };
  const solution = pathBetween(maze, start, exit);
  const solutionKeys = new Set(solution.map((c) => cellKey(c.x, c.y)));

  const used = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  const take = (candidates, count) => {
    const chosen = [];
    for (const cell of shuffle(rng, candidates)) {
      if (chosen.length >= count) break;
      const key = cellKey(cell.x, cell.y);
      if (used.has(key)) continue;
      used.add(key);
      chosen.push({ x: cell.x, y: cell.y });
    }
    return chosen;
  };

  // Locked gates sit ON the solution path, spread along it, so the exit is
  // sealed until every key is found. Keys sit OFF the path, deep in dead ends.
  const gates = [];
  for (let i = 0; i < level.keys; i++) {
    const at = Math.floor(((i + 1) / (level.keys + 1)) * (solution.length - 2)) + 1;
    const cell = solution[Math.min(at, solution.length - 2)];
    if (!used.has(cellKey(cell.x, cell.y))) {
      used.add(cellKey(cell.x, cell.y));
      gates.push({ x: cell.x, y: cell.y, open: false });
    }
  }
  // Keys must be reachable with every gate shut, or a key could hide behind
  // the very gate it opens and the level would be impossible.
  const gateKeys = new Set(gates.map((g) => cellKey(g.x, g.y)));
  const shutDist = bfsFrom(maze, start, gateKeys).dist;
  const reachableShut = (cell) => shutDist.has(cellKey(cell.x, cell.y));
  const deadEnds = maze.cells.filter((cell) => {
    const open = DIRS.filter((dir) => !cell.walls[dir.wall]).length;
    const d = shutDist.get(cellKey(cell.x, cell.y)) || 0;
    return open === 1 && d > level.cols / 3 && reachableShut(cell) && !solutionKeys.has(cellKey(cell.x, cell.y));
  });
  const keyPool = deadEnds.length >= gates.length
    ? deadEnds
    : maze.cells.filter((cell) => reachableShut(cell) && !solutionKeys.has(cellKey(cell.x, cell.y)));
  const keys = take(keyPool, gates.length).map((cell) => ({ ...cell, taken: false }));

  const offPath = maze.cells.filter((cell) => !solutionKeys.has(cellKey(cell.x, cell.y)));
  const gems = take(offPath, level.gems).map((cell) => ({ ...cell, taken: false }));
  const oil = take(maze.cells, level.oil).map((cell) => ({ ...cell, taken: false }));
  const traps = take(offPath, level.traps).map((cell) => ({ ...cell, sprung: false }));
  const sentryPosts = take(farCells(maze, fromStart.dist, used, Math.floor(level.cols * 0.7)), level.sentries);

  return { ...maze, start, exit, solution, gates, keys, gems, oil, traps, sentryPosts, seed };
}

// A maze is only handed to the player if it can actually be finished: with
// every gate open the exit is reachable, and every key is reachable with the
// gates shut (so no key hides behind its own gate).
export function verifyMaze(maze) {
  const gateKeys = new Set(maze.gates.map((g) => cellKey(g.x, g.y)));
  const shut = bfsFrom(maze, maze.start, gateKeys);
  for (const key of maze.keys) {
    if (!shut.dist.has(cellKey(key.x, key.y))) return false;
  }
  const open = bfsFrom(maze, maze.start);
  return open.dist.has(cellKey(maze.exit.x, maze.exit.y));
}
