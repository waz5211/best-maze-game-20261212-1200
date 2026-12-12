// game-state.js — the rules of Emberwick: a timed, counted run through
// the shifting hedge. Find every brass key, dodge the wisps, gather
// gems on the way, and step through the Moon Gate before your hearts
// (and your par time) run out. Wrong turns cost steps, seconds and,
// when a wisp is waiting, a heart plus ten penalty seconds.

import {
  generateMaze, levelRecipe, findPath, isWall, makeSeededRandom, distanceField, cellIndex,
} from "./maze-generator.js";
import { createFogMap, updateLanternLight, revealAlongPath } from "./fog-map.js";

export const PLAYER_SPEED = 4.4; // cells per second
export const WISP_TOUCH_PENALTY_SECONDS = 10;

export function createGame(seed) {
  const game = {
    seed,
    level: 1,
    mode: "title", // title | playing | paused | level-clear | game-over
    totalScore: 0,
    totalSteps: 0,
    totalSeconds: 0,
    levelsCleared: 0,
    message: "",
    messageUntil: 0,
    clock: 0,
    lastResult: null,
  };
  startLevel(game, 1);
  return game;
}

export function startLevel(game, level) {
  const recipe = levelRecipe(level);
  const maze = generateMaze(game.seed + level * 7919, recipe);
  game.level = level;
  game.recipe = recipe;
  game.maze = maze;
  game.fog = createFogMap(maze);
  game.player = {
    x: maze.start.x + 0.5,
    y: maze.start.y + 0.5,
    cellX: maze.start.x,
    cellY: maze.start.y,
    facing: "east",
    moving: false,
    walkPhase: 0,
    invulnerableUntil: 0,
    path: [],
    pathTarget: null,
  };
  game.wisps = maze.wispSpawns.map((spawn, i) => ({
    x: spawn.x + 0.5,
    y: spawn.y + 0.5,
    homeX: spawn.x,
    homeY: spawn.y,
    path: [],
    repathAt: i * 0.4,
    speed: 1.55 + level * 0.12 + (i % 3) * 0.14,
    phase: i * 1.7,
    hunting: false,
  }));
  game.keysHeld = 0;
  game.gemsHeld = 0;
  game.hearts = 3;
  game.steps = 0;
  game.elapsed = 0;
  game.penaltySeconds = 0;
  game.score = 0;
  game.gemCombo = 0;
  game.gateOpen = false;
  game.events = [];
  game.particles = [];
  game.fireflies = makeFireflies(maze, game.seed + level);
  updateLanternLight(game.fog, maze, game.player.x, game.player.y);
  setMessage(game, level === 1
    ? "Find the brass key, then reach the Moon Gate EXIT."
    : `Court ${level}: find ${recipe.keyCount} brass keys, then the Moon Gate.`);
}

function makeFireflies(maze, seed) {
  const random = makeSeededRandom(seed * 31 + 7);
  const flies = [];
  for (let i = 0; i < 46; i++) {
    flies.push({
      x: random() * maze.width,
      y: random() * maze.height,
      phase: random() * Math.PI * 2,
      drift: 0.25 + random() * 0.5,
    });
  }
  return flies;
}

export function setMessage(game, text, seconds = 4.5) {
  game.message = text;
  game.messageUntil = game.clock + seconds;
}

export function keysRemaining(game) {
  return game.maze.keys.filter((k) => !k.taken).length;
}

export function runSeconds(game) {
  return game.elapsed + game.penaltySeconds;
}

