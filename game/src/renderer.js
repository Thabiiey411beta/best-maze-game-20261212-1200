// Drawing the labyrinth: explored corridors glow under the lantern, the rest
// is a faint silhouette, and the minimap in the corner fills in cell by cell
// as the player walks. Everything is canvas shapes — no image assets.

import { cellKey } from './maze-generator.js';

export function makeParticles() {
  return { list: [] };
}

export function burst(particles, x, y, colour, count = 18, speed = 90) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.3 + Math.random() * 0.9);
    particles.list.push({
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 30,
      life: 0.7 + Math.random() * 0.5,
      age: 0,
      colour,
      size: 2 + Math.random() * 3,
    });
  }
}

export function stepParticles(particles, dt) {
  for (const p of particles.list) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 160 * dt;
  }
  particles.list = particles.list.filter((p) => p.age < p.life);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloor(ctx, game, view) {
  const { maze, explored, level } = game;
  const pal = level.palette;
  for (const cell of maze.cells) {
    const seen = explored.has(cellKey(cell.x, cell.y));
    const x = view.ox + cell.x * view.cell;
    const y = view.oy + cell.y * view.cell;
    ctx.fillStyle = seen
      ? ((cell.x + cell.y) % 2 ? pal.floor : pal.floorAlt)
      : 'rgba(10,14,20,0.92)';
    ctx.fillRect(x, y, view.cell + 1, view.cell + 1);
    if (seen) {
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fillRect(x + 2, y + 2, view.cell - 4, 2);
    }
  }
}

function drawWalls(ctx, game, view) {
  const { maze, explored, level } = game;
  const pal = level.palette;
  const t = Math.max(3, view.cell * 0.16);
  for (const cell of maze.cells) {
    const seen = explored.has(cellKey(cell.x, cell.y));
    const x = view.ox + cell.x * view.cell;
    const y = view.oy + cell.y * view.cell;
    const c = view.cell;
    ctx.fillStyle = seen ? pal.wall : 'rgba(70,90,110,0.20)';
    if (cell.walls.n) ctx.fillRect(x - t / 2, y - t / 2, c + t, t);
    if (cell.walls.s) ctx.fillRect(x - t / 2, y + c - t / 2, c + t, t);
    if (cell.walls.w) ctx.fillRect(x - t / 2, y - t / 2, t, c + t);
    if (cell.walls.e) ctx.fillRect(x + c - t / 2, y - t / 2, t, c + t);
    if (seen) {
      ctx.fillStyle = pal.wallTop;
      if (cell.walls.n) ctx.fillRect(x - t / 2, y - t / 2, c + t, 2);
      if (cell.walls.w) ctx.fillRect(x - t / 2, y - t / 2, 2, c + t);
    }
  }
}

function centre(view, x, y) {
  return [view.ox + (x + 0.5) * view.cell, view.oy + (y + 0.5) * view.cell];
}

