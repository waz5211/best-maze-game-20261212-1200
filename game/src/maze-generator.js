// maze-generator.js — seeded hedge-maze generation for Emberwick.
// A recursive-backtracker carves a perfect maze, then a few walls are
// braided away so wrong turns loop back instead of always dead-ending.
// Everything is deterministic for a given seed: the same seed always
// grows the same hedge, which the screenshot modes rely on.

export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashCell(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + (salt | 0) * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const DIRECTIONS = [
  { name: "north", dx: 0, dy: -1 },
  { name: "east", dx: 1, dy: 0 },
  { name: "south", dx: 0, dy: 1 },
  { name: "west", dx: -1, dy: 0 },
];

export function cellIndex(maze, x, y) {
  return y * maze.width + x;
}

export function insideMaze(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.width && y < maze.height;
}

export function isWall(maze, x, y) {
  if (!insideMaze(maze, x, y)) return true;
  return maze.walls[cellIndex(maze, x, y)] === 1;
}

export function isOpen(maze, x, y) {
  return !isWall(maze, x, y);
}

// Level recipe: each deeper court of the hedge is wider, holds one more
// brass key (up to three), more gems and one more patrolling wisp.
export function levelRecipe(level) {
  const width = 21 + Math.min(level - 1, 6) * 4;
  const height = 15 + Math.min(level - 1, 6) * 2;
  return {
    level,
    width: width % 2 === 0 ? width + 1 : width,
    height: height % 2 === 0 ? height + 1 : height,
    keyCount: Math.min(1 + Math.floor((level - 1) / 1), 3),
    gemCount: 6 + level * 2,
    wispCount: Math.min(1 + level, 6),
    braidChance: 0.14,
    parSeconds: 75 + level * 35,
  };
}

export function generateMaze(seed, recipe) {
  const random = makeSeededRandom(seed);
  const { width, height } = recipe;
  const walls = new Uint8Array(width * height).fill(1);
  const maze = { width, height, walls, seed, level: recipe.level };

  carvePerfectMaze(maze, random);
  braidDeadEnds(maze, random, recipe.braidChance);
  openCourtyards(maze, random);

  const start = { x: 1, y: height - 2 };
  const exit = pickExitCell(maze, start);
  maze.start = start;
  maze.exit = exit;
  maze.solution = findPath(maze, start, exit) || [];

  const distances = distanceField(maze, start);
  maze.keys = placeKeys(maze, random, distances, recipe.keyCount);
  maze.gems = placeGems(maze, random, distances, recipe.gemCount);
  maze.wispSpawns = placeWispSpawns(maze, random, distances, recipe.wispCount);
  maze.openCells = countOpenCells(maze);
  return maze;
}

function carvePerfectMaze(maze, random) {
  const { width, height, walls } = maze;
  const visited = new Uint8Array(width * height);
  const stack = [{ x: 1, y: 1 }];
  walls[cellIndex(maze, 1, 1)] = 0;
  visited[cellIndex(maze, 1, 1)] = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const neighbours = [];
    for (const dir of DIRECTIONS) {
      const nx = current.x + dir.dx * 2;
      const ny = current.y + dir.dy * 2;
      if (nx > 0 && ny > 0 && nx < width - 1 && ny < height - 1 && !visited[cellIndex(maze, nx, ny)]) {
        neighbours.push({ nx, ny, dir });
      }
    }
    if (neighbours.length === 0) {
      stack.pop();
      continue;
    }
    const pick = neighbours[Math.floor(random() * neighbours.length)];
    walls[cellIndex(maze, current.x + pick.dir.dx, current.y + pick.dir.dy)] = 0;
    walls[cellIndex(maze, pick.nx, pick.ny)] = 0;
    visited[cellIndex(maze, pick.nx, pick.ny)] = 1;
    stack.push({ x: pick.nx, y: pick.ny });
  }
}

function braidDeadEnds(maze, random, chance) {
  for (let y = 1; y < maze.height - 1; y++) {
    for (let x = 1; x < maze.width - 1; x++) {
      if (isWall(maze, x, y)) continue;
      const openNeighbours = DIRECTIONS.filter((d) => isOpen(maze, x + d.dx, y + d.dy));
      if (openNeighbours.length !== 1) continue;
      if (random() > chance) continue;
      const closed = DIRECTIONS.filter(
        (d) => isWall(maze, x + d.dx, y + d.dy) && isOpen(maze, x + d.dx * 2, y + d.dy * 2),
      );
      if (closed.length === 0) continue;
      const dir = closed[Math.floor(random() * closed.length)];
      maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)] = 0;
    }
  }
}

