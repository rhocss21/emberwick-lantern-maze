// All drawing: maze, lantern darkness, HUD, minimap panel and the
// title / pause / finish screens. Nothing here mutates game state.

import { PALETTE, VIEW, ECONOMY } from './config.js';
import { cellKey } from './maze.js';
import { drawMinimap } from './minimap.js';
import { flareActive, bellActive } from './tools.js';

// Fit the maze into the play area and return its tile size + origin.
export function mazeLayout(maze) {
  const areaX = 16;
  const areaY = VIEW.hudHeight + 16;
  const areaW = VIEW.width - VIEW.sideWidth - VIEW.sideGap - 32;
  const areaH = VIEW.height - VIEW.hudHeight - 32;
  const tile = Math.max(16, Math.min(40, Math.floor(Math.min(areaW / maze.cols, areaH / maze.rows))));
  const w = tile * maze.cols;
  const h = tile * maze.rows;
  return { tile, ox: areaX + Math.floor((areaW - w) / 2), oy: areaY + Math.floor((areaH - h) / 2) };
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function wallRects(ctx, maze, layout) {
  const { tile, ox, oy } = layout;
  const T = 6;
  ctx.fillStyle = PALETTE.wall;
  ctx.strokeStyle = '#5d7d90';
  ctx.lineWidth = 2;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = ox + x * tile;
      const py = oy + y * tile;
      const w = maze.walls[y * maze.cols + x];
      if (w & 1) ctx.fillRect(px - T / 2, py - T / 2, tile + T, T);
      if (w & 4) ctx.fillRect(px - T / 2, py + tile - T / 2, tile + T, T);
      if (w & 8) ctx.fillRect(px - T / 2, py - T / 2, T, tile + T);
      if (w & 2) ctx.fillRect(px + tile - T / 2, py - T / 2, T, tile + T);
    }
  }
  // Pale top edge so corridors read instantly at small size.
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = ox + x * tile;
      const py = oy + y * tile;
      if (maze.walls[y * maze.cols + x] & 1) {
        ctx.moveTo(px, py + 1);
        ctx.lineTo(px + tile, py + 1);
      }
    }
  }
  ctx.stroke();
}

