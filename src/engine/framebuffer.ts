import { TRANSPARENT, type Palette } from "./palette";
import type { PaletteIndex } from "./types";

/** A decoded layer image: packed colours, `TRANSPARENT` where nothing is drawn. */
export interface PixelImage {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint32Array;
}

/**
 * The frame being composed, at the internal resolution.
 *
 * Everything is drawn by writing packed palette colours into one buffer and presenting
 * it with a single `putImageData`. Going through pixels instead of `drawImage`/`fillRect`
 * guarantees there is never any smoothing or partial alpha, and makes per-pixel effects
 * (dithered transitions, clipping to the glass) straightforward.
 */
export class FrameBuffer {
  readonly pixels: Uint32Array;
  private readonly imageData: ImageData;

  constructor(
    readonly width: number,
    readonly height: number,
    readonly palette: Palette,
  ) {
    this.imageData = new ImageData(width, height);
    this.pixels = new Uint32Array(this.imageData.data.buffer);
  }

  clear(index: PaletteIndex): void {
    this.pixels.fill(this.palette.color(index));
  }

  /**
   * Writes one pixel in a palette colour; coordinates outside the buffer are ignored.
   * Effects only ever draw through this, which keeps them inside the palette.
   */
  plot(x: number, y: number, index: PaletteIndex): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
      return;
    }
    this.pixels[y * this.width + x] = this.palette.color(index);
  }

  /**
   * Palette index currently at a pixel, or `undefined` outside the buffer. Lets effects
   * react to what is behind them, e.g. condensation only shows against the sky.
   */
  indexAt(x: number, y: number): PaletteIndex | undefined {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
      return undefined;
    }
    return this.palette.indexOf(this.pixels[y * this.width + x]!);
  }

  /** Copies the opaque pixels of a full-frame image on top of the buffer. */
  drawImage(image: PixelImage): void {
    if (image.width !== this.width || image.height !== this.height) {
      throw new Error(
        `Layer is ${image.width}x${image.height}, expected ${this.width}x${this.height}`,
      );
    }
    const source = image.pixels;
    const target = this.pixels;
    for (let i = 0; i < source.length; i++) {
      const color = source[i]!;
      if (color !== TRANSPARENT) {
        target[i] = color;
      }
    }
  }

  present(context: CanvasRenderingContext2D): void {
    context.putImageData(this.imageData, 0, 0);
  }
}