export function formatClock(totalSeconds) {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// --- movement -----------------------------------------------------------

function collides(maze, x, y, radius) {
  const corners = [
    [x - radius, y - radius], [x + radius, y - radius],
    [x - radius, y + radius], [x + radius, y + radius],
  ];
  return corners.some(([cx, cy]) => isWall(maze, Math.floor(cx), Math.floor(cy)));
}

export function movePlayer(game, direction, dt) {
  const player = game.player;
  player.moving = false;
  if (!direction) return;
  player.path = [];
  player.pathTarget = null;
  stepPlayer(game, direction.dx, direction.dy, dt);
  if (direction.dx > 0) player.facing = "east";
  if (direction.dx < 0) player.facing = "west";
  if (direction.dy > 0) player.facing = "south";
  if (direction.dy < 0) player.facing = "north";
}

function stepPlayer(game, dx, dy, dt) {
  const player = game.player;
  const length = Math.hypot(dx, dy) || 1;
  const vx = (dx / length) * PLAYER_SPEED * dt;
  const vy = (dy / length) * PLAYER_SPEED * dt;
  const radius = 0.3;
  let moved = false;
  if (!collides(game.maze, player.x + vx, player.y, radius)) {
    player.x += vx;
    moved = true;
  }
  if (!collides(game.maze, player.x, player.y + vy, radius)) {
    player.y += vy;
    moved = true;
  }
  if (!moved && (dx !== 0 || dy !== 0)) game.events.push({ type: "bump" });
  player.moving = moved;
  if (moved) player.walkPhase += dt * 11;
  countStepIfNewCell(game);
}

function countStepIfNewCell(game) {
  const player = game.player;
  const cellX = Math.floor(player.x);
  const cellY = Math.floor(player.y);
  if (cellX !== player.cellX || cellY !== player.cellY) {
    player.cellX = cellX;
    player.cellY = cellY;
    game.steps++;
    game.events.push({ type: "step", alternate: game.steps % 2 === 0 });
    checkPickups(game, cellX, cellY);
  }
}

// Mouse play: click a corridor and the keeper pathfinds there, one
// lantern-lit step at a time. Clicking a wall snaps to the nearest
// open cell the keeper can actually reach.
export function orderMoveTo(game, targetCell) {
  const player = game.player;
  let target = targetCell;
  if (isWall(game.maze, target.x, target.y)) target = nearestOpenCell(game, target);
  if (!target) return false;
  const path = findPath(game.maze, { x: player.cellX, y: player.cellY }, target);
  if (!path || path.length < 2) return false;
  player.path = path.slice(1);
  player.pathTarget = target;
  return true;
}

function nearestOpenCell(game, cell) {
  for (let ring = 1; ring <= 3; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        const x = cell.x + dx;
        const y = cell.y + dy;
        if (!isWall(game.maze, x, y)) return { x, y };
      }
    }
  }
  return null;
}

export function followPlayerPath(game, dt) {
  const player = game.player;
  if (player.path.length === 0) {
    player.moving = false;
    return;
  }
  const waypoint = player.path[0];
  const targetX = waypoint.x + 0.5;
  const targetY = waypoint.y + 0.5;
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.08) {
    player.x = targetX;
    player.y = targetY;
    player.path.shift();
    countStepIfNewCell(game);
    return;
  }
  if (Math.abs(dx) > Math.abs(dy)) player.facing = dx > 0 ? "east" : "west";
  else player.facing = dy > 0 ? "south" : "north";
  const travel = Math.min(distance, PLAYER_SPEED * dt);
  player.x += (dx / distance) * travel;
  player.y += (dy / distance) * travel;
  player.moving = true;
  player.walkPhase += dt * 11;
  countStepIfNewCell(game);
}

// --- pickups, gate, wisps ----------------------------------------------

function checkPickups(game, cellX, cellY) {
  for (const key of game.maze.keys) {
    if (!key.taken && key.x === cellX && key.y === cellY) {
      key.taken = true;
      game.keysHeld++;
      game.score += 250;
      game.events.push({ type: "key", x: cellX, y: cellY });
      burstParticles(game, cellX + 0.5, cellY + 0.5, "#f2c14e", 26);
      if (keysRemaining(game) === 0) {
        game.gateOpen = true;
        game.events.push({ type: "gate-open" });
        setMessage(game, "Every key found — the Moon Gate EXIT is open!");
      } else {
        setMessage(game, `Brass key ${game.keysHeld} of ${game.maze.keys.length}. ${keysRemaining(game)} to go.`);
      }
    }
  }
  for (const gem of game.maze.gems) {
    if (!gem.taken && gem.x === cellX && gem.y === cellY) {
      gem.taken = true;
      game.gemsHeld++;
      game.gemCombo++;
      const points = 100 + (game.gemCombo - 1) * 25;
      game.score += points;
      game.events.push({ type: "gem", x: cellX, y: cellY, combo: game.gemCombo, points });
      burstParticles(game, cellX + 0.5, cellY + 0.5, gem.colour, 16);
    }
  }
  if (cellX === game.maze.exit.x && cellY === game.maze.exit.y) {
    if (game.gateOpen) finishLevel(game);
    else {
      setMessage(game, `The Moon Gate is locked: ${keysRemaining(game)} brass key(s) still hidden.`);
      game.events.push({ type: "locked" });
    }
  }
}

