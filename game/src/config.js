// Emberwick tuning: palette, depth table and economy numbers.
// One place owns every magic number so a balance pass touches only this file.

export const PALETTE = {
  page: '#0b1220',
  floor: '#1d2b3a',
  floorSeen: '#24384a',
  floorDead: '#1a2634',
  wall: '#0e1622',
  wallEdge: '#4a6b7a',
  wallCrack: '#8a6b4a',
  text: '#eef1f5',
  dim: '#8fa3b5',
  amber: '#ffb454',
  gold: '#ffd76a',
  moth: '#ffe9a8',
  shade: '#7a5cff',
  gloom: '#05070d',
  gate: '#ffd76a',
  bell: '#ffe9a8',
};

// Depth table: each depth adds exactly one mechanic, so the maze gets
// harder for a reason the player can name.
export const DEPTHS = [
  { cols: 15, rows: 11, moths: 6, shades: 0, key: false, cracked: 0, radius: 1.0, label: 'Hedge Row' },
  { cols: 19, rows: 13, moths: 7, shades: 0, key: true, cracked: 0, radius: 1.0, label: 'Brass Gate' },
  { cols: 23, rows: 15, moths: 8, shades: 0, key: true, cracked: 5, radius: 1.0, label: 'Cracked Stone' },
  { cols: 27, rows: 17, moths: 9, shades: 2, key: true, cracked: 5, radius: 1.0, label: 'Shades Walk' },
  { cols: 31, rows: 21, moths: 10, shades: 3, key: true, cracked: 6, radius: 0.8, label: 'The Deep Dark' },
];

export const ECONOMY = {
  oilStart: 100,
  oilMax: 100,
  oilDrainPerSec: 0.32,
  oilSurgeMult: 2,
  oilMoth: 5,
  oilPickCost: 15,
  oilShadeHit: 5,
  flareStart: 3,
  flarePerDepth: 1,
  flareSeconds: 4,
  bellCooldownSec: 12,
  bellSeconds: 2,
  surgeSeconds: 5,
  surgeRadiusMult: 0.75,
  lanternBasePx: 320,
  lanternMinPx: 46,
  playerSpeedPx: 235,
  playerRadiusPx: 11,
};

export const VIEW = {
  width: 1280,
  height: 720,
  hudHeight: 62,
  sideWidth: 300,
  sideGap: 16,
};
