// Screenshot staging: `?shot=title|cover|flare|finish&seed=N` puts the game
// into a fixed, deterministic frame and raises window.__shotReady once the
// frame has rendered. Real renders only — no compositing, no editing.
//
// Staged run records are internally consistent: every total is the sum of
// its splits plus the current depth's elapsed time, and moth counts never
// exceed what those depths can hold (6+7+8+9+10 = 40 across five depths).

import { generateMaze, solveMaze, isDeadEnd, cellKey } from './maze.js';
import { ECONOMY } from './config.js';
import { exploreAround } from './minimap.js';

export function shotParams() {
  const q = new URLSearchParams(window.location.search);
  return {
    shot: q.get('shot') || '',
    seed: Number(q.get('seed') || '20261212'),
  };
}

function setPathCaches(state) {
  state.maze._bellParent = solveMaze(state.maze, state.maze.exit.x, state.maze.exit.y).parent;
  state.maze._startParent = solveMaze(state.maze, 0, 0).parent;
}

// Stage one of the four screenshot frames. Returns true when a shot was staged.
export function stageShot(state, shot, seed) {
  if (!shot) return false;
  const depthFor = { title: 0, cover: 2, flare: 3, finish: 4 }[shot];
  if (depthFor === undefined) return false;

  if (shot === 'title') {
    state.screen = 'title';
    state.maze = generateMaze(0, seed);
    setPathCaches(state);
    state.depthIndex = 0;
    state.timeSec = 0;
    return true;
  }

  if (shot === 'finish') {
    // A completed run: splits 74+96+118+141+167 = 596 s, all 40 moths.
    state.depthIndex = 4;
    state.maze = generateMaze(4, seed);
    setPathCaches(state);
    state.depthTimes = [74, 96, 118, 141, 167];
    state.timeSec = 596;
    state.player.moths = 40;
    state.player.oil = 58;
    state.player.flares = 2;
    state.player.hasKey = true;
    state.player.cellX = state.maze.exit.x;
    state.player.cellY = state.maze.exit.y;
    state.lastCell = cellKey(state.maze.exit.x, state.maze.exit.y);
    revealAll(state);
    state.screen = 'finish';
    state.best = 596;
    return true;
  }

  // cover / flare: mid-play on a real depth, partway through the maze.
  // cover: splits 74+96, depth 3 elapsed 47 s -> total 217 s, 14 moths.
  // flare: splits 74+96+118, depth 4 elapsed 45 s -> total 333 s, 21 moths.
  state.depthIndex = depthFor;
  state.maze = generateMaze(depthFor, seed);
  setPathCaches(state);
  const splits = [74, 96, 118, 141].slice(0, depthFor);
  const elapsed = depthFor === 2 ? 47 : 45;
  state.depthTimes = splits;
  state.timeSec = splits.reduce((a, b) => a + b, 0) + elapsed;
  state.player.moths = depthFor === 2 ? 14 : 21;
  state.player.oil = 62;
  state.player.flares = 2;
  state.player.hasKey = depthFor >= 2;

  // Walk the true path halfway, exploring as we go, so the minimap is
  // honestly half filled and the lantern sits mid-maze. Never stage on a
  // dead end: that would trip a Gloom Surge on the first frame.
  const path = state.maze.path;
  let mid = Math.floor(path.length * 0.55);
  while (mid > 0 && isDeadEnd(state.maze, path[mid].x, path[mid].y)) mid--;
  const halfway = path[mid];
  for (const c of path.slice(0, mid)) {
    exploreAround(state.minimap, state.maze, c.x, c.y);
  }
  // A few moths already gathered along the way.
  let got = 0;
  for (const m of state.maze.moths) {
    if (got >= 3) break;
    if (state.minimap.explored.has(m.x + ',' + m.y)) {
      m.got = true;
      got++;
    }
  }
  state.player.cellX = halfway.x;
  state.player.cellY = halfway.y;
  state.lastCell = cellKey(halfway.x, halfway.y);
  state.minimap.exitSeen = false;
  state.screen = 'play';
  if (shot === 'flare') {
    // The real tool lasts 4 s; the capture lands well inside that window.
    state.tools.flareUntil = state.simNow + ECONOMY.flareSeconds;
    state.minimap.exitSeen = true;
  }
  return true;
}

function revealAll(state) {
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      exploreAround(state.minimap, state.maze, x, y);
    }
  }
  state.minimap.exitSeen = true;
}

// After staging, the main loop renders two frames, then signals readiness.
export function armShotReady(state) {
  let frames = 0;
  const tick = () => {
    frames++;
    if (frames >= 2) {
      window.__shotReady = true;
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