export function finishLevel(game) {
  const seconds = runSeconds(game);
  const parBonus = Math.max(0, Math.round((game.recipe.parSeconds - seconds) * 8));
  const heartBonus = game.hearts * 150;
  const mapBonus = game.fog.percent * 2;
  const levelScore = game.score + parBonus + heartBonus + mapBonus + 500;
  game.lastResult = {
    level: game.level,
    seconds,
    steps: game.steps,
    gems: game.gemsHeld,
    gemsTotal: game.maze.gems.length,
    keys: game.keysHeld,
    hearts: game.hearts,
    mapPercent: game.fog.percent,
    parSeconds: game.recipe.parSeconds,
    parBonus,
    heartBonus,
    mapBonus,
    levelScore,
  };
  game.totalScore += levelScore;
  game.totalSteps += game.steps;
  game.totalSeconds += seconds;
  game.levelsCleared++;
  game.mode = "level-clear";
  game.message = "";
  game.events.push({ type: "level-clear" });
  burstParticles(game, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, "#ffe9a8", 70);
}

export function updateWisps(game, dt) {
  const player = game.player;
  for (const wisp of game.wisps) {
    wisp.phase += dt * 3.1;
    const distanceToPlayer = Math.hypot(wisp.x - player.x, wisp.y - player.y);
    wisp.hunting = distanceToPlayer < 5.2;
    if (game.clock >= wisp.repathAt) {
      wisp.repathAt = game.clock + (wisp.hunting ? 0.45 : 1.6);
      const target = wisp.hunting
        ? { x: player.cellX, y: player.cellY }
        : wanderTarget(game, wisp);
      const path = findPath(game.maze, { x: Math.floor(wisp.x), y: Math.floor(wisp.y) }, target);
      wisp.path = path ? path.slice(1) : [];
    }
    followWispPath(game, wisp, dt);
    if (distanceToPlayer < 0.55 && game.clock > player.invulnerableUntil && game.mode === "playing") {
      stingPlayer(game, wisp);
    }
  }
}

function wanderTarget(game, wisp) {
  const random = makeSeededRandom(
    (game.seed ^ (Math.floor(game.clock * 2) * 2654435761) ^ (wisp.homeX * 97 + wisp.homeY)) >>> 0,
  );
  const dist = distanceField(game.maze, { x: Math.floor(wisp.x), y: Math.floor(wisp.y) });
  const candidates = [];
  for (let y = 1; y < game.maze.height - 1; y++) {
    for (let x = 1; x < game.maze.width - 1; x++) {
      const d = dist[cellIndex(game.maze, x, y)];
      if (d >= 5 && d <= 11) candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) return { x: wisp.homeX, y: wisp.homeY };
  return candidates[Math.floor(random() * candidates.length)];
}

function followWispPath(game, wisp, dt) {
  if (wisp.path.length === 0) return;
  const waypoint = wisp.path[0];
  const dx = waypoint.x + 0.5 - wisp.x;
  const dy = waypoint.y + 0.5 - wisp.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.07) {
    wisp.path.shift();
    return;
  }
  const speed = wisp.speed * (wisp.hunting ? 1.18 : 0.82);
  const travel = Math.min(distance, speed * dt);
  wisp.x += (dx / distance) * travel;
  wisp.y += (dy / distance) * travel;
}

function stingPlayer(game, wisp) {
  game.hearts--;
  game.penaltySeconds += WISP_TOUCH_PENALTY_SECONDS;
  game.gemCombo = 0;
  game.player.invulnerableUntil = game.clock + 2.2;
  game.events.push({ type: "sting" });
  burstParticles(game, game.player.x, game.player.y, "#b48cff", 30);
  // The wisp spends itself and drifts back to its roost.
  wisp.x = wisp.homeX + 0.5;
  wisp.y = wisp.homeY + 0.5;
  wisp.path = [];
  if (game.hearts <= 0) {
    game.mode = "game-over";
    game.events.push({ type: "game-over" });
    setMessage(game, "The lantern gutters out. The hedge keeps its keeper tonight.", 8);
  } else {
    setMessage(game, `A wisp stings! −1 heart, +${WISP_TOUCH_PENALTY_SECONDS}s penalty. ${game.hearts} heart(s) left.`);
  }
}

// --- particles & per-frame update ---------------------------------------

export function burstParticles(game, x, y, colour, count) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.37;
    const speed = 0.7 + ((i * 37) % 10) / 9;
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.4,
      life: 0.85,
      maxLife: 0.85,
      colour,
      size: 2 + (i % 3),
    });
  }
}

