// Maze generation: recursive backtracker, braid, BFS solve, and placement of
// everything a depth needs (exit, key + gate, cracked walls, moths, shades).
// Every choice comes from the seeded rng, so one seed rebuilds one maze.

import { makeRng, pick, shuffle } from './random.js';
import { DEPTHS } from './config.js';

export const DIR = [
  { dx: 0, dy: -1, bit: 1, opp: 2 }, // north
  { dx: 1, dy: 0, bit: 2, opp: 3 }, // east
  { dx: 0, dy: 1, bit: 4, opp: 0 }, // south
  { dx: -1, dy: 0, bit: 8, opp: 1 }, // west
];

export function cellKey(x, y) {
  return x + ',' + y;
}

function inside(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function wallBetween(maze, x, y, d) {
  return (maze.walls[y * maze.cols + x] & DIR[d].bit) !== 0;
}

function openWall(maze, x, y, d) {
  const nx = x + DIR[d].dx;
  const ny = y + DIR[d].dy;
  maze.walls[y * maze.cols + x] &= ~DIR[d].bit;
  maze.walls[ny * maze.cols + nx] &= ~DIR[DIR[d].opp].bit;
}

// A crack is one undirected edge: canonical id is the smaller cell plus the
// direction from it, so both sides of the same wall share one identity.
export function edgeId(x, y, d) {
  const nx = x + DIR[d].dx;
  const ny = y + DIR[d].dy;
  if (y < ny || (y === ny && x < nx)) return cellKey(x, y) + ':' + d;
  return cellKey(nx, ny) + ':' + DIR[d].opp;
}

function carveBacktracker(maze, rng) {
  const seen = new Uint8Array(maze.cols * maze.rows);
  const stack = [{ x: 0, y: 0 }];
  seen[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const dirs = shuffle(rng, [0, 1, 2, 3]);
    let moved = false;
    for (const d of dirs) {
      const nx = cur.x + DIR[d].dx;
      const ny = cur.y + DIR[d].dy;
      if (!inside(maze, nx, ny) || seen[ny * maze.cols + nx]) continue;
      openWall(maze, cur.x, cur.y, d);
      seen[ny * maze.cols + nx] = 1;
      stack.push({ x: nx, y: ny });
      moved = true;
      break;
    }
    if (!moved) stack.pop();
  }
}

// Dead end: a cell with exactly one open passage.
export function isDeadEnd(maze, x, y) {
  let open = 0;
  for (let d = 0; d < 4; d++) if (!wallBetween(maze, x, y, d)) open++;
  return open === 1;
}

function braidMaze(maze, rng) {
  const dead = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (isDeadEnd(maze, x, y) && !(x === 0 && y === 0)) dead.push({ x, y });
    }
  }
  for (const cell of dead) {
    if (rng() > 0.15) continue; // braid ~15% of dead ends open: loops, real choices
    const dirs = shuffle(rng, [0, 1, 2, 3]);
    for (const d of dirs) {
      const nx = cell.x + DIR[d].dx;
      const ny = cell.y + DIR[d].dy;
      if (inside(maze, nx, ny) && wallBetween(maze, cell.x, cell.y, d)) {
        openWall(maze, cell.x, cell.y, d);
        break;
      }
    }
  }
}

// BFS from (sx,sy): distance map and parent map for the true path.
// Indexed queue head: no shift() cost on big mazes.
export function solveMaze(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const parent = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  let head = 0;
  dist[sy * maze.cols + sx] = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (let d = 0; d < 4; d++) {
      if (wallBetween(maze, cur.x, cur.y, d)) continue;
      const nx = cur.x + DIR[d].dx;
      const ny = cur.y + DIR[d].dy;
      if (!inside(maze, nx, ny) || dist[ny * maze.cols + nx] !== -1) continue;
      dist[ny * maze.cols + nx] = dist[cur.y * maze.cols + cur.x] + 1;
      parent[ny * maze.cols + nx] = cur.y * maze.cols + cur.x;
      queue.push({ x: nx, y: ny });
    }
  }
  return { dist, parent };
}

export function pathFrom(maze, parent, tx, ty) {
  const path = [];
  let cur = ty * maze.cols + tx;
  while (cur !== -1) {
    path.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) });
    cur = parent[cur];
  }
  path.reverse();
  return path;
}

