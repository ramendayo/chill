import type { Point } from "./types";

export interface PointerHandlers {
  /** Pointer moved; `null` when it is outside the canvas. */
  onMove(point: Point | null): void;
  onPress(point: Point): void;
  /**
   * Pointer released; `null` when it is outside the canvas, so that a press which started
   * on the canvas always ends. Starting audio is only allowed from certain events,
   * and on touch screens some browsers accept the release but not the press.
   */
  onRelease(point: Point | null): void;
}

/**
 * Converts a client (CSS pixel) position to an internal pixel, or `null` outside the canvas.
 *
 * Uses the canvas's on-screen rectangle, so it stays correct for any scale, margin or
 * page zoom without having to know how the display was fitted.
 */
export function toInternalPoint(
  clientX: number,
  clientY: number,
  canvas: HTMLCanvasElement,
): Point | null {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) {
    return null;
  }
  const x = Math.floor(((clientX - bounds.left) / bounds.width) * canvas.width);
  const y = Math.floor(((clientY - bounds.top) / bounds.height) * canvas.height);
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) {
    return null;
  }
  return { x, y };
}

/** Listens for pointer events on the canvas and reports them in internal pixels. */
export function attachPointerInput(canvas: HTMLCanvasElement, handlers: PointerHandlers): () => void {
  const move = (event: PointerEvent): void => {
    handlers.onMove(toInternalPoint(event.clientX, event.clientY, canvas));
  };
  const leave = (): void => {
    handlers.onMove(null);
  };
  // pointerdown (rather than click) reacts immediately and also covers touch and pen.
  const press = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    const point = toInternalPoint(event.clientX, event.clientY, canvas);
    if (point) {
      handlers.onPress(point);
    }
  };

  const release = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    handlers.onRelease(toInternalPoint(event.clientX, event.clientY, canvas));
  };

  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointerdown", press);
  // On the window: the canvas is not told when a mouse pressed on it is released elsewhere.
  window.addEventListener("pointerup", release);
  return () => {
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerleave", leave);
    canvas.removeEventListener("pointerdown", press);
    window.removeEventListener("pointerup", release);
  };
}