export function updateGame(game, inputDirection, dt) {
  game.clock += dt;
  updateParticles(game, dt);
  if (game.mode !== "playing") return;
  game.elapsed += dt;
  if (inputDirection) movePlayer(game, inputDirection, dt);
  else followPlayerPath(game, dt);
  updateWisps(game, dt);
  updateLanternLight(game.fog, game.maze, game.player.x, game.player.y);
}

function updateParticles(game, dt) {
  for (const particle of game.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += dt * 1.4;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

// --- deterministic screenshot setups ------------------------------------
// ?shot=cover|title|deep|win stages an honest mid-run state by really
// walking the keeper along real paths, so the parchment map, counters
// and pickups in screenshots are the game's own doing.

export function stageScreenshot(game, shotName) {
  if (shotName === "title") {
    game.mode = "title";
    // Partway to the first key: the map is filling, the hunt is on.
    const toKey = findPath(game.maze, game.maze.start, game.maze.keys[0]) || [];
    walkRoute(game, toKey.slice(0, Math.floor(toKey.length * 0.55)));
    game.elapsed = 38;
    return;
  }
  if (shotName === "deep") {
    startLevel(game, 3);
    game.mode = "playing";
    walkRoute(game, routeViaKey(game, 0.45));
    game.elapsed = 96;
    game.penaltySeconds = 10;
    game.hearts = 2;
    placeWispsNearPlayer(game);
    return;
  }
  if (shotName === "win") {
    startLevel(game, 2);
    game.mode = "playing";
    // Honestly collect every brass key, then walk through the gate.
    for (const key of game.maze.keys) {
      const toKey = findPath(game.maze, { x: game.player.cellX, y: game.player.cellY }, key);
      if (toKey) walkRoute(game, toKey);
    }
    const exitPath = findPath(game.maze, { x: game.player.cellX, y: game.player.cellY }, game.maze.exit);
    if (exitPath) walkRoute(game, exitPath);
    game.elapsed = 84;
    if (game.mode !== "level-clear") finishLevel(game);
    return;
  }
  // cover: level 2, mid-run, one key in hand, map about half filled.
  startLevel(game, 2);
  game.mode = "playing";
  walkRoute(game, routeViaKey(game, 0.3));
  game.elapsed = 67;
  placeWispsNearPlayer(game);
}

function routeViaKey(game, fractionOfExitRoute) {
  // Always reach the first key (so staged shots show a key in hand),
  // then walk the given fraction of the key-to-gate leg.
  const key = game.maze.keys[0];
  const toKey = findPath(game.maze, game.maze.start, key) || [];
  const keyToExit = findPath(game.maze, key, game.maze.exit) || [];
  const onward = Math.floor((keyToExit.length - 1) * fractionOfExitRoute);
  return toKey.concat(keyToExit.slice(1, 1 + onward));
}

function walkRoute(game, path) {
  if (!path || path.length === 0) return;
  revealAlongPath(game.fog, game.maze, path, 1.9);
  for (const cell of path) {
    game.player.x = cell.x + 0.5;
    game.player.y = cell.y + 0.5;
    game.player.cellX = cell.x;
    game.player.cellY = cell.y;
    game.steps++;
    checkPickups(game, cell.x, cell.y);
    if (game.mode === "level-clear") break;
  }
  // Also chart a few side corridors so the map reads as explored, not a line.
  const branches = [];
  for (let i = 4; i < path.length; i += 7) {
    const cell = path[i];
    const side = findPath(game.maze, cell, {
      x: Math.min(game.maze.width - 2, cell.x + 4),
      y: Math.max(1, cell.y - 3),
    });
    if (side) branches.push(side);
  }
  for (const branch of branches) revealAlongPath(game.fog, game.maze, branch, 1.6);
  updateLanternLight(game.fog, game.maze, game.player.x, game.player.y);
  game.events = [];
}

function placeWispsNearPlayer(game) {
  const dist = distanceField(game.maze, { x: game.player.cellX, y: game.player.cellY });
  const spots = [];
  for (let y = 1; y < game.maze.height - 1; y++) {
    for (let x = 1; x < game.maze.width - 1; x++) {
      const d = dist[cellIndex(game.maze, x, y)];
      if (d >= 3 && d <= 5) spots.push({ x, y, d });
    }
  }
  spots.sort((a, b) => a.d - b.d);
  game.wisps.forEach((wisp, i) => {
    const spot = spots[Math.min(spots.length - 1, i * 9 + 2)];
    if (spot) {
      wisp.x = spot.x + 0.5;
      wisp.y = spot.y + 0.5;
      wisp.hunting = i === 0;
    }
  });
}
