# Emberwick — The Lantern Maze

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/rhocss21/emberwick-lantern-maze/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/rhocss21/emberwick-lantern-maze/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

You are Wren, keeper of the last ember-lantern, descending through a living
hedge-maze that grows back behind you. Each depth is one maze; reach the
golden Ember Gate to descend. The maze is dark — your lantern lights only a
radius around you — so the map you have already walked is the only map you
trust. Light is the resource and the maze fights back: wrong turns drain your
lantern, and the only way to open shortcuts is to spend the same light you
need to see.

## How it plays

- **5 depths**, each adding one mechanic: pure maze + moths, a locked brass
  gate needing a key from a side branch, cracked walls, patrolling Shades,
  then all of it with a smaller lantern.
- **3 tools that change the route**: Flare (lights the whole maze for 4 s),
  Ember Pick (breaks one cracked wall for 15 oil), Echo Bell (a gold ripple
  runs the true path from the exit toward you, 12 s cooldown).
- **Wrong turns cost something**: stepping into a dead end triggers a Gloom
  Surge — the light shrinks 25% for 5 s and oil drains twice as fast.
- **The map fills as you go**: the lantern map in the side panel lights up
  explored cells, marks learned dead ends with an X, and shows the golden
  exit diamond once you have actually seen it.
- **Timed and counted**: run timer, depth counter, moth counter, oil gauge,
  per-depth times and a best run on the finish screen.

## Controls

WASD / arrows — walk · F — flare · SPACE — ember pick · E — echo bell ·
P / Esc — pause · M — mute · click — menus.

## Play it

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No network requests, no build step: all sound is synthesized
with WebAudio, all art is drawn on canvas, system fonts only.

`?seed=N` rebuilds the same mazes; `?shot=title|cover|flare|finish&seed=N`
stages a screenshot frame and raises `window.__shotReady`.

## Entry

Built for the make.fun competition
[best-maze-game-20261212-1200](https://make.fun/c/best-maze-game-20261212-1200).
`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).
