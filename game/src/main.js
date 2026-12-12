// Emberwick boot + loop: screens, depth flow, pickups, shades, gloom,
// tools, and the run timer. Fixed 1/60 s steps; the render never mutates.

import { DEPTHS, ECONOMY } from './config.js';
import { generateMaze, solveMaze, isDeadEnd, cellKey } from './maze.js';
import { makePlayer, placeAtCell, movePlayer, lanternRadius } from './player.js';
import { makeTools, useFlare, usePick, useBell, flashMessage, pickTarget } from './tools.js';
import { makeMinimap, exploreAround } from './minimap.js';
import { makeAudio, playSfx, resumeAudio, toggleMute } from './audio.js';
import { render, mazeLayout, shadePosition } from './render.js';
import { makeInput, bindInput } from './input.js';
import { shotParams, stageShot, armShotReady } from './shots.js';

const BEST_KEY = 'emberwick-best-seconds';

function loadBest() {
  try {
    const v = window.localStorage.getItem(BEST_KEY);
    return v == null ? null : Number(v);
  } catch {
    return null;
  }
}

function saveBest(sec) {
  try {
    window.localStorage.setItem(BEST_KEY, String(sec));
  } catch {
    // Best time is a nicety; the game plays fine without storage.
  }
}

function makeState() {
  const state = {
    screen: 'title',
    depthIndex: 0,
    maze: null,
    player: null,
    tools: makeTools(),
    minimap: null,
    audio: makeAudio(),
    input: makeInput(),
    now: 0, // presentation clock (performance time): pulses, animation
    simNow: 0, // gameplay clock: advances only while playing, so pausing
    // freezes flare/gloom/cooldowns/shades instead of letting them run on
    timeSec: 0,
    depthStartSec: 0,
    depthTimes: [],
    depthEntry: null, // snapshot to restore on "restart depth"
    lastCell: '0,0',
    best: loadBest(),
    banner: '',
    bannerSub: '',
    bannerUntil: 0,
    surged: new Set(),
    shadeCooldownUntil: 0,
    pickReady: false,
    lanternRadius: ECONOMY.lanternBasePx,
    layout: null,
    tile: 26,
  };
  return state;
}

function refreshPathCaches(state) {
  // Bell path (rooted at the exit) and shade-shove path (rooted at the
  // start) must be rebuilt whenever connectivity changes — the pick does.
  state.maze._bellParent = solveMaze(state.maze, state.maze.exit.x, state.maze.exit.y).parent;
  state.maze._startParent = solveMaze(state.maze, 0, 0).parent;
}

function startDepth(state, depthIndex, seed) {
  state.depthIndex = depthIndex;
  state.maze = generateMaze(depthIndex, seed);
  state.minimap = makeMinimap(state.maze);
  state.surged = new Set();
  state.shadeCooldownUntil = 0;
  state.lastCell = '0,0';
  refreshPathCaches(state);
  const layout = mazeLayout(state.maze);
  state.layout = layout;
  state.tile = layout.tile;
  if (!state.player) state.player = makePlayer(state.maze);
  placeAtCell(state.player, state.maze, layout.tile, 0, 0);
  state.player.hasKey = false;
  state.player.surgeUntil = 0;
  state.depthStartSec = state.timeSec;
  // Snapshot for "restart depth": moths/oil/flares at entry, so a restart
  // can never farm the same depth's moths twice.
  state.depthEntry = {
    oil: state.player.oil,
    moths: state.player.moths,
    flares: state.player.flares,
    timeSec: state.timeSec,
  };
  const spec = DEPTHS[depthIndex];
  state.banner = 'DEPTH ' + (depthIndex + 1) + ' — ' + spec.label.toUpperCase();
  state.bannerSub =
    depthIndex === 0 ? 'Find the golden gate. Moths feed your oil.'
    : depthIndex === 1 ? 'The gate is locked. Find its brass key.'
    : depthIndex === 2 ? 'Cracked walls hide shortcuts. Spend oil to break them.'
    : depthIndex === 3 ? 'Shades walk the halls. Do not let them touch you.'
    : 'The dark is deeper here. Your light reaches less far.';
  state.bannerUntil = state.simNow + 2.8;
  exploreAround(state.minimap, state.maze, 0, 0);
}

function restartDepth(state) {
  const snap = state.depthEntry;
  startDepth(state, state.depthIndex, state.seed);
  if (snap) {
    state.player.oil = snap.oil;
    state.player.moths = snap.moths;
    state.player.flares = snap.flares;
    state.timeSec = snap.timeSec;
    state.depthStartSec = snap.timeSec;
  }
  state.tools = makeTools();
  state.screen = 'play';
}

function startRun(state) {
  state.tools = makeTools();
  state.player = makePlayer(state.maze);
  state.player.flares = ECONOMY.flareStart;
  state.timeSec = 0;
  state.simNow = 0;
  state.depthTimes = [];
  state.screen = 'play';
  startDepth(state, 0, state.seed);
  playSfx(state.audio, 'depth');
}