// Two small clearings give the lantern room to breathe and wisps a stage.
function openCourtyards(maze, random) {
  for (let i = 0; i < 2; i++) {
    const cx = 3 + Math.floor(random() * (maze.width - 6));
    const cy = 3 + Math.floor(random() * (maze.height - 6));
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (insideMaze(maze, cx + dx, cy + dy) && cx + dx > 0 && cy + dy > 0 &&
            cx + dx < maze.width - 1 && cy + dy < maze.height - 1) {
          maze.walls[cellIndex(maze, cx + dx, cy + dy)] = 0;
        }
      }
    }
  }
}

export function distanceField(maze, from) {
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue = [from];
  dist[cellIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist[cellIndex(maze, cell.x, cell.y)];
    for (const dir of DIRECTIONS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (isOpen(maze, nx, ny) && dist[cellIndex(maze, nx, ny)] === -1) {
        dist[cellIndex(maze, nx, ny)] = d + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

function pickExitCell(maze, start) {
  const dist = distanceField(maze, start);
  let best = { x: maze.width - 2, y: 1 };
  let bestScore = -1;
  for (let y = 1; y < maze.height - 1; y++) {
    for (let x = 1; x < maze.width - 1; x++) {
      if (isWall(maze, x, y)) continue;
      const d = dist[cellIndex(maze, x, y)];
      // Favour far cells in the upper-right, where the Moon Gate belongs.
      const score = d + (x / maze.width) * 6 + (1 - y / maze.height) * 6;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

export function findPath(maze, from, to) {
  if (isWall(maze, to.x, to.y)) return null;
  const cameFrom = new Int32Array(maze.width * maze.height).fill(-2);
  const queue = [from];
  cameFrom[cellIndex(maze, from.x, from.y)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) break;
    for (const dir of DIRECTIONS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (isOpen(maze, nx, ny) && cameFrom[cellIndex(maze, nx, ny)] === -2) {
        cameFrom[cellIndex(maze, nx, ny)] = cellIndex(maze, cell.x, cell.y);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  const targetIndex = cellIndex(maze, to.x, to.y);
  if (cameFrom[targetIndex] === -2) return null;
  const path = [];
  let cursor = targetIndex;
  while (cursor !== -1) {
    path.push({ x: cursor % maze.width, y: Math.floor(cursor / maze.width) });
    cursor = cameFrom[cursor];
  }
  path.reverse();
  return path;
}

function farOpenCells(maze, distances, minimumDistance) {
  const cells = [];
  for (let y = 1; y < maze.height - 1; y++) {
    for (let x = 1; x < maze.width - 1; x++) {
      if (isWall(maze, x, y)) continue;
      if (x === maze.exit.x && y === maze.exit.y) continue;
      const d = distances[cellIndex(maze, x, y)];
      if (d >= minimumDistance) cells.push({ x, y, d });
    }
  }
  return cells;
}

function spreadPicks(cells, random, count, minSeparation) {
  const shuffled = cells.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const picks = [];
  for (const cell of shuffled) {
    if (picks.length >= count) break;
    if (picks.every((p) => Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) >= minSeparation)) {
      picks.push({ x: cell.x, y: cell.y });
    }
  }
  for (const cell of shuffled) {
    if (picks.length >= count) break;
    if (!picks.some((p) => p.x === cell.x && p.y === cell.y)) picks.push({ x: cell.x, y: cell.y });
  }
  return picks;
}

function placeKeys(maze, random, distances, count) {
  // Keys sit in far corners of the hedge, never on the start's doorstep.
  const far = farOpenCells(maze, distances, Math.floor(maze.width * 0.55))
    .sort((a, b) => b.d - a.d)
    .slice(0, Math.max(24, count * 18));
  return spreadPicks(far, random, count, 7).map((cell, i) => ({
    x: cell.x, y: cell.y, id: i, taken: false,
  }));
}

function placeGems(maze, random, distances, count) {
  const cells = farOpenCells(maze, distances, 4)
    .filter((c) => !maze.keys.some((k) => k.x === c.x && k.y === c.y));
  const hues = ["#7fe7d2", "#f2c14e", "#e88bb0", "#9db8ff"];
  return spreadPicks(cells, random, count, 3).map((cell, i) => ({
    x: cell.x, y: cell.y, id: i, taken: false, colour: hues[i % hues.length],
  }));
}

function placeWispSpawns(maze, random, distances, count) {
  const cells = farOpenCells(maze, distances, Math.floor(maze.width * 0.4));
  return spreadPicks(cells, random, count, 6);
}

function countOpenCells(maze) {
  let total = 0;
  for (let i = 0; i < maze.walls.length; i++) if (maze.walls[i] === 0) total++;
  return total;
}

export function deadEndCells(maze) {
  const ends = [];
  for (let y = 1; y < maze.height - 1; y++) {
    for (let x = 1; x < maze.width - 1; x++) {
      if (isWall(maze, x, y)) continue;
      const open = DIRECTIONS.filter((d) => isOpen(maze, x + d.dx, y + d.dy)).length;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}
