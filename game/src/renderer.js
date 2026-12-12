// renderer.js — all of Emberwick's canvas art, drawn from code.
// Left: the hedge maze under lantern light, fog lifting as you explore.
// Right: the keeper's parchment panel — big timer and step counters,
// keys, hearts, score, and the map that fills in as you go. The Moon
// Gate EXIT is always marked with a moonbeam and a compass arrow.

import { hashCell, isWall } from "./maze-generator.js";
import { isExplored, isLit, lightLevel } from "./fog-map.js";
import { formatClock, keysRemaining, runSeconds } from "./game-state.js";

export const VIEW = { x: 16, y: 16, width: 848, height: 640 };
export const PANEL = { x: 880, y: 16, width: 384, height: 640 };
export const TILE = 46;

const INK = "#f3e9cf";
const GOLD = "#f2c14e";
const PARCHMENT = "#e9dcbc";

export function cameraFor(game) {
  const maze = game.maze;
  const worldW = maze.width * TILE;
  const worldH = maze.height * TILE;
  let camX = game.player.x * TILE - VIEW.width / 2;
  let camY = game.player.y * TILE - VIEW.height / 2;
  camX = worldW <= VIEW.width ? (worldW - VIEW.width) / 2
    : Math.max(0, Math.min(worldW - VIEW.width, camX));
  camY = worldH <= VIEW.height ? (worldH - VIEW.height) / 2
    : Math.max(0, Math.min(worldH - VIEW.height, camY));
  return { x: camX, y: camY };
}

export function pixelToMazeCell(game, pixelX, pixelY) {
  if (pixelX < VIEW.x || pixelY < VIEW.y ||
      pixelX > VIEW.x + VIEW.width || pixelY > VIEW.y + VIEW.height) return null;
  const camera = cameraFor(game);
  return {
    x: Math.floor((pixelX - VIEW.x + camera.x) / TILE),
    y: Math.floor((pixelY - VIEW.y + camera.y) / TILE),
  };
}

export function drawGame(ctx, game, input) {
  drawBackdrop(ctx);
  const camera = cameraFor(game);
  ctx.save();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.width, VIEW.height, 14);
  ctx.clip();
  drawMazeFloorAndHedges(ctx, game, camera);
  drawPathDots(ctx, game, camera);
  drawPickups(ctx, game, camera);
  drawMoonGate(ctx, game, camera);
  drawWisps(ctx, game, camera);
  drawKeeper(ctx, game, camera);
  drawFirefliesAndParticles(ctx, game, camera);
  drawLanternGlow(ctx, game, camera);
  drawHoverCell(ctx, game, camera, input);
  drawExitCompass(ctx, game, camera);
  ctx.restore();
  strokeFrame(ctx, VIEW, "rgba(214,178,106,0.55)");
  drawSidePanel(ctx, game);
  drawBottomBar(ctx, game);
  drawMessageToast(ctx, game);
  if (game.mode === "title") drawTitleOverlay(ctx, game);
  if (game.mode === "paused") drawPausedOverlay(ctx);
  if (game.mode === "level-clear") drawResultsOverlay(ctx, game);
  if (game.mode === "game-over") drawGameOverOverlay(ctx, game);
  if (input && input.helpVisible) drawHelpOverlay(ctx);
}

function drawBackdrop(ctx) {
  const gradient = ctx.createRadialGradient(440, 330, 80, 640, 360, 900);
  gradient.addColorStop(0, "#22362c");
  gradient.addColorStop(0.55, "#101d17");
  gradient.addColorStop(1, "#060d0a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1280, 720);
}

function cellToPixel(camera, cellX, cellY) {
  return {
    x: VIEW.x + cellX * TILE - camera.x,
    y: VIEW.y + cellY * TILE - camera.y,
  };
}

function drawMazeFloorAndHedges(ctx, game, camera) {
  const maze = game.maze;
  const minX = Math.max(0, Math.floor(camera.x / TILE) - 1);
  const maxX = Math.min(maze.width - 1, Math.ceil((camera.x + VIEW.width) / TILE) + 1);
  const minY = Math.max(0, Math.floor(camera.y / TILE) - 1);
  const maxY = Math.min(maze.height - 1, Math.ceil((camera.y + VIEW.height) / TILE) + 1);
  ctx.fillStyle = "#0a120e";
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const { x: px, y: py } = cellToPixel(camera, x, y);
      const explored = isExplored(game.fog, maze, x, y);
      const lit = lightLevel(game.fog, maze, x, y);
      if (isWall(maze, x, y)) drawHedgeCell(ctx, x, y, px, py, explored, lit, game.clock);
      else drawFloorCell(ctx, x, y, px, py, explored, lit);
    }
  }
}