function drawExit(ctx, game, view, now) {
  const [x, y] = centre(view, game.maze.exit.x, game.maze.exit.y);
  const r = view.cell * 0.38;
  const pulse = 1 + Math.sin(now / 280) * 0.10;
  const glow = ctx.createRadialGradient(x, y, 2, x, y, r * 2.4 * pulse);
  glow.addColorStop(0, 'rgba(120,255,170,0.85)');
  glow.addColorStop(0.45, 'rgba(60,220,140,0.35)');
  glow.addColorStop(1, 'rgba(60,220,140,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 2.4 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7dffb0';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#d8ffe6';
  ctx.font = `bold ${Math.max(11, view.cell * 0.42)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', x, y);
}

function drawKey(ctx, x, y, cell, now) {
  const bob = Math.sin(now / 320 + x) * cell * 0.05;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.strokeStyle = '#ffd166';
  ctx.fillStyle = '#ffd166';
  ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.beginPath(); ctx.arc(-cell * 0.14, 0, cell * 0.16, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(cell * 0.34, 0);
  ctx.moveTo(cell * 0.24, 0); ctx.lineTo(cell * 0.24, cell * 0.16);
  ctx.moveTo(cell * 0.34, 0); ctx.lineTo(cell * 0.34, cell * 0.20);
  ctx.stroke();
  ctx.restore();
}

function drawGem(ctx, x, y, cell, now) {
  const bob = Math.sin(now / 300 + y) * cell * 0.05;
  const r = cell * 0.24;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = '#5ee1ff';
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.8, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.4, -r * 0.1); ctx.lineTo(0, r * 0.35); ctx.lineTo(-r * 0.4, -r * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawGate(ctx, x, y, cell) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(30,20,8,0.85)';
  ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
  ctx.fillStyle = '#c9973f';
  for (let i = -1; i <= 1; i++) ctx.fillRect(i * cell * 0.28 - 2, -cell / 2, 4, cell);
  ctx.fillRect(-cell / 2, -3, cell, 6);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(0, 0, cell * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2a08';
  ctx.beginPath(); ctx.arc(0, -cell * 0.03, cell * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-2, 0, 4, cell * 0.12);
  ctx.restore();
}

function drawTrap(ctx, x, y, cell, sprung) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = sprung ? '#5a2d2d' : '#7a3b3b';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell * 0.26 - cell * 0.11, cell * 0.22);
    ctx.lineTo(i * cell * 0.26, -cell * 0.20);
    ctx.lineTo(i * cell * 0.26 + cell * 0.11, cell * 0.22);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawOil(ctx, x, y, cell, now) {
  const bob = Math.sin(now / 360 + x * 2) * cell * 0.04;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = '#ff9f43';
  roundRect(ctx, -cell * 0.16, -cell * 0.05, cell * 0.32, cell * 0.34, 4); ctx.fill();
  ctx.fillStyle = '#ffe3b3';
  ctx.fillRect(-cell * 0.07, -cell * 0.24, cell * 0.14, cell * 0.20);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(0, cell * 0.12, cell * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawItems(ctx, game, view, now) {
  const { maze, explored } = game;
  const visible = (item) => explored.has(cellKey(item.x, item.y));
  for (const trap of maze.traps) if (visible(trap)) drawTrap(ctx, ...centre(view, trap.x, trap.y), view.cell, trap.sprung);
  for (const gem of maze.gems) if (!gem.taken && visible(gem)) drawGem(ctx, ...centre(view, gem.x, gem.y), view.cell, now);
  for (const oil of maze.oil) if (!oil.taken && visible(oil)) drawOil(ctx, ...centre(view, oil.x, oil.y), view.cell, now);
  for (const key of maze.keys) if (!key.taken && visible(key)) drawKey(ctx, ...centre(view, key.x, key.y), view.cell, now);
  for (const gate of maze.gates) if (!gate.open) drawGate(ctx, ...centre(view, gate.x, gate.y), view.cell);
}

function drawSentry(ctx, sentry, view, now) {
  const [x, y] = centre(view, sentry.px, sentry.py);
  const r = view.cell * 0.34;
  const hover = Math.sin(now / 240 + sentry.phase) * 2;
  ctx.save();
  ctx.translate(x, y + hover);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2);
  glow.addColorStop(0, sentry.chasing ? 'rgba(255,80,80,0.55)' : 'rgba(255,120,80,0.28)');
  glow.addColorStop(1, 'rgba(255,80,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, r * 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b2030';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = sentry.chasing ? '#ff5c5c' : '#ff9f68';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = sentry.chasing ? '#ff4040' : '#ffb35c';
  ctx.beginPath(); ctx.arc(sentry.lookX * r * 0.35, sentry.lookY * r * 0.35, r * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a0d0d';
  ctx.beginPath(); ctx.arc(sentry.lookX * r * 0.5, sentry.lookY * r * 0.5, r * 0.20, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, game, view, now) {
  const [x, y] = centre(view, game.player.px, game.player.py);
  const r = view.cell * 0.36;
  const light = view.cell * (1.6 + game.lantern * 2.6);
  const glow = ctx.createRadialGradient(x, y, 4, x, y, light);
  glow.addColorStop(0, 'rgba(255,209,102,0.34)');
  glow.addColorStop(0.6, 'rgba(255,180,84,0.12)');
  glow.addColorStop(1, 'rgba(255,180,84,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, light, 0, Math.PI * 2); ctx.fill();

  const bob = game.player.moving ? Math.abs(Math.sin(now / 90)) * 3 : Math.sin(now / 500) * 1;
  ctx.save();
  ctx.translate(x, y - bob);
  ctx.fillStyle = '#274b73';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.05);
  ctx.quadraticCurveTo(r * 0.95, -r * 0.2, r * 0.8, r);
  ctx.quadraticCurveTo(0, r * 1.25, -r * 0.8, r);
  ctx.quadraticCurveTo(-r * 0.95, -r * 0.2, 0, -r * 1.05);
  ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(0, -r * 0.38, r * 0.46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#17324f';
  ctx.beginPath(); ctx.arc(0, -r * 0.58, r * 0.52, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1c1c22';
  ctx.beginPath(); ctx.arc(-r * 0.17, -r * 0.36, r * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.17, -r * 0.36, r * 0.07, 0, Math.PI * 2); ctx.fill();
  // The lantern itself, swinging at the player's side.
  const swing = Math.sin(now / 260) * r * 0.12;
  ctx.strokeStyle = '#8a6a2f';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(r * 0.55, r * 0.1); ctx.lineTo(r * 0.95 + swing, r * 0.42); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, r * 0.8 + swing, r * 0.42, r * 0.34, r * 0.44, 3); ctx.fill();
  ctx.fillStyle = '#fff7d6';
  ctx.beginPath(); ctx.arc(r * 0.97 + swing, r * 0.64, r * 0.11, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawHintArrow(ctx, game, view, now) {
  if (!game.hintUntil || now > game.hintUntil) return;
  const target = game.hintTarget;
  if (!target) return;
  const [px, py] = centre(view, game.player.px, game.player.py);
  const [tx, ty] = centre(view, target.x, target.y);
  const angle = Math.atan2(ty - py, tx - px);
  const r = view.cell * 1.15;
  ctx.save();
  ctx.translate(px + Math.cos(angle) * r, py + Math.sin(angle) * r);
  ctx.rotate(angle);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(view.cell * 0.4, 0);
  ctx.lineTo(-view.cell * 0.25, -view.cell * 0.24);
  ctx.lineTo(-view.cell * 0.25, view.cell * 0.24);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 7]);
  ctx.beginPath(); ctx.arc(tx, ty, view.cell * 0.55, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}

function drawPathPreview(ctx, game, view) {
  if (!game.clickPath || game.clickPath.length < 2) return;
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (const cell of game.clickPath.slice(1)) {
    const [x, y] = centre(view, cell.x, cell.y);
    ctx.beginPath(); ctx.arc(x, y, Math.max(2, view.cell * 0.09), 0, Math.PI * 2); ctx.fill();
  }
}

export function drawMinimap(ctx, game, box) {
  const { maze, explored, level } = game;
  const cell = Math.min(box.w / maze.cols, box.h / maze.rows);
  const ox = box.x + (box.w - cell * maze.cols) / 2;
  const oy = box.y + (box.h - cell * maze.rows) / 2;
  ctx.fillStyle = 'rgba(8,12,18,0.9)';
  roundRect(ctx, box.x - 6, box.y - 6, box.w + 12, box.h + 12, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.stroke();
  for (const c of maze.cells) {
    if (!explored.has(cellKey(c.x, c.y))) continue;
    ctx.fillStyle = level.palette.wallTop;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell + 0.5, cell + 0.5);
    ctx.globalAlpha = 1;
  }
  const dot = (x, y, colour, r = 3) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of maze.keys) if (!key.taken && explored.has(cellKey(key.x, key.y))) dot(key.x, key.y, '#ffd166');
  for (const gate of maze.gates) if (!gate.open) dot(gate.x, gate.y, '#c9973f', 3.5);
  dot(maze.exit.x, maze.exit.y, '#7dffb0', 4);
  for (const sentry of game.sentries) dot(sentry.px, sentry.py, '#ff5c5c', 3);
  dot(game.player.px, game.player.py, '#ffffff', 4);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ox + (game.player.px + 0.5) * cell, oy + (game.player.py + 0.5) * cell, 6, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawGame(ctx, game, view, now) {
  ctx.clearRect(0, 0, view.width, view.height);
  const bg = ctx.createLinearGradient(0, 0, 0, view.height);
  bg.addColorStop(0, '#0d1620');
  bg.addColorStop(1, '#081018');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, view.width, view.height);
  drawFloor(ctx, game, view);
  drawItems(ctx, game, view, now);
  drawExit(ctx, game, view, now);
  drawPathPreview(ctx, game, view);
  drawWalls(ctx, game, view);
  for (const sentry of game.sentries) drawSentry(ctx, sentry, view, now);
  drawPlayer(ctx, game, view, now);
  drawHintArrow(ctx, game, view, now);
  for (const p of game.particles.list) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (game.flashUntil && now < game.flashUntil) {
    ctx.fillStyle = game.flashColour;
    ctx.fillRect(0, 0, view.width, view.height);
  }
}