function drawMaze(ctx, state, layout) {
  const { maze, minimap, tools } = state;
  const sim = state.simNow;
  const now = state.now;
  const { tile, ox, oy } = layout;
  const flare = flareActive(tools, sim);
  const bell = bellActive(tools, sim);

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = ox + x * tile;
      const py = oy + y * tile;
      const key = cellKey(x, y);
      const seen = minimap.explored.has(key);
      ctx.fillStyle = seen ? PALETTE.floorSeen : PALETTE.floor;
      if (state.minimap.deadSeen.has(key)) ctx.fillStyle = PALETTE.floorDead;
      ctx.fillRect(px, py, tile, tile);
    }
  }

  // Bell ripple: a gold wave travels the true path from the exit toward
  // the player, so the route reads as a direction, not a lit-up answer.
  if (bell) {
    const progress = Math.max(0, Math.min(1, (sim - tools.bellStartedAt) / ECONOMY.bellSeconds));
    const head = progress * tools.bellPath.length;
    for (let i = 0; i < tools.bellPath.length; i++) {
      const dist = Math.abs(i - head);
      if (dist > 3) continue;
      const alpha = (0.85 * (1 - dist / 3.5)).toFixed(2);
      const c = tools.bellPath[i];
      ctx.fillStyle = 'rgba(255, 215, 106, ' + alpha + ')';
      ctx.fillRect(ox + c.x * tile + tile * 0.28, oy + c.y * tile + tile * 0.28, tile * 0.44, tile * 0.44);
    }
  }

  wallRects(ctx, maze, layout);

  // Cracked walls: rusted seams with a zigzag crack.
  ctx.strokeStyle = PALETTE.wallCrack;
  ctx.lineWidth = 2;
  for (const key of maze.cracked) {
    const [cell, dStr] = key.split(':');
    const [x, y] = cell.split(',').map(Number);
    const d = Number(dStr);
    const px = ox + x * tile;
    const py = oy + y * tile;
    ctx.beginPath();
    if (d === 0) {
      ctx.moveTo(px + tile * 0.2, py + 2);
      ctx.lineTo(px + tile * 0.45, py + tile * 0.35);
      ctx.lineTo(px + tile * 0.7, py + 2);
    } else if (d === 2) {
      ctx.moveTo(px + tile * 0.2, py + tile - 2);
      ctx.lineTo(px + tile * 0.45, py + tile * 0.65);
      ctx.lineTo(px + tile * 0.7, py + tile - 2);
    } else if (d === 3) {
      ctx.moveTo(px + 2, py + tile * 0.2);
      ctx.lineTo(px + tile * 0.35, py + tile * 0.45);
      ctx.lineTo(px + 2, py + tile * 0.7);
    } else {
      ctx.moveTo(px + tile - 2, py + tile * 0.2);
      ctx.lineTo(px + tile * 0.65, py + tile * 0.45);
      ctx.lineTo(px + tile - 2, py + tile * 0.7);
    }
    ctx.stroke();
  }

  // Brass key, until Wren picks it up.
  if (maze.key && !state.player.hasKey) {
    const kx = ox + (maze.key.x + 0.5) * tile;
    const ky = oy + (maze.key.y + 0.5) * tile;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(kx - 3, ky, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(kx, ky - 2, 9, 4);
    ctx.fillRect(kx + 6, ky + 1, 2, 4);
    ctx.fillRect(kx + 9, ky + 1, 2, 4);
  }

  // Moths: pulsing amber dots with wings.
  const mothPulse = 0.75 + 0.25 * Math.sin(now * 4);
  for (const m of maze.moths) {
    if (m.got) continue;
    const mx = ox + (m.x + 0.5) * tile;
    const my = oy + (m.y + 0.5) * tile;
    ctx.fillStyle = 'rgba(255, 233, 168, ' + mothPulse.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(mx, my, Math.max(3, tile * 0.16), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 233, 168, 0.5)';
    ctx.beginPath();
    ctx.ellipse(mx - 4, my - 2, 3.5, 2, -0.5, 0, Math.PI * 2);
    ctx.ellipse(mx + 4, my - 2, 3.5, 2, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shades: violet wisps drifting their loops.
  for (const sh of maze.shades) {
    const pos = shadePosition(maze, sh, layout, now);
    const sx = pos.x + ox;
    const sy = pos.y + oy;
    const wob = Math.sin(now * 3 + sh.at) * 2;
    const grad = ctx.createRadialGradient(sx, sy + wob, 1, sx, sy + wob, tile * 0.7);
    grad.addColorStop(0, 'rgba(122, 92, 255, 0.85)');
    grad.addColorStop(1, 'rgba(122, 92, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy + wob, tile * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfc4ff';
    ctx.beginPath();
    ctx.arc(sx, sy + wob, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // The Ember Gate: a gold doorway that pulses, always the brightest thing.
  const ex = ox + (maze.exit.x + 0.5) * tile;
  const ey = oy + (maze.exit.y + 0.5) * tile;
  const glow = 0.6 + 0.4 * Math.sin(now * 3.2);
  const gateGrad = ctx.createRadialGradient(ex, ey, 2, ex, ey, tile * 1.1);
  gateGrad.addColorStop(0, 'rgba(255, 215, 106, ' + (0.85 * glow).toFixed(2) + ')');
  gateGrad.addColorStop(1, 'rgba(255, 215, 106, 0)');
  ctx.fillStyle = gateGrad;
  ctx.beginPath();
  ctx.arc(ex, ey, tile * 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(ex - tile * 0.26, ey - tile * 0.3, tile * 0.52, tile * 0.6);
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(ex - tile * 0.14, ey - tile * 0.18, tile * 0.28, tile * 0.36);

  // Locked gate bars on the approach edge.
  if (maze.gate && !state.player.hasKey) {
    const g = maze.gate;
    const gx = ox + g.x * tile;
    const gy = oy + g.y * tile;
    ctx.fillStyle = PALETTE.gold;
    if (g.dir === 1) {
      for (let i = 0; i < 3; i++) ctx.fillRect(gx + tile - 3, gy + 4 + i * (tile / 3), 5, tile / 4);
    } else if (g.dir === 3) {
      for (let i = 0; i < 3; i++) ctx.fillRect(gx - 2, gy + 4 + i * (tile / 3), 5, tile / 4);
    } else if (g.dir === 0) {
      for (let i = 0; i < 3; i++) ctx.fillRect(gx + 4 + i * (tile / 3), gy - 2, tile / 4, 5);
    } else {
      for (let i = 0; i < 3; i++) ctx.fillRect(gx + 4 + i * (tile / 3), gy + tile - 3, tile / 4, 5);
    }
  }
}

export function shadePosition(maze, shade, layout, now) {
  const loop = shade.loop;
  const total = loop.length;
  const t = ((now * shade.speed + shade.at) % total + total) % total;
  const i0 = Math.floor(t);
  const i1 = (i0 + 1) % total;
  const f = t - i0;
  const a = loop[i0];
  const b = loop[i1];
  const cx = a.x + (b.x - a.x) * f;
  const cy = a.y + (b.y - a.y) * f;
  // Maze-local coordinates (cell space); the caller adds the maze origin.
  return {
    x: (cx + 0.5) * layout.tile,
    y: (cy + 0.5) * layout.tile,
    cellX: cx,
    cellY: cy,
  };
}

function drawPlayer(ctx, state, layout) {
  const p = state.player;
  const { tile, ox, oy } = layout;
  const px = p.x + ox;
  const py = p.y + oy;
  const bob = Math.sin(state.now * 6) * (Math.abs(p.vx) + Math.abs(p.vy) > 20 ? 1.5 : 0);
  const glow = ctx.createRadialGradient(px, py + bob, 4, px, py + bob, tile * 1.4);
  glow.addColorStop(0, 'rgba(255, 180, 84, 0.5)');
  glow.addColorStop(1, 'rgba(255, 180, 84, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py + bob, tile * 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Wren: a hooded keeper, dark cloak, amber lantern in hand.
  ctx.fillStyle = '#2c3e50';
  ctx.beginPath();
  ctx.arc(px, py + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#31465c';
  ctx.beginPath();
  ctx.arc(px, py + bob - 4, 6, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(px + p.facing * 9, py + bob + 2, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

// Darkness: everything beyond the lantern radius sinks into the gloom.
// The exit beacon still shines through, faintly, so it stays findable.
function drawDarkness(ctx, state, layout) {
  const { player, tools } = state;
  const now = state.simNow;
  if (flareActive(tools, now)) return;
  const px = player.x + layout.ox;
  const py = player.y + layout.oy;
  const r = state.lanternRadius;
  const grad = ctx.createRadialGradient(px, py, r * 0.4, px, py, r * 2.1);
  grad.addColorStop(0, 'rgba(5, 7, 13, 0)');
  grad.addColorStop(0.6, 'rgba(5, 7, 13, 0.35)');
  grad.addColorStop(1, 'rgba(5, 7, 13, 0.95)');
  ctx.fillStyle = grad;
  ctx.fillRect(layout.ox - 12, layout.oy - 12, layout.tile * state.maze.cols + 24, layout.tile * state.maze.rows + 24);
  // Beacon leaks through the dark.
  const ex = layout.ox + (state.maze.exit.x + 0.5) * layout.tile;
  const ey = layout.oy + (state.maze.exit.y + 0.5) * layout.tile;
  const pulse = 0.25 + 0.15 * Math.sin(now * 3.2);
  const bg = ctx.createRadialGradient(ex, ey, 2, ex, ey, layout.tile * 1.6);
  bg.addColorStop(0, 'rgba(255, 215, 106, ' + pulse.toFixed(2) + ')');
  bg.addColorStop(1, 'rgba(255, 215, 106, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(ex, ey, layout.tile * 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawHud(ctx, state) {
  const { player, tools } = state;
  const now = state.simNow;
  ctx.fillStyle = '#0d1524';
  ctx.fillRect(0, 0, VIEW.width, VIEW.hudHeight);
  ctx.fillStyle = '#22303f';
  ctx.fillRect(0, VIEW.hudHeight - 2, VIEW.width, 2);

  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TIME ' + fmtTime(state.timeSec), 18, 30);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('DEPTH ' + state.maze.depth + '/5', 210, 30);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('· ' + state.maze.label.toUpperCase(), 330, 30);
  ctx.fillStyle = PALETTE.moth;
  ctx.fillText('MOTHS ' + player.moths, 560, 30);

  // Oil bar.
  const bx = 700;
  const bw = 170;
  ctx.fillStyle = '#101c2c';
  ctx.fillRect(bx, 20, bw, 20);
  const oilFrac = player.oil / ECONOMY.oilMax;
  ctx.fillStyle = oilFrac > 0.35 ? PALETTE.amber : '#e05a4e';
  ctx.fillRect(bx + 2, 22, (bw - 4) * oilFrac, 16);
  ctx.strokeStyle = '#3a4a5c';
  ctx.strokeRect(bx + 0.5, 20.5, bw, 20);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('OIL ' + Math.round(player.oil), bx + bw + 10, 30);

  // Tools, right side.
  const bellLeft = Math.max(0, tools.bellReadyAt - now);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = player.flares > 0 ? PALETTE.amber : '#5a6b7d';
  ctx.fillText('F FLARE ×' + player.flares, 1090, 22);
  ctx.fillStyle = player.oil >= ECONOMY.oilPickCost ? PALETTE.amber : '#5a6b7d';
  ctx.fillText('SPACE PICK −15', 1090, 44);
  ctx.fillStyle = bellLeft <= 0 ? PALETTE.amber : '#5a6b7d';
  ctx.fillText('E BELL ' + (bellLeft <= 0 ? 'READY' : Math.ceil(bellLeft) + 's'), 1262, 22);
  ctx.fillStyle = state.audio.muted ? '#e05a4e' : PALETTE.dim;
  ctx.fillText('M ' + (state.audio.muted ? 'MUTED' : 'SOUND'), 1262, 44);
  ctx.textAlign = 'left';

  // Tool feedback line.
  if (now < tools.messageUntil && tools.message) {
    ctx.fillStyle = PALETTE.amber;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tools.message, VIEW.width / 2, VIEW.hudHeight + 26);
    ctx.textAlign = 'left';
  }
}

function drawSidePanel(ctx, state, layout) {
  const x = VIEW.width - VIEW.sideWidth - 12;
  const y = VIEW.hudHeight + 16;
  const w = VIEW.sideWidth;
  ctx.fillStyle = '#0d1524';
  ctx.fillRect(x, y - 8, w, VIEW.height - y - 8);
  ctx.strokeStyle = '#22303f';
  ctx.strokeRect(x + 0.5, y - 7.5, w - 1, VIEW.height - y - 9);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('LANTERN MAP', x + 14, y + 12);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('fills as you walk · ✕ dead end', x + 14, y + 34);
  drawMinimap(ctx, state.minimap, state.maze, state.player, x + 14, y + 48, w - 28, 218, flareActive(state.tools, state.simNow));

  // Depth list: where Wren has been.
  let ly = y + 290;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('DESCENT', x + 14, ly);
  ly += 24;
  ctx.font = '15px system-ui, sans-serif';
  state.depthTimes.forEach((t, i) => {
    ctx.fillStyle = i === state.depthIndex ? PALETTE.gold : PALETTE.dim;
    ctx.fillText('Depth ' + (i + 1) + ' — ' + fmtTime(t), x + 14, ly);
    ly += 21;
  });
  for (let i = state.depthTimes.length; i < 5; i++) {
    ctx.fillStyle = i === state.depthIndex ? PALETTE.gold : '#3a4a5c';
    ctx.fillText('Depth ' + (i + 1) + (i === state.depthIndex ? ' — now' : ' — ?'), x + 14, ly);
    ly += 21;
  }

  // Pick prompt when a cracked wall is beside Wren.
  if (state.pickReady) {
    ctx.fillStyle = PALETTE.amber;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('SPACE — break the cracked wall', x + 14, ly + 14);
  }
  if (state.player.hasKey) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('BRASS KEY held', x + 14, ly + 38);
    ctx.fillText('the gate will open', x + 14, ly + 60);
  }
}

function drawBanner(ctx, state) {
  if (!state.banner || state.simNow > state.bannerUntil) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (state.bannerUntil - state.simNow) * 2);
  ctx.fillStyle = 'rgba(5, 7, 13, 0.72)';
  ctx.fillRect(0, 300, VIEW.width, 120);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.banner, VIEW.width / 2, 348);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(state.bannerSub || '', VIEW.width / 2, 388);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawGloom(ctx, state) {
  if (state.simNow >= state.player.surgeUntil) return;
  const grad = ctx.createRadialGradient(640, 360, 260, 640, 360, 720);
  grad.addColorStop(0, 'rgba(40, 10, 60, 0)');
  grad.addColorStop(1, 'rgba(40, 10, 60, 0.5)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#c9a7ff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GLOOM SURGE — the maze drinks your light', VIEW.width / 2, 136);
  ctx.textAlign = 'left';
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 13, 24, 0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.wallEdge;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(5, 7, 13, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 290, 110, 700, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERWICK', 640, 190);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('— The Lantern Maze —', 640, 232);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('You are Wren, keeper of the last ember-lantern.', 640, 282);
  ctx.fillText('Five depths. One lantern. Find the golden gate.', 640, 312);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — walk    F — flare    SPACE — ember pick', 640, 362);
  ctx.fillText('E — echo bell    P — pause    M — mute', 640, 390);
  ctx.fillText('Moths feed your oil. Cracked walls hide shortcuts.', 640, 428);
  ctx.fillText('Dead ends drink your light. The gate needs its brass key.', 640, 456);
  if (state.best != null) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Best run: ' + fmtTime(state.best), 640, 500);
  }
  ctx.fillStyle = PALETTE.amber;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to descend', 640, 556);
  ctx.textAlign = 'left';
}

function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(5, 7, 13, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 440, 250, 400, 220);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 36px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 310);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('P or Esc — resume    R — restart depth', 640, 352);
  ctx.fillText('Q — back to title', 640, 384);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Click anywhere to resume', 640, 428);
  ctx.textAlign = 'left';
}

function drawFinish(ctx, state) {
  ctx.fillStyle = 'rgba(5, 7, 13, 0.8)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 330, 96, 620, 528);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('THE LAST GATE OPENS', 640, 164);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('Wren climbs out of Emberwick, lantern still burning.', 640, 200);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('TOTAL TIME  ' + fmtTime(state.timeSec), 640, 258);
  ctx.fillText('MOTHS  ' + state.player.moths + '  ·  OIL LEFT  ' + Math.round(state.player.oil), 640, 292);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.dim;
  state.depthTimes.forEach((t, i) => {
    ctx.fillText('Depth ' + (i + 1) + ' — ' + fmtTime(t), 640, 330 + i * 28);
  });
  if (state.best != null) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Best run: ' + fmtTime(state.best), 640, 330 + 5 * 28 + 8);
  }
  ctx.fillStyle = PALETTE.amber;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press ENTER to walk the maze again', 640, 578);
  ctx.textAlign = 'left';
}

export function render(ctx, state) {
  ctx.fillStyle = PALETTE.page;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const layout = state.layout;
  drawMaze(ctx, state, layout);
  drawPlayer(ctx, state, layout);
  drawDarkness(ctx, state, layout);
  drawHud(ctx, state);
  drawSidePanel(ctx, state, layout);
  drawGloom(ctx, state);
  drawBanner(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state);
  else if (state.screen === 'pause') drawPause(ctx, state);
  else if (state.screen === 'finish') drawFinish(ctx, state);
}
