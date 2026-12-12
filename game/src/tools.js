// The three tools. Each one changes the route, and each one costs something:
// Flare spends a charge, the Pick spends oil, the Bell spends time.

import { ECONOMY } from './config.js';
import { DIR, edgeId, wallBetween } from './maze.js';

export function makeTools() {
  return {
    flareUntil: 0, // whole maze lit while now < flareUntil
    bellUntil: 0, // gold ripple on the true path while now < bellUntil
    bellStartedAt: 0, // ripple wavefront travels from the exit from here
    bellReadyAt: 0, // cooldown gate
    bellPath: [], // cells of the true path, exit -> player
    message: '', // one-line feedback shown under the HUD
    messageUntil: 0,
  };
}

export function flareActive(tools, now) {
  return now < tools.flareUntil;
}

export function bellActive(tools, now) {
  return now < tools.bellUntil;
}

export function useFlare(tools, player, now, sfx) {
  if (player.flares <= 0) {
    flashMessage(tools, 'No flares left — the dark keeps its secrets.', now);
    sfx('deny');
    return false;
  }
  player.flares -= 1;
  tools.flareUntil = now + ECONOMY.flareSeconds;
  flashMessage(tools, 'Flare! The whole maze burns bright for ' + ECONOMY.flareSeconds + 's.', now);
  sfx('flare');
  return true;
}

// The Ember Pick breaks one cracked wall beside the player, carving a shortcut.
// Returns true when a wall actually broke.
export function usePick(tools, player, maze, tile, now, sfx) {
  if (player.oil < ECONOMY.oilPickCost) {
    flashMessage(tools, 'Not enough oil to swing the pick (' + ECONOMY.oilPickCost + ' needed).', now);
    sfx('deny');
    return false;
  }
  const cx = Math.floor(player.x / tile);
  const cy = Math.floor(player.y / tile);
  const order = [player.facing > 0 ? 1 : 3, 0, 2, player.facing > 0 ? 3 : 1];
  for (const d of order) {
    const key = edgeId(cx, cy, d);
    if (!maze.cracked.has(key)) continue;
    const nx = cx + DIR[d].dx;
    const ny = cy + DIR[d].dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    if (!wallBetween(maze, cx, cy, d)) continue; // already open: never charge for it
    maze.cracked.delete(key);
    maze.walls[cy * maze.cols + cx] &= ~DIR[d].bit;
    maze.walls[ny * maze.cols + nx] &= ~DIR[DIR[d].opp].bit;
    player.oil -= ECONOMY.oilPickCost;
    flashMessage(tools, 'Crack! A shortcut opens — ' + ECONOMY.oilPickCost + ' oil spent.', now);
    sfx('pick');
    return true;
  }
  flashMessage(tools, 'No cracked wall beside you — look for the rusted seams.', now);
  sfx('deny');
  return false;
}

// The Echo Bell: a gold ripple runs from the exit toward the player along
// the true path. Free, but the 12 s cooldown means it costs time.
export function useBell(tools, player, maze, now, sfx) {
  if (now < tools.bellReadyAt) {
    const left = Math.ceil(tools.bellReadyAt - now);
    flashMessage(tools, 'The bell is still humming — ' + left + 's.', now);
    sfx('deny');
    return false;
  }
  tools.bellReadyAt = now + ECONOMY.bellCooldownSec;
  tools.bellUntil = now + ECONOMY.bellSeconds;
  tools.bellStartedAt = now;
  // Walk the BFS parent chain (rooted at the exit) from the player up to
  // the exit, then reverse: the ripple travels exit -> player.
  const path = [];
  const parent = maze._bellParent;
  if (parent) {
    let cur = player.cellY * maze.cols + player.cellX;
    const exitIdx = maze.exit.y * maze.cols + maze.exit.x;
    let guard = 0;
    while (cur !== -1 && cur !== exitIdx && guard++ < maze.cols * maze.rows) {
      path.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) });
      cur = parent[cur];
    }
    if (cur === exitIdx) path.push({ x: maze.exit.x, y: maze.exit.y });
    path.reverse();
  }
  tools.bellPath = path;
  flashMessage(tools, 'The bell rings — follow the gold ripple home.', now);
  sfx('bell');
  return true;
}

export function flashMessage(tools, text, now) {
  tools.message = text;
  tools.messageUntil = now + 3.2;
}

// Is there a cracked wall beside the player right now (for the HUD prompt)?
export function pickTarget(maze, player, tile) {
  const cx = Math.floor(player.x / tile);
  const cy = Math.floor(player.y / tile);
  for (let d = 0; d < 4; d++) {
    if (maze.cracked.has(edgeId(cx, cy, d))) return true;
  }
  return false;
}
