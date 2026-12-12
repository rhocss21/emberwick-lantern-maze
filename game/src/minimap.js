// The minimap: the map that fills as you go. Explored cells light up gold
// on dark as Wren walks them; dead ends earn a dim X; the exit shows as a
// gold diamond only once Wren has actually seen it.

import { PALETTE } from './config.js';
import { cellKey, isDeadEnd } from './maze.js';

export function makeMinimap(maze) {
  return {
    explored: new Set(),
    deadSeen: new Set(),
    exitSeen: false,
    exitHint: null, // compass hint toward the unseen exit
  };
}

// Mark the player's cell and its open neighbours as explored.
export function exploreAround(map, maze, cx, cy) {
  map.explored.add(cellKey(cx, cy));
  for (let d = 0; d < 4; d++) {
    const nx = cx + [0, 1, 0, -1][d];
    const ny = cy + [0, 0, 1, 0][d];
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    // Neighbours only count when the wall between is open.
    const bits = [1, 2, 4, 8];
    if ((maze.walls[cy * maze.cols + cx] & bits[d]) === 0) map.explored.add(cellKey(nx, ny));
  }
  if (isDeadEnd(maze, cx, cy)) map.deadSeen.add(cellKey(cx, cy));
}

export function drawMinimap(ctx, map, maze, player, x, y, w, h, flareOn) {
  const cw = w / maze.cols;
  const ch = h / maze.rows;
  ctx.save();
  ctx.fillStyle = '#060a12';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#2c3e50';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  // Explored floor.
  ctx.fillStyle = '#c9973f';
  for (const key of map.explored) {
    const [ex, ey] = key.split(',').map(Number);
    ctx.fillRect(x + ex * cw + 0.5, y + ey * ch + 0.5, cw - 1, ch - 1);
  }
  // Walls between explored cells, so the map shows passages, not blobs.
  ctx.strokeStyle = 'rgba(6, 10, 18, 0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const key of map.explored) {
    const [ex, ey] = key.split(',').map(Number);
    const walls = maze.walls[ey * maze.cols + ex];
    const px = x + ex * cw;
    const py = y + ey * ch;
    if (walls & 1) {
      ctx.moveTo(px, py + 0.5);
      ctx.lineTo(px + cw, py + 0.5);
    }
    if (walls & 4) {
      ctx.moveTo(px, py + ch - 0.5);
      ctx.lineTo(px + cw, py + ch - 0.5);
    }
    if (walls & 8) {
      ctx.moveTo(px + 0.5, py);
      ctx.lineTo(px + 0.5, py + ch);
    }
    if (walls & 2) {
      ctx.moveTo(px + cw - 0.5, py);
      ctx.lineTo(px + cw - 0.5, py + ch);
    }
  }
  ctx.stroke();
  // Dead ends the player has learned.
  ctx.strokeStyle = '#5a6b7d';
  ctx.lineWidth = 1.5;
  for (const key of map.deadSeen) {
    const [ex, ey] = key.split(',').map(Number);
    const px = x + ex * cw;
    const py = y + ey * ch;
    ctx.beginPath();
    ctx.moveTo(px + 1, py + 1);
    ctx.lineTo(px + cw - 1, py + ch - 1);
    ctx.moveTo(px + cw - 1, py + 1);
    ctx.lineTo(px + 1, py + ch - 1);
    ctx.stroke();
  }
  // Moths Wren has spotted (seen = explored cell holding an ungot moth).
  ctx.fillStyle = PALETTE.moth;
  for (const m of maze.moths) {
    if (m.got) continue;
    if (!map.explored.has(cellKey(m.x, m.y))) continue;
    ctx.beginPath();
    ctx.arc(x + (m.x + 0.5) * cw, y + (m.y + 0.5) * ch, Math.max(2, cw * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  // Exit: a gold diamond once seen (flare, bell, or line of sight).
  if (map.exitSeen || flareOn) {
    const ex = x + (maze.exit.x + 0.5) * cw;
    const ey = y + (maze.exit.y + 0.5) * ch;
    const r = Math.max(4, cw * 0.45);
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(ex, ey - r);
    ctx.lineTo(ex + r, ey);
    ctx.lineTo(ex, ey + r);
    ctx.lineTo(ex - r, ey);
    ctx.closePath();
    ctx.fill();
  } else if (map.exitHint) {
    // Faint gold edge-arrow hinting the exit's direction.
    ctx.fillStyle = 'rgba(255, 215, 106, 0.55)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(map.exitHint, x + w / 2, y + h - 9);
  }
  // Wren's dot, always on top.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + (player.cellX + 0.5) * cw, y + (player.cellY + 0.5) * ch, Math.max(3, cw * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}
