// input.js — keyboard and mouse for Emberwick.
// WASD / arrow keys walk the keeper directly; a mouse click on a
// corridor orders a pathfound walk there. P pauses, R restarts the
// court, M mutes, Enter/Space confirms, H toggles the help card.

const KEY_DIRECTIONS = {
  arrowup: { dx: 0, dy: -1 }, w: { dx: 0, dy: -1 },
  arrowdown: { dx: 0, dy: 1 }, s: { dx: 0, dy: 1 },
  arrowleft: { dx: -1, dy: 0 }, a: { dx: -1, dy: 0 },
  arrowright: { dx: 1, dy: 0 }, d: { dx: 1, dy: 0 },
};

export function createInput(canvas, handlers) {
  const input = {
    held: new Set(),
    mouseCell: null,
    mousePixel: null,
    helpVisible: false,
  };

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (KEY_DIRECTIONS[key]) {
      input.held.add(key);
      event.preventDefault();
      handlers.onFirstGesture();
      return;
    }
    if (key === "p" || key === "escape") handlers.onPauseToggle();
    else if (key === "r") handlers.onRestart();
    else if (key === "m") handlers.onMuteToggle();
    else if (key === "h") input.helpVisible = !input.helpVisible;
    else if (key === "enter" || key === " ") {
      event.preventDefault();
      handlers.onConfirm();
    }
  });

  window.addEventListener("keyup", (event) => {
    input.held.delete(event.key.toLowerCase());
  });

  window.addEventListener("blur", () => input.held.clear());

  canvas.addEventListener("pointermove", (event) => {
    input.mousePixel = canvasPixel(canvas, event);
    input.mouseCell = handlers.pixelToCell(input.mousePixel.x, input.mousePixel.y);
  });

  canvas.addEventListener("pointerdown", (event) => {
    handlers.onFirstGesture();
    const pixel = canvasPixel(canvas, event);
    input.mousePixel = pixel;
    const cell = handlers.pixelToCell(pixel.x, pixel.y);
    input.mouseCell = cell;
    handlers.onCanvasClick(pixel, cell);
  });

  return input;
}

function canvasPixel(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

// The most recent held direction wins, so quick cornering feels sharp.
export function heldDirection(input) {
  let direction = null;
  for (const key of input.held) direction = KEY_DIRECTIONS[key];
  if (!direction) return null;
  // Allow gentle diagonals when two perpendicular keys are held.
  let dx = 0;
  let dy = 0;
  for (const key of input.held) {
    dx += KEY_DIRECTIONS[key].dx;
    dy += KEY_DIRECTIONS[key].dy;
  }
  if (dx === 0 && dy === 0) return direction;
  return { dx, dy };
}