function drawFloorCell(ctx, x, y, px, py, explored, lit) {
  const checker = (x + y) % 2 === 0;
  if (!explored) {
    ctx.fillStyle = checker ? "#0c1611" : "#0a130e";
  } else if (lit === 2) {
    ctx.fillStyle = checker ? "#8a7a56" : "#7d6e4e";
  } else if (lit === 1) {
    ctx.fillStyle = checker ? "#5d5138" : "#54492f";
  } else {
    ctx.fillStyle = checker ? "#4a4130" : "#423a2a";
  }
  ctx.fillRect(px, py, TILE, TILE);
  if (!explored) return;
  // Worn flagstone seams and a few deterministic pebbles / moss flecks.
  ctx.strokeStyle = "rgba(30,24,14,0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  for (let i = 0; i < 3; i++) {
    const rx = hashCell(x, y, i * 3 + 1);
    const ry = hashCell(x, y, i * 3 + 2);
    ctx.fillStyle = i === 0 ? "rgba(90,120,70,0.5)" : "rgba(40,32,18,0.35)";
    ctx.beginPath();
    ctx.ellipse(px + 6 + rx * (TILE - 12), py + 6 + ry * (TILE - 12), 3.2, 2.1, rx * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHedgeCell(ctx, x, y, px, py, explored, lit, clock) {
  if (!explored) {
    ctx.fillStyle = "#14231a";
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = "rgba(70,110,80,0.16)";
    for (let i = 0; i < 4; i++) {
      const rx = hashCell(x, y, 40 + i);
      const ry = hashCell(x, y, 60 + i);
      ctx.beginPath();
      ctx.arc(px + 7 + rx * (TILE - 14), py + 7 + ry * (TILE - 14), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  const base = lit === 2 ? "#2e6b3e" : lit === 1 ? "#265636" : "#1e452b";
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  // Layered leaf blobs, positions hashed per cell so the hedge is stable.
  const leafColours = lit === 2
    ? ["#3f8f52", "#357a45", "#4da35e", "#2c6b3c"]
    : ["#2f7042", "#286038", "#377d49", "#224f30"];
  for (let i = 0; i < 9; i++) {
    const rx = hashCell(x, y, i * 7 + 3);
    const ry = hashCell(x, y, i * 7 + 5);
    const sway = Math.sin(clock * 1.3 + x * 1.7 + y * 2.3 + i) * 0.8;
    ctx.fillStyle = leafColours[i % leafColours.length];
    ctx.beginPath();
    ctx.arc(px + 5 + rx * (TILE - 10) + sway, py + 5 + ry * (TILE - 10), 6.5 + rx * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Occasional pale night-blossom so walls read instantly against floor.
  if (hashCell(x, y, 99) > 0.72) {
    const bx = px + 10 + hashCell(x, y, 100) * (TILE - 20);
    const by = py + 10 + hashCell(x, y, 101) * (TILE - 20);
    ctx.fillStyle = "#f6d9e8";
    for (let petal = 0; petal < 5; petal++) {
      const angle = (petal / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(angle) * 3.4, by + Math.sin(angle) * 3.4, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(bx, by, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.fillRect(px, py + TILE - 5, TILE, 5);
}

function drawPathDots(ctx, game, camera) {
  const path = game.player.path;
  if (!path || path.length === 0) return;
  ctx.fillStyle = "rgba(255,233,168,0.9)";
  path.forEach((cell, i) => {
    if (i % 1 !== 0) return;
    const { x, y } = cellToPixel(camera, cell.x, cell.y);
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2, i === path.length - 1 ? 6 : 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  const target = path[path.length - 1];
  const { x, y } = cellToPixel(camera, target.x, target.y);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x + TILE / 2, y + TILE / 2, 11 + Math.sin(game.clock * 6) * 2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawPickups(ctx, game, camera) {
  for (const gem of game.maze.gems) {
    if (gem.taken || !isExplored(game.fog, game.maze, gem.x, gem.y)) continue;
    const { x, y } = cellToPixel(camera, gem.x, gem.y);
    drawGem(ctx, x + TILE / 2, y + TILE / 2 + Math.sin(game.clock * 3 + gem.id) * 2.5, gem.colour, 1);
  }
  for (const key of game.maze.keys) {
    if (key.taken) continue;
    const { x, y } = cellToPixel(camera, key.x, key.y);
    // Keys glint through the hedge-top even before their court is charted,
    // so the hunt always has a direction worth chasing.
    const seen = isExplored(game.fog, game.maze, key.x, key.y);
    drawBrassKey(ctx, x + TILE / 2, y + TILE / 2, 1, seen ? 1 : 0.55, game.clock);
    if (seen) labelPill(ctx, x + TILE / 2, y - 4, "KEY", "#3a2a08", GOLD);
  }
}

export function drawGem(ctx, cx, cy, colour, scale) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.shadowColor = colour;
  ctx.shadowBlur = 14;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(8, -2);
  ctx.lineTo(0, 12);
  ctx.lineTo(-8, -2);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(4.5, -2);
  ctx.lineTo(0, 3);
  ctx.lineTo(-4.5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawBrassKey(ctx, cx, cy, scale, alpha, clock) {
  ctx.save();
  ctx.translate(cx, cy + Math.sin(clock * 2.6) * 2);
  ctx.rotate(-0.5);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.shadowColor = GOLD;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(-8, 0, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.lineTo(15, 0);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(10, 7);
  ctx.moveTo(15, 0);
  ctx.lineTo(15, 9);
  ctx.stroke();
  ctx.restore();
}

function drawMoonGate(ctx, game, camera) {
  const exit = game.maze.exit;
  const { x, y } = cellToPixel(camera, exit.x, exit.y);
  const cx = x + TILE / 2;
  const cy = y + TILE / 2;
  // Moonbeam: the way out is marked from anywhere in the court.
  const beam = ctx.createLinearGradient(cx, y - 190, cx, cy);
  beam.addColorStop(0, "rgba(190,220,255,0)");
  beam.addColorStop(1, game.gateOpen ? "rgba(255,233,168,0.5)" : "rgba(170,205,255,0.42)");
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy);
  ctx.lineTo(cx - 26, y - 190);
  ctx.lineTo(cx + 26, y - 190);
  ctx.lineTo(cx + 7, cy);
  ctx.closePath();
  ctx.fill();
  // Stone arch with a crescent moon.
  ctx.save();
  ctx.shadowColor = game.gateOpen ? GOLD : "#9dc4ff";
  ctx.shadowBlur = 24;
  ctx.strokeStyle = game.gateOpen ? "#ffe9a8" : "#b9d4ff";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy + 12, 19, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 19, cy + 12);
  ctx.lineTo(cx - 19, cy + 21);
  ctx.moveTo(cx + 19, cy + 12);
  ctx.lineTo(cx + 19, cy + 21);
  ctx.stroke();
  ctx.restore();
  const portal = ctx.createRadialGradient(cx, cy + 2, 2, cx, cy + 2, 20);
  portal.addColorStop(0, game.gateOpen ? "rgba(255,240,190,0.95)" : "rgba(150,190,255,0.75)");
  portal.addColorStop(1, "rgba(60,90,160,0.05)");
  ctx.fillStyle = portal;
  ctx.beginPath();
  ctx.arc(cx, cy + 4, 18, 0, Math.PI * 2);
  ctx.fill();
  drawCrescent(ctx, cx, cy - 4, 8, "#fff6d8");
  if (!game.gateOpen) {
    ctx.strokeStyle = "rgba(220,225,235,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 6);
    ctx.lineTo(cx + 16, cy + 16);
    ctx.moveTo(cx + 16, cy + 6);
    ctx.lineTo(cx - 16, cy + 16);
    ctx.stroke();
    drawPadlock(ctx, cx, cy + 13);
  }
  labelPill(ctx, cx, y - 10, game.gateOpen ? "EXIT — OPEN" : "EXIT", "#10203c", "#cfe4ff");
}

function drawCrescent(ctx, cx, cy, radius, colour) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 0.42, Math.PI * 1.58, false);
  ctx.arc(cx + radius * 0.55, cy, radius * 0.8, Math.PI * 1.42, Math.PI * 0.58, true);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPadlock(ctx, cx, cy) {
  ctx.fillStyle = GOLD;
  roundRect(ctx, cx - 7, cy - 2, 14, 12, 3);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy - 2, 5, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = "#3a2a08";
  ctx.beginPath();
  ctx.arc(cx, cy + 4, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawWisps(ctx, game, camera) {
  for (const wisp of game.wisps) {
    const cellX = Math.floor(wisp.x);
    const cellY = Math.floor(wisp.y);
    if (!isLit(game.fog, game.maze, cellX, cellY) && !isExplored(game.fog, game.maze, cellX, cellY)) continue;
    const px = VIEW.x + wisp.x * TILE - camera.x;
    const py = VIEW.y + wisp.y * TILE - camera.y + Math.sin(wisp.phase) * 3.5;
    ctx.save();
    ctx.shadowColor = wisp.hunting ? "#ff7ad9" : "#9a7bff";
    ctx.shadowBlur = 26;
    const body = ctx.createRadialGradient(px, py - 4, 2, px, py, 19);
    body.addColorStop(0, wisp.hunting ? "#ffd7f2" : "#e4dcff");
    body.addColorStop(0.55, wisp.hunting ? "#e05fb8" : "#8a6fe8");
    body.addColorStop(1, "rgba(90,60,180,0.05)");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(px, py - 19);
    ctx.bezierCurveTo(px + 13, py - 6, px + 11, py + 8, px + 6, py + 17);
    ctx.lineTo(px + 2, py + 11);
    ctx.lineTo(px - 2, py + 18);
    ctx.lineTo(px - 6, py + 11);
    ctx.bezierCurveTo(px - 11, py + 8, px - 13, py - 6, px, py - 19);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#1c1038";
    ctx.beginPath();
    ctx.arc(px - 4.5, py - 3, 2.4, 0, Math.PI * 2);
    ctx.arc(px + 4.5, py - 3, 2.4, 0, Math.PI * 2);
    ctx.fill();
    if (wisp.hunting) labelPill(ctx, px, py - 30, "!", "#3c0f2e", "#ffb3e2");
  }
}

function drawKeeper(ctx, game, camera) {
  const player = game.player;
  const px = VIEW.x + player.x * TILE - camera.x;
  const py = VIEW.y + player.y * TILE - camera.y;
  const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 3 : Math.sin(game.clock * 2.2) * 1.2;
  const blink = game.clock < player.invulnerableUntil && Math.floor(game.clock * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(px, py + 18, 15, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak
  const cloak = ctx.createLinearGradient(px, py - 20, px, py + 20);
  cloak.addColorStop(0, "#2e8f86");
  cloak.addColorStop(1, "#17544f");
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(px, py - 19 - bob);
  ctx.bezierCurveTo(px + 14, py - 12 - bob, px + 15, py + 8, px + 12, py + 19);
  ctx.lineTo(px + 5, py + 15);
  ctx.lineTo(px, py + 20);
  ctx.lineTo(px - 5, py + 15);
  ctx.lineTo(px - 12, py + 19);
  ctx.bezierCurveTo(px - 15, py + 8, px - 14, py - 12 - bob, px, py - 19 - bob);
  ctx.fill();
  ctx.strokeStyle = "rgba(242,193,78,0.85)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - 11, py + 16);
  ctx.quadraticCurveTo(px, py + 21, px + 11, py + 16);
  ctx.stroke();
  // Hood and face
  ctx.fillStyle = "#1d6a63";
  ctx.beginPath();
  ctx.arc(px, py - 13 - bob, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2cf9f";
  ctx.beginPath();
  ctx.arc(px, py - 11 - bob, 7.6, 0, Math.PI * 2);
  ctx.fill();
  const lookX = player.facing === "east" ? 2.2 : player.facing === "west" ? -2.2 : 0;
  const lookY = player.facing === "south" ? 1.4 : player.facing === "north" ? -1 : 0;
  ctx.fillStyle = "#26302a";
  ctx.beginPath();
  ctx.arc(px - 2.8 + lookX, py - 11.5 - bob + lookY, 1.5, 0, Math.PI * 2);
  ctx.arc(px + 2.8 + lookX, py - 11.5 - bob + lookY, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8a5a34";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(px + lookX, py - 7.5 - bob + lookY, 2.6, 0.25, Math.PI - 0.25);
  ctx.stroke();
  // Scarf
  ctx.fillStyle = "#e88b4e";
  roundRect(ctx, px - 8, py - 4.5 - bob, 16, 5.5, 2.5);
  ctx.fill();
  // Swinging lantern in the leading hand
  const side = player.facing === "west" ? -1 : 1;
  const swing = Math.sin(player.walkPhase * 0.9 + game.clock * 1.6) * 3;
  const lx = px + side * 17;
  const ly = py + 4 + swing * 0.5 - bob * 0.4;
  ctx.strokeStyle = "#5a4326";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(px + side * 9, py - 1 - bob);
  ctx.lineTo(lx, ly - 9);
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = "#ffca66";
  ctx.shadowBlur = 30;
  ctx.fillStyle = "#ffd98a";
  roundRect(ctx, lx - 6, ly - 8, 12, 16, 3);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "#6b4d1f";
  ctx.lineWidth = 2;
  roundRect(ctx, lx - 6, ly - 8, 12, 16, 3);
  ctx.stroke();
  ctx.fillStyle = "#fff3cf";
  ctx.beginPath();
  ctx.arc(lx, ly, 3.6 + Math.sin(game.clock * 9) * 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFirefliesAndParticles(ctx, game, camera) {
  for (const fly of game.fireflies) {
    const fx = fly.x + Math.sin(game.clock * fly.drift + fly.phase) * 0.7;
    const fy = fly.y + Math.cos(game.clock * fly.drift * 0.8 + fly.phase) * 0.7;
    if (!isExplored(game.fog, game.maze, Math.floor(fx), Math.floor(fy))) continue;
    const px = VIEW.x + fx * TILE - camera.x;
    const py = VIEW.y + fy * TILE - camera.y;
    const glow = 0.35 + 0.65 * Math.abs(Math.sin(game.clock * 1.8 + fly.phase * 3));
    ctx.fillStyle = `rgba(255,236,160,${0.75 * glow})`;
    ctx.beginPath();
    ctx.arc(px, py, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const particle of game.particles) {
    const px = VIEW.x + particle.x * TILE - camera.x;
    const py = VIEW.y + particle.y * TILE - camera.y;
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(px, py, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLanternGlow(ctx, game, camera) {
  const px = VIEW.x + game.player.x * TILE - camera.x;
  const py = VIEW.y + game.player.y * TILE - camera.y;
  const glow = ctx.createRadialGradient(px, py, 30, px, py, TILE * 4.1);
  glow.addColorStop(0, "rgba(255,205,110,0.20)");
  glow.addColorStop(0.55, "rgba(255,190,90,0.07)");
  glow.addColorStop(1, "rgba(10,16,24,0.34)");
  ctx.fillStyle = glow;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);
}

function drawHoverCell(ctx, game, camera, input) {
  if (!input || !input.mouseCell || game.mode !== "playing") return;
  const { x, y } = input.mouseCell;
  if (x < 0 || y < 0 || x >= game.maze.width || y >= game.maze.height) return;
  const cell = cellToPixel(camera, x, y);
  ctx.strokeStyle = isWall(game.maze, x, y) ? "rgba(255,120,120,0.7)" : "rgba(255,233,168,0.85)";
  ctx.lineWidth = 2;
  roundRect(ctx, cell.x + 3, cell.y + 3, TILE - 6, TILE - 6, 7);
  ctx.stroke();
}

function drawExitCompass(ctx, game, camera) {
  const exitPx = VIEW.x + (game.maze.exit.x + 0.5) * TILE - camera.x;
  const exitPy = VIEW.y + (game.maze.exit.y + 0.5) * TILE - camera.y;
  const inside = exitPx > VIEW.x + 30 && exitPx < VIEW.x + VIEW.width - 30 &&
    exitPy > VIEW.y + 30 && exitPy < VIEW.y + VIEW.height - 30;
  if (inside) return;
  const playerPx = VIEW.x + game.player.x * TILE - camera.x;
  const playerPy = VIEW.y + game.player.y * TILE - camera.y;
  const angle = Math.atan2(exitPy - playerPy, exitPx - playerPx);
  const cx = Math.max(VIEW.x + 46, Math.min(VIEW.x + VIEW.width - 46, exitPx));
  const cy = Math.max(VIEW.y + 46, Math.min(VIEW.y + VIEW.height - 46, exitPy));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = "#cfe4ff";
  ctx.shadowColor = "#9dc4ff";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(-8, -10);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  labelPill(ctx, cx, cy + 26, "EXIT", "#10203c", "#cfe4ff");
}

// --- parchment side panel ------------------------------------------------

function drawSidePanel(ctx, game) {
  const panel = ctx.createLinearGradient(PANEL.x, PANEL.y, PANEL.x, PANEL.y + PANEL.height);
  panel.addColorStop(0, "#2a2118");
  panel.addColorStop(1, "#1c150f");
  ctx.fillStyle = panel;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 14);
  ctx.fill();
  strokeFrame(ctx, PANEL, "rgba(214,178,106,0.55)");

  const left = PANEL.x + 22;
  const right = PANEL.x + PANEL.width - 22;
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  ctx.font = "700 34px Georgia, serif";
  ctx.fillText("EMBERWICK", left, PANEL.y + 44);
  ctx.fillStyle = "#cbb98d";
  ctx.font = "italic 16px Georgia, serif";
  ctx.fillText("the shifting hedge · a lantern maze", left, PANEL.y + 68);

  ctx.fillStyle = INK;
  ctx.font = "700 19px Georgia, serif";
  ctx.fillText(`COURT ${game.level}`, left, PANEL.y + 100);
  ctx.textAlign = "right";
  ctx.fillStyle = "#cbb98d";
  ctx.font = "15px Georgia, serif";
  ctx.fillText(`par ${formatClock(game.recipe.parSeconds)}`, right, PANEL.y + 100);
  ctx.textAlign = "left";

  // The run is timed and counted — big, shrunk-readable numerals.
  drawCounter(ctx, left, PANEL.y + 128, "TIME", formatClock(runSeconds(game)),
    game.penaltySeconds > 0 ? `+${game.penaltySeconds}s wisp penalty` : "keep moving");
  drawCounter(ctx, left + 176, PANEL.y + 128, "STEPS", String(game.steps),
    `best route ${game.maze.solution.length}`);
  drawCounter(ctx, left, PANEL.y + 216, "SCORE", String(game.score + game.totalScore),
    `${game.gemsHeld}/${game.maze.gems.length} gems`);
  drawHeartsAndKeys(ctx, game, left + 176, PANEL.y + 216);

  drawParchmentMap(ctx, game, left, PANEL.y + 300, PANEL.width - 44, 218);
  drawObjective(ctx, game, left, PANEL.y + 540, PANEL.width - 44);
}

function drawCounter(ctx, x, y, label, value, note) {
  ctx.fillStyle = "rgba(255,240,205,0.07)";
  roundRect(ctx, x, y, 164, 76, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(214,178,106,0.35)";
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, 164, 76, 10);
  ctx.stroke();
  ctx.fillStyle = "#cbb98d";
  ctx.font = "700 14px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(label, x + 13, y + 23);
  ctx.fillStyle = INK;
  ctx.font = "700 38px Georgia, serif";
  ctx.fillText(value, x + 12, y + 60);
  ctx.fillStyle = "#a8936c";
  ctx.font = "12.5px Georgia, serif";
  ctx.fillText(note, x + 86, y + 23);
}

function drawHeartsAndKeys(ctx, game, x, y) {
  ctx.fillStyle = "rgba(255,240,205,0.07)";
  roundRect(ctx, x, y, 164, 76, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(214,178,106,0.35)";
  roundRect(ctx, x, y, 164, 76, 10);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    drawHeart(ctx, x + 24 + i * 34, y + 24, 11, i < game.hearts ? "#ff7d8a" : "rgba(255,255,255,0.16)");
  }
  game.maze.keys.forEach((key, i) => {
    drawBrassKey(ctx, x + 20 + i * 27, y + 57, 0.68, key.taken ? 1 : 0.28, 0);
  });
  ctx.fillStyle = INK;
  ctx.font = "700 16px Georgia, serif";
  ctx.textAlign = "right";
  ctx.fillText(`${game.keysHeld}/${game.maze.keys.length} KEYS`, x + 152, y + 63);
  ctx.textAlign = "left";
}

function drawHeart(ctx, cx, cy, size, colour) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.85);
  ctx.bezierCurveTo(-size * 1.25, 0, -size * 0.7, -size, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.7, -size, size * 1.25, 0, 0, size * 0.85);
  ctx.fill();
  ctx.restore();
}

function drawParchmentMap(ctx, game, x, y, width, height) {
  ctx.fillStyle = PARCHMENT;
  roundRect(ctx, x, y, width, height, 10);
  ctx.fill();
  ctx.strokeStyle = "#8a6f3c";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, width, height, 10);
  ctx.stroke();
  ctx.fillStyle = "#4a3517";
  ctx.font = "700 16px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("KEEPER'S MAP", x + 13, y + 24);
  ctx.textAlign = "right";
  ctx.fillText(`${game.fog.percent}% charted`, x + width - 13, y + 24);
  ctx.textAlign = "left";

  const maze = game.maze;
  const mapX = x + 12;
  const mapY = y + 34;
  const mapW = width - 24;
  const mapH = height - 60;
  const cell = Math.min(mapW / maze.width, mapH / maze.height);
  const originX = mapX + (mapW - cell * maze.width) / 2;
  const originY = mapY + (mapH - cell * maze.height) / 2;
  ctx.fillStyle = "#241a10";
  ctx.fillRect(originX, originY, cell * maze.width, cell * maze.height);
  for (let cy = 0; cy < maze.height; cy++) {
    for (let cx = 0; cx < maze.width; cx++) {
      if (!isExplored(game.fog, maze, cx, cy)) continue;
      ctx.fillStyle = isWall(maze, cx, cy) ? "#3d6b45" : "#f4e8c8";
      ctx.fillRect(originX + cx * cell, originY + cy * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  // Uncharted hatch corner note, keys, exit star and the keeper dot.
  for (const key of maze.keys) {
    if (key.taken) continue;
    ctx.fillStyle = "#b8860b";
    ctx.beginPath();
    ctx.arc(originX + (key.x + 0.5) * cell, originY + (key.y + 0.5) * cell, Math.max(3, cell * 0.42), 0, Math.PI * 2);
    ctx.fill();
  }
  const exitX = originX + (maze.exit.x + 0.5) * cell;
  const exitY = originY + (maze.exit.y + 0.5) * cell;
  drawStar(ctx, exitX, exitY, Math.max(7, cell * 0.95), game.gateOpen ? "#e8a812" : "#3a6fd8");
  ctx.fillStyle = "#274b8f";
  ctx.font = "700 13px Georgia, serif";
  ctx.fillText("EXIT", Math.min(exitX + 9, x + width - 48), exitY + 4);
  const playerX = originX + game.player.x * cell;
  const playerY = originY + game.player.y * cell;
  ctx.fillStyle = "#d8443c";
  ctx.strokeStyle = "#fff6e0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(playerX, playerY, Math.max(4.5, cell * 0.55), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#4a3517";
  ctx.font = "italic 12.5px Georgia, serif";
  ctx.fillText("the map fills in as you explore", x + 13, y + height - 7);
}

function drawStar(ctx, cx, cy, radius, colour) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawObjective(ctx, game, x, y, width) {
  ctx.fillStyle = "rgba(255,240,205,0.07)";
  roundRect(ctx, x, y, width, 84, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(214,178,106,0.35)";
  roundRect(ctx, x, y, width, 84, 10);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.font = "700 15px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("THE WAY OUT", x + 14, y + 24);
  ctx.fillStyle = INK;
  ctx.font = "16.5px Georgia, serif";
  const remaining = keysRemaining(game);
  const line = game.gateOpen
    ? "Gate open — follow the moonbeam to EXIT!"
    : `Find ${remaining} brass key${remaining === 1 ? "" : "s"}, then the Moon Gate EXIT.`;
  ctx.fillText(line, x + 14, y + 48);
  ctx.fillStyle = "#cbb98d";
  ctx.font = "14px Georgia, serif";
  ctx.fillText("Wisps sting: −1 heart and +10 seconds.", x + 14, y + 70);
}

function drawBottomBar(ctx, game) {
  ctx.fillStyle = "rgba(12,20,16,0.92)";
  roundRect(ctx, 16, 664, 1248, 42, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(214,178,106,0.4)";
  roundRect(ctx, 16, 664, 1248, 42, 10);
  ctx.stroke();
  ctx.fillStyle = "#e6d9b8";
  ctx.font = "16px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(
    "WASD / arrows — walk      Click a corridor — pathfind there      P pause · R restart · M mute · H help",
    36, 691,
  );
  ctx.textAlign = "right";
  ctx.fillStyle = GOLD;
  ctx.font = "700 16px Georgia, serif";
  ctx.fillText(game.gateOpen ? "EXIT OPEN →" : `${keysRemaining(game)} key(s) to the EXIT`, 1244, 691);
  ctx.textAlign = "left";
}

function drawMessageToast(ctx, game) {
  if (!game.message || game.clock > game.messageUntil || game.mode === "title") return;
  ctx.font = "600 19px Georgia, serif";
  const width = Math.min(VIEW.width - 60, ctx.measureText(game.message).width + 44);
  const x = VIEW.x + (VIEW.width - width) / 2;
  const y = VIEW.y + VIEW.height - 58;
  ctx.fillStyle = "rgba(16,24,18,0.88)";
  roundRect(ctx, x, y, width, 42, 21);
  ctx.fill();
  ctx.strokeStyle = "rgba(242,193,78,0.65)";
  roundRect(ctx, x, y, width, 42, 21);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.fillText(game.message, VIEW.x + VIEW.width / 2, y + 28);
  ctx.textAlign = "left";
}

// --- overlays (the maze stays visible around every card) -----------------

function overlayCard(ctx, width, height) {
  const x = VIEW.x + (VIEW.width - width) / 2;
  const y = VIEW.y + (VIEW.height - height) / 2;
  ctx.fillStyle = "rgba(8,14,11,0.45)";
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);
  const card = ctx.createLinearGradient(x, y, x, y + height);
  card.addColorStop(0, "rgba(38,30,20,0.97)");
  card.addColorStop(1, "rgba(24,18,12,0.97)");
  ctx.fillStyle = card;
  roundRect(ctx, x, y, width, height, 18);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, width, height, 18);
  ctx.stroke();
  return { x, y, width, height };
}

function drawTitleOverlay(ctx, game) {
  const card = overlayCard(ctx, 560, 430);
  const cx = card.x + card.width / 2;
  drawCrescent(ctx, cx, card.y + 58, 24, "#ffe9a8");
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "700 52px Georgia, serif";
  ctx.fillText("EMBERWICK", cx, card.y + 128);
  ctx.fillStyle = "#cbb98d";
  ctx.font = "italic 20px Georgia, serif";
  ctx.fillText("the shifting hedge", cx, card.y + 158);
  ctx.fillStyle = INK;
  ctx.font = "19px Georgia, serif";
  const lines = [
    "You are the lantern-keeper. Each court of the hedge",
    "hides brass keys and one Moon Gate EXIT.",
    "Your map fills in as you explore — but wisps patrol",
    "the corridors, and every run is timed and counted.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, card.y + 202 + i * 28));
  drawBrassKey(ctx, cx - 120, card.y + 340, 1.1, 1, game.clock);
  drawGem(ctx, cx, card.y + 340, "#7fe7d2", 1.15);
  drawStar(ctx, cx + 120, card.y + 340, 16, "#3a6fd8");
  ctx.fillStyle = "#10203c";
  roundRect(ctx, cx - 150, card.y + 366, 300, 46, 23);
  ctx.fillStyle = GOLD;
  roundRect(ctx, cx - 150, card.y + 366, 300, 46, 23);
  ctx.fill();
  ctx.fillStyle = "#2a1e08";
  ctx.font = "700 21px Georgia, serif";
  ctx.fillText("▶  ENTER THE HEDGE", cx, card.y + 396);
  ctx.textAlign = "left";
}

function drawPausedOverlay(ctx) {
  const card = overlayCard(ctx, 420, 210);
  const cx = card.x + card.width / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "700 40px Georgia, serif";
  ctx.fillText("PAUSED", cx, card.y + 78);
  ctx.fillStyle = INK;
  ctx.font = "18px Georgia, serif";
  ctx.fillText("The lantern waits. Press P to walk on,", cx, card.y + 122);
  ctx.fillText("R to restart this court.", cx, card.y + 150);
  ctx.textAlign = "left";
}

function drawResultsOverlay(ctx, game) {
  const result = game.lastResult;
  if (!result) return;
  const card = overlayCard(ctx, 520, 470);
  const cx = card.x + card.width / 2;
  drawStar(ctx, cx, card.y + 52, 26, "#e8a812");
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "700 40px Georgia, serif";
  ctx.fillText(`COURT ${result.level} CLEARED!`, cx, card.y + 116);
  ctx.fillStyle = "#cbb98d";
  ctx.font = "italic 17px Georgia, serif";
  ctx.fillText("through the Moon Gate, lantern still lit", cx, card.y + 144);
  const rows = [
    ["Time", `${formatClock(result.seconds)}  (par ${formatClock(result.parSeconds)})`],
    ["Steps counted", String(result.steps)],
    ["Gems gathered", `${result.gems} / ${result.gemsTotal}`],
    ["Brass keys", String(result.keys)],
    ["Hearts left", String(result.hearts)],
    ["Map charted", `${result.mapPercent}%`],
    ["Bonuses", `par +${result.parBonus} · hearts +${result.heartBonus} · map +${result.mapBonus}`],
  ];
  ctx.font = "19px Georgia, serif";
  rows.forEach(([label, value], i) => {
    const y = card.y + 188 + i * 33;
    ctx.textAlign = "left";
    ctx.fillStyle = "#cbb98d";
    ctx.fillText(label, card.x + 56, y);
    ctx.textAlign = "right";
    ctx.fillStyle = INK;
    ctx.font = "700 19px Georgia, serif";
    ctx.fillText(value, card.x + card.width - 56, y);
    ctx.font = "19px Georgia, serif";
  });
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "700 26px Georgia, serif";
  ctx.fillText(`SCORE  ${game.totalScore}`, cx, card.y + 188 + rows.length * 33 + 8);
  ctx.fillStyle = "#2a1e08";
  roundRect(ctx, cx - 170, card.y + card.height - 62, 340, 46, 23);
  ctx.fillStyle = GOLD;
  roundRect(ctx, cx - 170, card.y + card.height - 62, 340, 46, 23);
  ctx.fill();
  ctx.fillStyle = "#2a1e08";
  ctx.font = "700 20px Georgia, serif";
  ctx.fillText(`▶  COURT ${result.level + 1} — DEEPER`, cx, card.y + card.height - 32);
  ctx.textAlign = "left";
}

function drawGameOverOverlay(ctx, game) {
  const card = overlayCard(ctx, 500, 340);
  const cx = card.x + card.width / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = "#ff9d9d";
  ctx.font = "700 42px Georgia, serif";
  ctx.fillText("THE LANTERN DIES", cx, card.y + 84);
  ctx.fillStyle = INK;
  ctx.font = "19px Georgia, serif";
  ctx.fillText(`Court ${game.level} · ${formatClock(runSeconds(game))} · ${game.steps} steps`, cx, card.y + 132);
  ctx.fillText(`Score ${game.totalScore + game.score} · map ${game.fog.percent}% charted`, cx, card.y + 164);
  ctx.fillStyle = "#cbb98d";
  ctx.font = "italic 17px Georgia, serif";
  ctx.fillText("The hedge reshuffles itself for the next keeper.", cx, card.y + 204);
  ctx.fillStyle = GOLD;
  roundRect(ctx, cx - 150, card.y + 244, 300, 46, 23);
  ctx.fill();
  ctx.fillStyle = "#2a1e08";
  ctx.font = "700 20px Georgia, serif";
  ctx.fillText("▶  LIGHT IT AGAIN (R)", cx, card.y + 274);
  ctx.textAlign = "left";
}

function drawHelpOverlay(ctx) {
  const card = overlayCard(ctx, 540, 400);
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  ctx.font = "700 32px Georgia, serif";
  ctx.fillText("HOW TO KEEP THE LANTERN", card.x + 40, card.y + 58);
  ctx.fillStyle = INK;
  ctx.font = "18.5px Georgia, serif";
  const lines = [
    "WASD / arrow keys — walk the corridors",
    "Mouse click — pathfind to that corridor",
    "Brass keys unlock the Moon Gate EXIT",
    "Gems score more in an unbroken combo",
    "Wisps hunt when close: a sting costs",
    "   1 heart and +10 penalty seconds",
    "Beat par time, chart the whole map,",
    "   and keep your hearts for bonuses",
    "P pause · R restart · M mute · H help",
  ];
  lines.forEach((line, i) => ctx.fillText(line, card.x + 40, card.y + 104 + i * 32));
}

// --- small shared shapes --------------------------------------------------

export function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function strokeFrame(ctx, box, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2;
  roundRect(ctx, box.x, box.y, box.width, box.height, 14);
  ctx.stroke();
}

function labelPill(ctx, cx, cy, text, background, foreground) {
  ctx.font = "700 14px Georgia, serif";
  const width = ctx.measureText(text).width + 18;
  ctx.fillStyle = background;
  roundRect(ctx, cx - width / 2, cy - 11, width, 22, 11);
  ctx.fill();
  ctx.strokeStyle = foreground;
  ctx.lineWidth = 1.4;
  roundRect(ctx, cx - width / 2, cy - 11, width, 22, 11);
  ctx.stroke();
  ctx.fillStyle = foreground;
  ctx.textAlign = "center";
  ctx.fillText(text, cx, cy + 5);
  ctx.textAlign = "left";
}
