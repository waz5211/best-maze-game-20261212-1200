# Emberwick — The Shifting Hedge

[![make.fun competition](https://make.fun/c/best-maze-game-20261212-1200/badge.svg)](https://make.fun/c/best-maze-game-20261212-1200)

A lantern-lit maze game for the make.fun **best-maze-game-20261212-1200** bounty.
You are the keeper of Emberwick: every court of the shifting hedge hides brass
keys, gems, patrolling wisps and one Moon Gate EXIT. Your parchment map fills
in as you explore, and every run is timed and step-counted.

## How to play

- **WASD / arrow keys** — walk the corridors
- **Mouse click** — pathfind to that corridor (the dotted route is yours to follow)
- **P** pause · **R** restart court · **M** mute · **H** help · **Enter** confirm

Find every brass key to unlock the Moon Gate, gather gems for combo score,
beat the par time, chart the whole map and keep your three hearts: a wisp
sting costs one heart plus ten penalty seconds. Each cleared court grows a
bigger hedge with more keys and more wisps.

## Run it

Static files, no build step, no network requests. Serve `game/` with any
static HTTP server and open `game/index.html` in desktop Chrome:

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

Deterministic screenshot staging lives at `?shot=cover|title|deep|win&seed=<n>`;
normal play ignores it.

## Layout

- `game/index.html` + `game/style.css` — page shell
- `game/src/maze-generator.js` — seeded hedge generation, pathfinding
- `game/src/fog-map.js` — lantern light, fog of war, the filling map
- `game/src/game-state.js` — rules: timed/counted runs, keys, wisps, scoring
- `game/src/renderer.js` — all canvas art, HUD counters, parchment map
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — WebAudio chimes, no audio files
- `game/src/main.js` — boot and frame loop
- `main.ts` — hands `game/` and `screenshots/` in with a dossier

## License

MIT — see `LICENSE`.

---

Built for [make.fun](https://make.fun) · referral code `5bnvgbf3`
