// renderer.js — all canvas drawing for Lantern Labyrinth.
// The whole maze is always on screen as a dim silhouette; corridors you
// have walked are lit, the lantern throws a warm pool of light around you,
// and the exit door glows through the dark so the goal is never a mystery.
// The sidebar minimap only fills in where you have actually been.

import { NORTH, EAST, SOUTH, WEST, keyOf } from './maze-generator.js';

/** Fit the maze into the canvas; returns cell size and top-left offset. */
export function computeLayout(canvas, maze) {
  const cell = Math.floor(Math.min(canvas.width / maze.cols, canvas.height / maze.rows));
  return {
    cell,
    ox: Math.round((canvas.width - cell * maze.cols) / 2),
    oy: Math.round((canvas.height - cell * maze.rows) / 2),
  };
}

const centre = (layout, x, y) => ({
  px: layout.ox + (x + 0.5) * layout.cell,
  py: layout.oy + (y + 0.5) * layout.cell,
});

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawKey(ctx, px, py, s, t) {
  const bob = Math.sin(t * 3 + px) * s * 0.05;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.strokeStyle = '#ffd94d';
  ctx.fillStyle = '#ffd94d';
  ctx.lineWidth = Math.max(2, s * 0.11);
  ctx.shadowColor = 'rgba(255,217,77,.9)';
  ctx.shadowBlur = s * 0.45;
  ctx.beginPath(); ctx.arc(-s * 0.16, 0, s * 0.17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(s * 0.34, 0);
  ctx.moveTo(s * 0.22, 0); ctx.lineTo(s * 0.22, s * 0.16);
  ctx.moveTo(s * 0.34, 0); ctx.lineTo(s * 0.34, s * 0.2);
  ctx.stroke();
  ctx.restore();
}

function drawGem(ctx, px, py, s, t, colour) {
  const bob = Math.sin(t * 2.4 + py) * s * 0.05;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = s * 0.4;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.3); ctx.lineTo(s * 0.22, -s * 0.05); ctx.lineTo(0, s * 0.34); ctx.lineTo(-s * 0.22, -s * 0.05);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.3); ctx.lineTo(s * 0.11, -s * 0.05); ctx.lineTo(-s * 0.11, -s * 0.05);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawFlask(ctx, px, py, s, t) {
  const bob = Math.sin(t * 2 + px * 0.7) * s * 0.04;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.shadowColor = 'rgba(255,170,60,.9)';
  ctx.shadowBlur = s * 0.4;
  ctx.fillStyle = '#ffb347';
  roundRect(ctx, -s * 0.16, -s * 0.05, s * 0.32, s * 0.36, s * 0.1); ctx.fill();
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-s * 0.07, -s * 0.28, s * 0.14, s * 0.24);
  ctx.fillStyle = 'rgba(255,255,255,.65)';
  ctx.fillRect(-s * 0.1, s * 0.02, s * 0.07, s * 0.22);
  ctx.restore();
}