function clearDepth(state) {
  // Backstop: a keyed depth never completes without its brass key, even if
  // a future maze change ever opened a second way into the exit.
  if (state.maze.gate && !state.player.hasKey) return;
  const spent = state.timeSec - state.depthStartSec;
  state.depthTimes.push(spent);
  playSfx(state.audio, 'gate');
  if (state.depthIndex >= 4) {
    finishRun(state);
    return;
  }
  state.player.flares += ECONOMY.flarePerDepth;
  state.player.oil = Math.min(ECONOMY.oilMax, state.player.oil + 20);
  startDepth(state, state.depthIndex + 1, state.seed);
  playSfx(state.audio, 'depth');
}

function finishRun(state) {
  state.screen = 'finish';
  if (state.best == null || state.timeSec < state.best) {
    state.best = state.timeSec;
    saveBest(state.timeSec);
  }
  playSfx(state.audio, 'win');
}

function exitInSight(state) {
  const p = state.player;
  const m = state.maze;
  if (Math.abs(p.cellX - m.exit.x) + Math.abs(p.cellY - m.exit.y) <= 2) return true;
  // Straight line of sight along a row or column with no wall between.
  if (p.cellY === m.exit.y) {
    const [a, b] = p.cellX < m.exit.x ? [p.cellX, m.exit.x] : [m.exit.x, p.cellX];
    for (let x = a; x < b; x++) if ((m.walls[p.cellY * m.cols + x] & 2) !== 0) return false;
    return true;
  }
  if (p.cellX === m.exit.x) {
    const [a, b] = p.cellY < m.exit.y ? [p.cellY, m.exit.y] : [m.exit.y, p.cellY];
    for (let y = a; y < b; y++) if ((m.walls[y * m.cols + p.cellX] & 4) !== 0) return false;
    return true;
  }
  return false;
}

function updatePlay(state, dt) {
  const { maze, player, tools, input, audio } = state;
  const tile = state.tile;
  // The gameplay clock and the run timer advance first, so the tick that
  // completes a depth still counts toward the run.
  state.simNow += dt;
  state.timeSec += dt;
  const sim = state.simNow;

  movePlayer(player, maze, tile, dt, input, sim);
  state.lanternRadius = lanternRadius(player, maze, DEPTHS[state.depthIndex], sim);
  exploreAround(state.minimap, maze, player.cellX, player.cellY);

  // Footstep ticks while moving.
  if ((Math.abs(player.vx) + Math.abs(player.vy) > 60) && Math.random() < dt * 3.2) {
    playSfx(audio, 'step');
  }

  // Gloom Surge: ENTERING a new dead end drinks the light. The start cell
  // is itself a dead end in a backtracker maze, so it never triggers one.
  const here = cellKey(player.cellX, player.cellY);
  if (here !== state.lastCell) {
    state.lastCell = here;
    const isStart = player.cellX === 0 && player.cellY === 0;
    const isExit = player.cellX === maze.exit.x && player.cellY === maze.exit.y;
    if (!isStart && !isExit && isDeadEnd(maze, player.cellX, player.cellY) && !state.surged.has(here)) {
      state.surged.add(here);
      player.surgeUntil = sim + ECONOMY.surgeSeconds;
      flashMessage(tools, 'A dead end — the gloom closes in!', sim);
      playSfx(audio, 'gloom');
    }
  }

  // Moth pickup.
  for (const m of maze.moths) {
    if (m.got) continue;
    const mx = (m.x + 0.5) * tile;
    const my = (m.y + 0.5) * tile;
    const dx = player.x - mx;
    const dy = player.y - my;
    if (dx * dx + dy * dy < tile * tile * 0.36) {
      m.got = true;
      player.moths += 1;
      player.oil = Math.min(ECONOMY.oilMax, player.oil + ECONOMY.oilMoth);
      playSfx(audio, 'moth');
    }
  }

  // Brass key pickup.
  if (maze.key && !player.hasKey) {
    const kx = (maze.key.x + 0.5) * tile;
    const ky = (maze.key.y + 0.5) * tile;
    const dx = player.x - kx;
    const dy = player.y - ky;
    if (dx * dx + dy * dy < tile * tile * 0.36) {
      player.hasKey = true;
      flashMessage(tools, 'Brass key! The golden gate will open.', sim);
      playSfx(audio, 'key');
    }
  }

  // Exit reached (the gate edge already blocks keyless players).
  if (player.cellX === maze.exit.x && player.cellY === maze.exit.y) {
    clearDepth(state);
    return;
  }

  // Shades: a touch shoves Wren 3 cells back toward the start and costs oil.
  if (sim >= state.shadeCooldownUntil) {
    for (const sh of maze.shades) {
      const pos = shadePosition(maze, sh, state.layout, sim);
      const dx = player.x - pos.x;
      const dy = player.y - pos.y;
      if (dx * dx + dy * dy < tile * tile * 0.55) {
        shoveBack(state);
        player.oil = Math.max(0, player.oil - ECONOMY.oilShadeHit);
        state.shadeCooldownUntil = sim + 2;
        flashMessage(tools, 'A Shade touched you — shoved back, ' + ECONOMY.oilShadeHit + ' oil lost.', sim);
        playSfx(audio, 'shade');
        break;
      }
    }
  }

  // Exit visibility for the minimap.
  if (exitInSight(state)) state.minimap.exitSeen = true;
  const dx = maze.exit.x - player.cellX;
  const dy = maze.exit.y - player.cellY;
  const ns = dy < 0 ? 'north' : dy > 0 ? 'south' : '';
  const ew = dx < 0 ? 'west' : dx > 0 ? 'east' : '';
  state.minimap.exitHint = [ns, ew].filter(Boolean).join('-') || 'here';

  state.pickReady = pickTarget(maze, player, tile);
}

