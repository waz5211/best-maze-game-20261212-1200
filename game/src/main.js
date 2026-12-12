// main.js — boots Emberwick, runs the frame loop, routes input into
// the rules, and turns game events into lantern chimes.
// Screenshot staging: ?shot=cover|title|deep|win&seed=<n> builds an
// honest mid-run state deterministically; normal play ignores it.

import { createGame, startLevel, updateGame, orderMoveTo, stageScreenshot } from "./game-state.js";
import { drawGame, pixelToMazeCell } from "./renderer.js";
import { createInput, heldDirection } from "./input.js";
import {
  createLanternAudio, unlockAudio, toggleMute, playStepTick, playWallBump,
  playGemChime, playKeyFanfare, playGateUnlocked, playWispSting,
  playLevelClear, playGameOver, playUiClick,
} from "./audio.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get("seed") || "", 10) || 20261212;
const shotName = params.get("shot");

const game = createGame(seed);
const audio = createLanternAudio();
if (shotName) stageScreenshot(game, shotName);

let bumpCooldownUntil = 0;

function confirmAction() {
  unlockAudio(audio);
  if (game.mode === "title") {
    game.mode = "playing";
    playUiClick(audio);
  } else if (game.mode === "level-clear") {
    startLevel(game, game.level + 1);
    game.mode = "playing";
    playUiClick(audio);
  } else if (game.mode === "game-over") {
    restartRun();
  } else if (game.mode === "paused") {
    game.mode = "playing";
  }
}

function restartRun() {
  const fresh = createGame(game.seed + Math.floor(game.clock) + 1);
  Object.assign(game, fresh);
  game.mode = "playing";
  playUiClick(audio);
}

function restartCourt() {
  if (game.mode === "game-over" || game.mode === "title") {
    restartRun();
    return;
  }
  game.totalScore = Math.max(0, game.totalScore);
  startLevel(game, game.level);
  game.mode = "playing";
  playUiClick(audio);
}

const input = createInput(canvas, {
  pixelToCell: (x, y) => pixelToMazeCell(game, x, y),
  onFirstGesture: () => unlockAudio(audio),
  onPauseToggle: () => {
    if (game.mode === "playing") game.mode = "paused";
    else if (game.mode === "paused") game.mode = "playing";
  },
  onRestart: restartCourt,
  onMuteToggle: () => toggleMute(audio),
  onConfirm: confirmAction,
  onCanvasClick: (pixel, cell) => {
    if (game.mode !== "playing") {
      confirmAction();
      return;
    }
    if (cell && orderMoveTo(game, cell)) playUiClick(audio);
  },
});

function drainEvents() {
  for (const event of game.events) {
    if (event.type === "step") playStepTick(audio, event.alternate);
    else if (event.type === "bump") {
      if (game.clock > bumpCooldownUntil) {
        playWallBump(audio);
        bumpCooldownUntil = game.clock + 0.35;
      }
    } else if (event.type === "gem") playGemChime(audio, event.combo);
    else if (event.type === "key") playKeyFanfare(audio);
    else if (event.type === "gate-open") playGateUnlocked(audio);
    else if (event.type === "sting") playWispSting(audio);
    else if (event.type === "level-clear") playLevelClear(audio);
    else if (event.type === "game-over") playGameOver(audio);
    else if (event.type === "locked") playWallBump(audio);
  }
  game.events = [];
}

let previousTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - previousTimestamp) / 1000);
  previousTimestamp = timestamp;
  // In screenshot staging the scene is frozen at its staged moment so
  // headless renders are identical every time.
  if (!shotName) {
    updateGame(game, game.mode === "playing" ? heldDirection(input) : null, dt);
    drainEvents();
  } else {
    game.clock += dt * 0.25;
  }
  drawGame(ctx, game, input);
  window.requestAnimationFrame(frame);
}

drawGame(ctx, game, input);
window.requestAnimationFrame(frame);