function drawSpikes(ctx, px, py, s) {
  ctx.save();
  ctx.translate(px, py);
  ctx.fillStyle = '#c8ccd8';
  ctx.strokeStyle = 'rgba(0,0,0,.45)';
  ctx.lineWidth = 1;
  for (const dx of [-0.26, 0, 0.26]) {
    ctx.beginPath();
    ctx.moveTo((dx - 0.11) * s, s * 0.3);
    ctx.lineTo(dx * s, -s * 0.28);
    ctx.lineTo((dx + 0.11) * s, s * 0.3);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawGate(ctx, layout, gate, open, palette) {
  const { px, py } = centre(layout, gate.x, gate.y);
  const s = layout.cell;
  ctx.save();
  ctx.translate(px, py);
  if (open) ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#3a2c18';
  roundRect(ctx, -s * 0.42, -s * 0.42, s * 0.84, s * 0.84, s * 0.08); ctx.fill();
  ctx.strokeStyle = '#9aa3b8';
  ctx.lineWidth = Math.max(2, s * 0.07);
  for (const dx of [-0.28, -0.1, 0.1, 0.28]) {
    ctx.beginPath(); ctx.moveTo(dx * s, -s * 0.4); ctx.lineTo(dx * s, s * 0.4); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(-s * 0.42, 0); ctx.lineTo(s * 0.42, 0); ctx.stroke();
  if (!open) {
    ctx.fillStyle = palette.accent;
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = s * 0.35;
    roundRect(ctx, -s * 0.14, -s * 0.05, s * 0.28, s * 0.26, s * 0.05); ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.beginPath(); ctx.arc(0, -s * 0.05, s * 0.1, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#241a05';
    ctx.beginPath(); ctx.arc(0, s * 0.07, s * 0.045, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawExit(ctx, layout, maze, palette, t) {
  const { px, py } = centre(layout, maze.exit.x, maze.exit.y);
  const s = layout.cell;
  const pulse = 0.75 + Math.sin(t * 2.6) * 0.25;
  ctx.save();
  ctx.translate(px, py);
  const halo = ctx.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 1.5);
  halo.addColorStop(0, `rgba(${palette.glow},${0.55 * pulse})`);
  halo.addColorStop(1, `rgba(${palette.glow},0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(-s * 1.5, -s * 1.5, s * 3, s * 3);
  // Arched glowing door.
  ctx.fillStyle = palette.accent;
  ctx.shadowColor = palette.accent;
  ctx.shadowBlur = s * 0.5;
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, s * 0.42);
  ctx.lineTo(-s * 0.3, -s * 0.08);
  ctx.arc(0, -s * 0.08, s * 0.3, Math.PI, 0);
  ctx.lineTo(s * 0.3, s * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(20,14,4,.85)';
  ctx.beginPath();
  ctx.moveTo(-s * 0.19, s * 0.42);
  ctx.lineTo(-s * 0.19, -s * 0.06);
  ctx.arc(0, -s * 0.06, s * 0.19, Math.PI, 0);
  ctx.lineTo(s * 0.19, s * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff7dd';
  ctx.font = `800 ${Math.max(9, s * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', 0, -s * 0.52);
  ctx.restore();
}

function drawSentry(ctx, px, py, s, t, chasing) {
  ctx.save();
  ctx.translate(px, py + Math.sin(t * 4 + px) * s * 0.03);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.36, s * 0.28, s * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // Hooded cloak.
  ctx.fillStyle = chasing ? '#7a1f2b' : '#4a2438';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.42);
  ctx.quadraticCurveTo(s * 0.34, -s * 0.3, s * 0.3, s * 0.36);
  ctx.quadraticCurveTo(0, s * 0.24, -s * 0.3, s * 0.36);
  ctx.quadraticCurveTo(-s * 0.34, -s * 0.3, 0, -s * 0.42);
  ctx.fill();
  ctx.fillStyle = '#160a12';
  ctx.beginPath(); ctx.arc(0, -s * 0.16, s * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff4d5e';
  ctx.shadowColor = '#ff4d5e';
  ctx.shadowBlur = s * 0.3;
  for (const dx of [-0.07, 0.07]) {
    ctx.beginPath(); ctx.arc(dx * s, -s * 0.16, Math.max(1.6, s * 0.04), 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;
  if (chasing) {
    ctx.fillStyle = '#ffd94d';
    ctx.font = `900 ${Math.max(12, s * 0.42)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, -s * 0.52);
  }
  ctx.restore();
}

function drawPlayer(ctx, px, py, s, t, palette, invulnerable) {
  ctx.save();
  ctx.translate(px, py);
  if (invulnerable && Math.floor(t * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.38, s * 0.3, s * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = '#2e6f8e';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.44);
  ctx.quadraticCurveTo(s * 0.36, -s * 0.28, s * 0.3, s * 0.38);
  ctx.quadraticCurveTo(0, s * 0.26, -s * 0.3, s * 0.38);
  ctx.quadraticCurveTo(-s * 0.36, -s * 0.28, 0, -s * 0.44);
  ctx.fill();
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.beginPath(); ctx.arc(0, -s * 0.18, s * 0.2, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  // Face.
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(0, -s * 0.16, s * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22303c';
  for (const dx of [-0.06, 0.06]) {
    ctx.beginPath(); ctx.arc(dx * s, -s * 0.17, Math.max(1.4, s * 0.032), 0, Math.PI * 2); ctx.fill();
  }
  // The lantern, held out to one side.
  const lx = s * 0.38, ly = s * 0.08 + Math.sin(t * 3.2) * s * 0.03;
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = Math.max(1.5, s * 0.045);
  ctx.beginPath(); ctx.moveTo(s * 0.18, s * 0.05); ctx.lineTo(lx, ly - s * 0.14); ctx.stroke();
  ctx.fillStyle = '#3a2c18';
  roundRect(ctx, lx - s * 0.1, ly - s * 0.14, s * 0.2, s * 0.3, s * 0.04); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.shadowColor = '#ffcf5e';
  ctx.shadowBlur = s * 0.7;
  roundRect(ctx, lx - s * 0.06, ly - s * 0.09, s * 0.12, s * 0.2, s * 0.03); ctx.fill();
  ctx.restore();
}

/** Draw the full maze scene for one frame. */
export function drawScene(ctx, canvas, state) {
  const { maze, level, explored, openGates, player, sentries, particles, hintPath, t, oil } = state;
  const palette = level.palette;
  const layout = computeLayout(canvas, maze);
  const s = layout.cell;

  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, palette.wall);
  bg.addColorStop(1, '#0a0d18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const lanternR = (oil > 0 ? 3.1 : 1.6) * s;
  const pp = centre(layout, player.x, player.y);
  const seen = (x, y) => explored.has(keyOf(x, y)) ||
    Math.hypot(x - player.x, y - player.y) <= (oil > 0 ? 3.1 : 1.6);

  // Floors: lit where charted, a faint silhouette elsewhere.
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const px = layout.ox + x * s, py = layout.oy + y * s;
    if (explored.has(keyOf(x, y))) {
      ctx.fillStyle = (x + y) % 2 ? palette.explored : palette.floorAlt;
    } else if (seen(x, y)) {
      ctx.fillStyle = palette.floor;
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
    }
    ctx.fillRect(px, py, s, s);
  }

  // Entrance marker.
  {
    const { px, py } = centre(layout, maze.start.x, maze.start.y);
    ctx.save();
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.setLineDash([s * 0.12, s * 0.09]);
    ctx.beginPath(); ctx.arc(px, py, s * 0.34, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // Items and hazards (only where charted or inside the lantern light).
  for (const spike of maze.spikes) if (seen(spike.x, spike.y)) {
    const { px, py } = centre(layout, spike.x, spike.y);
    drawSpikes(ctx, px, py, s);
  }
  for (const gem of maze.gems) if (!gem.taken && seen(gem.x, gem.y)) {
    const { px, py } = centre(layout, gem.x, gem.y);
    drawGem(ctx, px, py, s, t, gem.id % 2 ? '#7ee7ff' : '#ff8fd6');
  }
  for (const flask of maze.flasks) if (!flask.taken && seen(flask.x, flask.y)) {
    const { px, py } = centre(layout, flask.x, flask.y);
    drawFlask(ctx, px, py, s, t);
  }
  for (const key of maze.keys) if (!key.taken && seen(key.x, key.y)) {
    const { px, py } = centre(layout, key.x, key.y);
    drawKey(ctx, px, py, s, t);
  }
  for (const gate of maze.gates) if (seen(gate.x, gate.y)) {
    drawGate(ctx, layout, gate, openGates.has(gate.id), palette);
  }

  drawExit(ctx, layout, maze, palette, t);

  // Compass hint: a dotted trail toward the next objective.
  if (hintPath && hintPath.length > 1) {
    ctx.save();
    ctx.fillStyle = palette.accent;
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = 8;
    hintPath.slice(1, 14).forEach((cell, i) => {
      const { px, py } = centre(layout, cell.x, cell.y);
      ctx.globalAlpha = Math.max(0.25, 1 - i * 0.07);
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2.5, s * 0.11) * (1 + Math.sin(t * 6 - i) * 0.25), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  // Walls on top, so corridors read clearly.
  ctx.lineCap = 'round';
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const px = layout.ox + x * s, py = layout.oy + y * s;
    const lit = seen(x, y);
    ctx.strokeStyle = lit ? palette.wallTop : 'rgba(160,170,210,0.28)';
    ctx.lineWidth = Math.max(2.5, s * 0.13);
    const w = maze.walls[y][x];
    ctx.beginPath();
    if (w & NORTH) { ctx.moveTo(px, py); ctx.lineTo(px + s, py); }
    if (w & WEST) { ctx.moveTo(px, py); ctx.lineTo(px, py + s); }
    if (x === maze.cols - 1 && (w & EAST)) { ctx.moveTo(px + s, py); ctx.lineTo(px + s, py + s); }
    if (y === maze.rows - 1 && (w & SOUTH)) { ctx.moveTo(px, py + s); ctx.lineTo(px + s, py + s); }
    ctx.stroke();
  }

  for (const sentry of sentries) {
    if (!seen(Math.round(sentry.x), Math.round(sentry.y))) continue;
    const { px, py } = centre(layout, sentry.x, sentry.y);
    drawSentry(ctx, px, py, s, t, sentry.chasing);
  }

  drawPlayer(ctx, pp.px, pp.py, s, t, palette, state.invulnerable);

  // Particles (pickups, gate bursts, hurt flashes).
  for (const p of particles) {
    const { px, py } = centre(layout, p.x, p.y);
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, s * 0.07 * p.size), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Lantern glow + darkness beyond it (silhouette stays faintly visible).
  const glow = ctx.createRadialGradient(pp.px, pp.py, s * 0.4, pp.px, pp.py, lanternR * 1.9);
  glow.addColorStop(0, `rgba(${palette.glow},0.20)`);
  glow.addColorStop(0.45, `rgba(${palette.glow},0.07)`);
  glow.addColorStop(1, 'rgba(4,6,14,0.40)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,60,80,${Math.min(0.35, state.flash)})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return layout;
}

/** Sidebar minimap: only charted corridors, plus you and the exit. */
export function drawMinimap(ctx, canvas, state) {
  const { maze, level, explored, openGates, player } = state;
  const palette = level.palette;
  ctx.fillStyle = '#0b0f1e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const cell = Math.min(canvas.width / maze.cols, canvas.height / maze.rows);
  const ox = (canvas.width - cell * maze.cols) / 2;
  const oy = (canvas.height - cell * maze.rows) / 2;

  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (!explored.has(keyOf(x, y))) continue;
    ctx.fillStyle = palette.explored;
    ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
  }
  ctx.strokeStyle = 'rgba(220,228,255,.55)';
  ctx.lineWidth = 1;
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (!explored.has(keyOf(x, y))) continue;
    const px = ox + x * cell, py = oy + y * cell, w = maze.walls[y][x];
    ctx.beginPath();
    if (w & NORTH) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (w & WEST) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (w & EAST) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    if (w & SOUTH) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    ctx.stroke();
  }
  const dot = (x, y, colour, r = 0.32) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, Math.max(2, cell * r), 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of maze.keys) if (!key.taken && explored.has(keyOf(key.x, key.y))) dot(key.x, key.y, '#ffd94d');
  for (const gate of maze.gates) if (explored.has(keyOf(gate.x, gate.y))) dot(gate.x, gate.y, openGates.has(gate.id) ? '#5c6a8a' : '#ff9e57');
  dot(maze.exit.x, maze.exit.y, palette.accent, 0.42);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ox + (player.x + 0.5) * cell, oy + (player.y + 0.5) * cell, Math.max(3, cell * 0.42), 0, Math.PI * 2);
  ctx.stroke();
  dot(player.x, player.y, '#ffffff', 0.3);
}
