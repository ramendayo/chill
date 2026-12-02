import { createPixelDisplay } from "./engine/display";

const INTERNAL_WIDTH = 320;
const INTERNAL_HEIGHT = 180;

const canvas = document.querySelector<HTMLCanvasElement>("#screen");
if (!canvas) {
  throw new Error("#screen canvas not found");
}
const context = canvas.getContext("2d");
if (!context) {
  throw new Error("Canvas 2D context is not available");
}

createPixelDisplay(canvas, INTERNAL_WIDTH, INTERNAL_HEIGHT);

// Temporary test pattern until scene rendering lands: a 1px checkerboard makes any
// blurring or uneven pixel sizes obvious at every scale.
for (let y = 0; y < INTERNAL_HEIGHT; y++) {
  for (let x = 0; x < INTERNAL_WIDTH; x++) {
    context.fillStyle = (x + y) % 2 === 0 ? "#252f42" : "#9aa5b5";
    context.fillRect(x, y, 1, 1);
  }
}
