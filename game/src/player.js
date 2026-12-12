// Wren, the lantern keeper: smooth free movement with wall collision,
// lantern radius that shrinks with oil and gloom, and the oil economy.

import { ECONOMY } from './config.js';
import { wallBetween, DIR } from './maze.js';

export function makePlayer(maze) {
  return {
    // Pixel position, centre of the start cell (maze-local coordinates).
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    cellX: 0,
    cellY: 0,
    oil: ECONOMY.oilStart,
    hasKey: false,
    flares: ECONOMY.flareStart,
    moths: 0,
    surgeUntil: 0,
    facing: 1,
  };
}

export function placeAtCell(player, maze, tile, cx, cy) {
  player.x = (cx + 0.5) * tile;
  player.y = (cy + 0.5) * tile;
  player.cellX = cx;
  player.cellY = cy;
  player.vx = 0;
  player.vy = 0;
}

// Resolve a circle against the maze walls: slide along walls, never tunnel.
export function movePlayer(player, maze, tile, dt, input, now) {
  let ax = 0;
  let ay = 0;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  if (ax !== 0 && ay !== 0) {
    ax *= Math.SQRT1_2;
    ay *= Math.SQRT1_2;
  }
  const speed = ECONOMY.playerSpeedPx;
  const targetVx = ax * speed;
  const targetVy = ay * speed;
  // Snappy acceleration and hard braking: movement answers at once and
  // stops within a couple of pixels of release — no coasting past a turn.
  const k = 1 - Math.pow(0.0000001, dt);
  player.vx += (targetVx - player.vx) * k;
  player.vy += (targetVy - player.vy) * k;
  if (ax === 0) player.vx = 0;
  if (ay === 0) player.vy = 0;
  if (ax !== 0) player.facing = ax > 0 ? 1 : -1;

  stepAxis(player, maze, tile, player.vx * dt, true);
  stepAxis(player, maze, tile, player.vy * dt, false);

  player.cellX = Math.floor(player.x / tile);
  player.cellY = Math.floor(player.y / tile);

  // Oil drains with time; twice as fast while a Gloom Surge runs.
  const inSurge = now < player.surgeUntil;
  player.oil = Math.max(0, player.oil - ECONOMY.oilDrainPerSec * (inSurge ? ECONOMY.oilSurgeMult : 1) * dt);
}

function stepAxis(player, maze, tile, delta, isX) {
  if (delta === 0) return;
  const r = ECONOMY.playerRadiusPx;
  if (isX) player.x += delta;
  else player.y += delta;
  const minCX = Math.floor((player.x - r) / tile);
  const maxCX = Math.floor((player.x + r) / tile);
  const minCY = Math.floor((player.y - r) / tile);
  const maxCY = Math.floor((player.y + r) / tile);
  for (let cy = minCY; cy <= maxCY; cy++) {
    for (let cx = minCX; cx <= maxCX; cx++) {
      if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) {
        // Outer border is solid: push back inside.
        if (isX) player.x = clamp(player.x, r, maze.cols * tile - r);
        else player.y = clamp(player.y, r, maze.rows * tile - r);
        continue;
      }
      // Only the neighbour on the axis being moved can block this step,
      // and the push goes away from that neighbour — never along the
      // other axis, and never backwards through the player.
      const pcx = Math.floor(player.x / tile);
      const pcy = Math.floor(player.y / tile);
      if (isX) {
        if (cy !== pcy || Math.abs(cx - pcx) !== 1) continue;
        const d = cx > pcx ? 1 : 3;
        if (!edgeBlocked(maze, player, pcx, pcy, d)) continue;
        if (!circleHitsCell(player, cx, cy, tile, r)) continue;
        player.x = cx > pcx ? cx * tile - r - 0.01 : (cx + 1) * tile + r + 0.01;
        player.vx = 0;
      } else {
        if (cx !== pcx || Math.abs(cy - pcy) !== 1) continue;
        const d = cy > pcy ? 2 : 0;
        if (!edgeBlocked(maze, player, pcx, pcy, d)) continue;
        if (!circleHitsCell(player, cx, cy, tile, r)) continue;
        player.y = cy > pcy ? cy * tile - r - 0.01 : (cy + 1) * tile + r + 0.01;
        player.vy = 0;
      }
    }
  }
}

// A wall edge — or a locked brass gate — blocks the step. The gate is
// checked from BOTH sides, so no second approach into the exit can slip past.
function edgeBlocked(maze, player, pcx, pcy, d) {
  if (maze.gate && !player.hasKey) {
    const g = maze.gate;
    const nx = pcx + DIR[d].dx;
    const ny = pcy + DIR[d].dy;
    if ((g.x === pcx && g.y === pcy && g.dir === d) || (g.x === nx && g.y === ny && g.dir === DIR[d].opp)) {
      return true;
    }
  }
  return wallBetween(maze, pcx, pcy, d);
}

// Circle vs cell block, closest-point test.
function circleHitsCell(player, cx, cy, tile, r) {
  const bx = cx * tile;
  const by = cy * tile;
  const nx = Math.max(bx, Math.min(player.x, bx + tile));
  const ny = Math.max(by, Math.min(player.y, by + tile));
  const ddx = player.x - nx;
  const ddy = player.y - ny;
  return ddx * ddx + ddy * ddy < r * r;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Lantern radius right now: oil throttles it, gloom throttles it more,
// empty oil collapses it to a pinhole. Depth 5 shrinks it a further 20%.
export function lanternRadius(player, maze, depthSpec, now) {
  const oilFrac = player.oil / ECONOMY.oilMax;
  let radius = ECONOMY.lanternBasePx * (0.55 + 0.45 * oilFrac);
  radius *= depthSpec.radius;
  if (now < player.surgeUntil) radius *= ECONOMY.surgeRadiusMult;
  if (player.oil <= 0) radius = ECONOMY.lanternMinPx;
  return Math.max(ECONOMY.lanternMinPx, radius);
}
