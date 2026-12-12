// fog-map.js — lantern light, fog of war and the map that fills as you go.
// Cells inside the lantern radius are lit; cells seen before stay on the
// keeper's parchment map forever; the rest of the hedge is uncharted.

import { cellIndex, insideMaze, isWall } from "./maze-generator.js";

export const LANTERN_RADIUS = 3.6;

export function createFogMap(maze) {
  return {
    explored: new Uint8Array(maze.width * maze.height),
    lit: new Uint8Array(maze.width * maze.height),
    exploredCount: 0,
    percent: 0,
  };
}

// Light falls in a soft disc, but hedge walls drink it: a wall cell is lit
// (you see the hedge face) while cells hidden behind two walls stay dark.
export function updateLanternLight(fog, maze, playerX, playerY) {
  fog.lit.fill(0);
  const radius = LANTERN_RADIUS;
  const minX = Math.max(0, Math.floor(playerX - radius - 1));
  const maxX = Math.min(maze.width - 1, Math.ceil(playerX + radius + 1));
  const minY = Math.max(0, Math.floor(playerY - radius - 1));
  const maxY = Math.min(maze.height - 1, Math.ceil(playerY + radius + 1));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - playerX;
      const dy = y + 0.5 - playerY;
      const distance = Math.hypot(dx, dy);
      if (distance > radius + 0.6) continue;
      if (distance > 1.4 && sightLineBlocked(maze, playerX, playerY, x + 0.5, y + 0.5)) continue;
      const index = cellIndex(maze, x, y);
      fog.lit[index] = distance <= radius ? 2 : 1;
      if (!fog.explored[index]) {
        fog.explored[index] = 1;
        fog.exploredCount++;
      }
    }
  }
  fog.percent = Math.round((fog.exploredCount / (maze.width * maze.height)) * 100);
}

function sightLineBlocked(maze, fromX, fromY, toX, toY) {
  const steps = 14;
  let wallsCrossed = 0;
  let previousWasWall = false;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(fromX + (toX - fromX) * t);
    const y = Math.floor(fromY + (toY - fromY) * t);
    if (!insideMaze(maze, x, y)) return true;
    const wall = isWall(maze, x, y);
    if (wall && !previousWasWall) wallsCrossed++;
    previousWasWall = wall;
    if (wallsCrossed >= 2) return true;
  }
  return false;
}

export function isExplored(fog, maze, x, y) {
  return insideMaze(maze, x, y) && fog.explored[cellIndex(maze, x, y)] === 1;
}

export function isLit(fog, maze, x, y) {
  return insideMaze(maze, x, y) && fog.lit[cellIndex(maze, x, y)] > 0;
}

export function lightLevel(fog, maze, x, y) {
  if (!insideMaze(maze, x, y)) return 0;
  return fog.lit[cellIndex(maze, x, y)];
}

// Reveal a disc instantly; used by the deterministic screenshot setups so
// the parchment map shows an honest half-filled run.
export function revealAround(fog, maze, centreX, centreY, radius) {
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (Math.hypot(x + 0.5 - centreX, y + 0.5 - centreY) <= radius) {
        const index = cellIndex(maze, x, y);
        if (!fog.explored[index]) {
          fog.explored[index] = 1;
          fog.exploredCount++;
        }
      }
    }
  }
  fog.percent = Math.round((fog.exploredCount / (maze.width * maze.height)) * 100);
}

export function revealAlongPath(fog, maze, path, radius) {
  for (const cell of path) revealAround(fog, maze, cell.x + 0.5, cell.y + 0.5, radius);
}