function shoveBack(state) {
  // Walk the BFS parent chain from the player 3 steps toward the start.
  let cur = state.player.cellY * state.maze.cols + state.player.cellX;
  for (let i = 0; i < 3; i++) {
    const next = state.maze._startParent[cur];
    if (next === -1) break;
    cur = next;
  }
  placeAtCell(state.player, state.maze, state.tile, cur % state.maze.cols, Math.floor(cur / state.maze.cols));
  state.player.vx = 0;
  state.player.vy = 0;
}

function handleKeys(state) {
  const { input, audio } = state;
  for (const key of input.pressed.splice(0)) {
    resumeAudio(audio);
    if (key === 'm' || key === 'M') {
      toggleMute(audio);
      continue;
    }
    if (state.screen === 'title') {
      if (key === 'Enter' || key === ' ') startRun(state);
      continue;
    }
    if (state.screen === 'finish') {
      if (key === 'Enter' || key === ' ') startRun(state);
      continue;
    }
    if (state.screen === 'pause') {
      if (key === 'p' || key === 'P' || key === 'Escape') state.screen = 'play';
      else if (key === 'r' || key === 'R') restartDepth(state);
      else if (key === 'q' || key === 'Q') {
        state.screen = 'title';
        startDepth(state, 0, state.seed);
      }
      continue;
    }
    // Playing.
    if (key === 'p' || key === 'P' || key === 'Escape') {
      state.screen = 'pause';
    } else if (key === 'f' || key === 'F') {
      useFlare(state.tools, state.player, state.simNow, (n) => playSfx(audio, n));
    } else if (key === ' ') {
      if (usePick(state.tools, state.player, state.maze, state.tile, state.simNow, (n) => playSfx(audio, n))) {
        refreshPathCaches(state); // the shortcut changes the true path
      }
    } else if (key === 'e' || key === 'E') {
      if (useBell(state.tools, state.player, state.maze, state.simNow, (n) => playSfx(audio, n))) {
        state.minimap.exitSeen = true; // the bell shows Wren where the exit is
      }
    }
  }
  for (const click of input.clicks.splice(0)) {
    resumeAudio(audio);
    if (state.screen === 'title') startRun(state);
    else if (state.screen === 'finish') startRun(state);
    else if (state.screen === 'pause') state.screen = 'play';
  }
}

function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const state = makeState();
  const params = shotParams();
  state.seed = params.seed;
  state.maze = generateMaze(0, params.seed);
  state.minimap = makeMinimap(state.maze);
  state.player = makePlayer(state.maze);
  const layout = mazeLayout(state.maze);
  state.layout = layout;
  state.tile = layout.tile;
  placeAtCell(state.player, state.maze, layout.tile, 0, 0);
  refreshPathCaches(state);
  exploreAround(state.minimap, state.maze, 0, 0);
  bindInput(state.input, canvas);

  const staged = stageShot(state, params.shot, params.seed);
  if (staged) {
    // Re-place the player with the staged depth's real tile size.
    const l = mazeLayout(state.maze);
    state.layout = l;
    state.tile = l.tile;
    placeAtCell(state.player, state.maze, l.tile, state.player.cellX, state.player.cellY);
    state.lanternRadius = lanternRadius(state.player, state.maze, DEPTHS[state.depthIndex], state.simNow);
  }

  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  function frame(t) {
    const dtMs = Math.min(100, t - last);
    last = t;
    state.now = t / 1000;
    handleKeys(state);
    if (state.screen === 'play') {
      acc += dtMs / 1000;
      let guard = 0;
      while (acc >= STEP && guard++ < 5) {
        updatePlay(state, STEP);
        acc -= STEP;
      }
      if (guard >= 5) acc = 0;
    }
    render(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (staged) armShotReady(state);
  window.__emberwick = state;
}

document.addEventListener('DOMContentLoaded', boot);