function buildShadeLoop(maze, rng, taken) {
  // Random walk that closes a loop; falls back to a two-cell ping-pong.
  for (let attempt = 0; attempt < 24; attempt++) {
    const sx = Math.floor(rng() * maze.cols);
    const sy = Math.floor(rng() * maze.rows);
    const loop = [{ x: sx, y: sy }];
    const seen = new Set([cellKey(sx, sy)]);
    let cur = { x: sx, y: sy };
    for (let step = 0; step < 26; step++) {
      const dirs = shuffle(rng, [0, 1, 2, 3]);
      let next = null;
      for (const d of dirs) {
        const nx = cur.x + DIR[d].dx;
        const ny = cur.y + DIR[d].dy;
        if (!inside(maze, nx, ny) || wallBetween(maze, cur.x, cur.y, d)) continue;
        if (nx === sx && ny === sy && loop.length >= 6) {
          loop.push({ x: sx, y: sy });
          return loop;
        }
        if (seen.has(cellKey(nx, ny))) continue;
        next = { x: nx, y: ny };
        break;
      }
      if (!next) break;
      seen.add(cellKey(next.x, next.y));
      loop.push(next);
      cur = next;
    }
  }
  // Fallback: ping-pong along any single open edge.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (taken.has(cellKey(x, y))) continue;
      for (let d = 0; d < 4; d++) {
        if (wallBetween(maze, x, y, d)) continue;
        const nx = x + DIR[d].dx;
        const ny = y + DIR[d].dy;
        return [{ x, y }, { x: nx, y: ny }, { x, y }];
      }
    }
  }
  return null;
}

export function generateMaze(depthIndex, seed) {
  const spec = DEPTHS[depthIndex];
  const rng = makeRng(seed * 7919 + depthIndex * 104729 + 13);
  const maze = {
    depth: depthIndex + 1,
    label: spec.label,
    cols: spec.cols,
    rows: spec.rows,
    walls: new Uint8Array(spec.cols * spec.rows).fill(15),
    start: { x: 0, y: 0 },
    exit: { x: spec.cols - 1, y: spec.rows - 1 },
    key: null,
    gate: null,
    cracked: new Set(),
    moths: [],
    shades: [],
    path: [],
  };

  carveBacktracker(maze, rng);
  braidMaze(maze, rng);

  // Exit: the farthest cell from the start by BFS distance.
  const solved = solveMaze(maze, 0, 0);
  let far = { x: 0, y: 0 };
  let farDist = 0;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = solved.dist[y * maze.cols + x];
      if (d > farDist) {
        farDist = d;
        far = { x, y };
      }
    }
  }
  maze.exit = far;
  maze.path = pathFrom(maze, solved.parent, far.x, far.y);

  const onPath = new Set(maze.path.map((c) => cellKey(c.x, c.y)));

  // Brass key (depths 2+): a dead end far off the true path; the gate is the
  // last step into the exit cell, so the key forces a detour decision.
  if (spec.key) {
    const cands = [];
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (isDeadEnd(maze, x, y) && !onPath.has(cellKey(x, y)) && solved.dist[y * maze.cols + x] > farDist * 0.45) {
          cands.push({ x, y });
        }
      }
    }
    if (cands.length > 0) {
      maze.key = pick(rng, cands);
      const before = maze.path[maze.path.length - 2];
      const last = maze.path[maze.path.length - 1];
      const d = DIR.findIndex((dir) => before.x + dir.dx === last.x && before.y + dir.dy === last.y);
      maze.gate = { x: before.x, y: before.y, dir: d };
    }
  }

  // Cracked walls (depths 3+): interior walls the Ember Pick can break.
  // Canonical edge ids, so the same physical wall is never stored twice.
  if (spec.cracked > 0) {
    let placed = 0;
    let guard = 0;
    while (placed < spec.cracked && guard++ < 400) {
      const x = Math.floor(rng() * maze.cols);
      const y = Math.floor(rng() * maze.rows);
      const d = Math.floor(rng() * 4);
      const nx = x + DIR[d].dx;
      const ny = y + DIR[d].dy;
      if (!inside(maze, nx, ny) || !wallBetween(maze, x, y, d)) continue;
      const key = edgeId(x, y, d);
      if (maze.cracked.has(key)) continue;
      // Never crack the gate edge itself.
      if (maze.gate && edgeId(maze.gate.x, maze.gate.y, maze.gate.dir) === key) continue;
      maze.cracked.add(key);
      placed++;
    }
  }

  // Moths: off the true path, far from the start, spread apart.
  const mothCands = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (onPath.has(cellKey(x, y))) continue;
      if (solved.dist[y * maze.cols + x] < farDist * 0.3) continue;
      if (maze.key && maze.key.x === x && maze.key.y === y) continue;
      mothCands.push({ x, y });
    }
  }
  shuffle(rng, mothCands);
  for (const c of mothCands) {
    if (maze.moths.length >= spec.moths) break;
    let near = false;
    for (const m of maze.moths) {
      if (Math.abs(m.x - c.x) + Math.abs(m.y - c.y) < 3) near = true;
    }
    if (near) continue;
    maze.moths.push({ x: c.x, y: c.y, got: false });
  }

  // Shades (depths 4+): wisps on fixed loops.
  const takenShade = new Set();
  for (let i = 0; i < spec.shades; i++) {
    const loop = buildShadeLoop(maze, rng, takenShade);
    if (!loop) break;
    for (const c of loop) takenShade.add(cellKey(c.x, c.y));
    maze.shades.push({ loop, at: rng() * loop.length, speed: 0.55 + rng() * 0.25 });
  }

  return maze;
}
