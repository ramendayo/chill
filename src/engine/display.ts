/**
 * Shows a fixed-resolution canvas at the largest integer scale that fits the window.
 *
 * The canvas backing store stays at the internal resolution; only its CSS size changes.
 * The scale is computed in *device* pixels so that every internal pixel maps to an
 * exact N×N block of physical pixels, even on displays with a fractional devicePixelRatio.
 */
export interface PixelDisplay {
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  /** Device pixels per internal pixel (always an integer ≥ 1). */
  readonly scale: number;
  /** Colour used for the margins around the canvas. */
  setBackground(cssColor: string): void;
  dispose(): void;
}

export function createPixelDisplay(canvas: HTMLCanvasElement, width: number, height: number): PixelDisplay {
  canvas.width = width;
  canvas.height = height;

  let scale = 1;

  const fit = (): void => {
    const devicePixelRatio = window.devicePixelRatio || 1;
    const availableWidth = window.innerWidth * devicePixelRatio;
    const availableHeight = window.innerHeight * devicePixelRatio;
    scale = Math.max(1, Math.floor(Math.min(availableWidth / width, availableHeight / height)));
    canvas.style.width = `${(width * scale) / devicePixelRatio}px`;
    canvas.style.height = `${(height * scale) / devicePixelRatio}px`;
  };

  fit();
  // Browser zoom changes devicePixelRatio and also fires "resize", so one listener covers both.
  window.addEventListener("resize", fit);

  return {
    canvas,
    width,
    height,
    get scale() {
      return scale;
    },
    setBackground(cssColor) {
      document.documentElement.style.backgroundColor = cssColor;
    },
    dispose() {
      window.removeEventListener("resize", fit);
    },
  };
}
