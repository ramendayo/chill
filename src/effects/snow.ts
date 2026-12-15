import type { FrameBuffer } from "../engine/framebuffer";
import { Random, wrap } from "../engine/random";
import type { Effect, PaletteIndex, Rect } from "../engine/types";

/** Flakes of one depth: far ones small and slow, near ones bigger and quicker. */
export interface SnowLayer {
  readonly count: number;
  /** Pixels per second, picked per flake between these. */
  readonly fallSpeed: { readonly min: number; readonly max: number };
  /** 1 draws a single pixel; 2 a 2×2 flake. */
  readonly size: 1 | 2;
  readonly color: PaletteIndex;
}

/**
 * Snow building up along the bottom of the area, fed by the flakes that land there. Only
 * the bottom, as through a window: the snow piles up on the sill outside.
 */
export interface SnowPile {
  /** Height already there when the scene is shown, in pixels; each column varies a little. */
  readonly initialHeight: number;
  /** Highest it grows. */
  readonly maxHeight: number;
  /** Height one landed flake adds where it lands; its neighbours get half of it. */
  readonly grain: number;
  readonly colors: { readonly surface: PaletteIndex; readonly body: PaletteIndex };
}

export interface SnowOptions {
  /** Flakes are drawn only inside this rect and wrap around its sides. */
  readonly area: Rect;
  readonly layers: readonly SnowLayer[];
  /**
   * Side-to-side drift of each flake: up to `amplitude` pixels either way, one swing every
   * `periodSeconds` (picked per flake). What tells snow apart from rain at a glance.
   */
  readonly sway: {
    readonly amplitude: { readonly min: number; readonly max: number };
    readonly periodSeconds: { readonly min: number; readonly max: number };
  };
  /** Horizontal pixels moved per pixel fallen, as a light wind (negative = to the left). */
  readonly drift: number;
  /** Omit to let flakes fall out of the bottom without building up. */
  readonly pile?: SnowPile;
  readonly seed: number;
}

interface Flake {
  /** Position relative to the area; `x` is the centre of its sway. */
  x: number;
  y: number;
  readonly fallSpeed: number;
  readonly swayAmplitude: number;
  /** Radians per second. */
  readonly swaySpeed: number;
  readonly swayPhase: number;
  readonly size: 1 | 2;
  readonly color: PaletteIndex;
}

/** Slowly falling, swaying snowflakes, as seen through a window, piling up at the bottom. */
export function createSnow(options: SnowOptions): Effect {
  const { area, sway, drift, pile } = options;
  const random = new Random(options.seed);

  const flakes: Flake[] = options.layers.flatMap((layer) =>
    Array.from({ length: layer.count }, () => ({
      x: random.float(0, area.w),
      // Spread over the whole height at first, so the scene opens mid-snowfall.
      y: random.float(0, area.h),
      fallSpeed: random.float(layer.fallSpeed.min, layer.fallSpeed.max),
      swayAmplitude: random.float(sway.amplitude.min, sway.amplitude.max),
      swaySpeed: (Math.PI * 2) / random.float(sway.periodSeconds.min, sway.periodSeconds.max),
      swayPhase: random.float(0, Math.PI * 2),
      size: layer.size,
      color: layer.color,
    })),
  );

  // Pile height per column of the area. Two slow waves make it uneven from the start, the
  // way a real sill is never filled flat.
  const heights = new Float64Array(area.w);
  if (pile) {
    const phase = random.float(0, Math.PI * 2);
    for (let column = 0; column < area.w; column++) {
      const unevenness = 0.75 + 0.15 * Math.sin(column * 0.09 + phase) + 0.1 * Math.sin(column * 0.31);
      heights[column] = pile.initialHeight * unevenness;
    }
  }

  const addSnow = (column: number, amount: number): void => {
    if (!pile || column < 0 || column >= area.w) return;
    heights[column] = Math.min(pile.maxHeight, heights[column]! + amount);
  };

  /** Lets a column that has grown well above a neighbour slide into it, so no spikes form. */
  const settle = (column: number): void => {
    for (const neighbour of [column - 1, column + 1]) {
      if (neighbour < 0 || neighbour >= area.w) continue;
      const difference = heights[column]! - heights[neighbour]!;
      if (difference > 1.5) {
        heights[column]! -= difference / 4;
        heights[neighbour]! += difference / 4;
      }
    }
  };

  let elapsedSeconds = 0;
  const swayOffset = (flake: Flake): number =>
    flake.swayAmplitude * Math.sin(elapsedSeconds * flake.swaySpeed + flake.swayPhase);

  return {
    update(step) {
      elapsedSeconds += step;
      for (const flake of flakes) {
        const fallen = flake.fallSpeed * step;
        flake.y += fallen;
        flake.x = wrap(flake.x + fallen * drift, area.w);
        const column = Math.floor(wrap(flake.x + swayOffset(flake), area.w));
        const floor = area.h - (pile ? heights[column]! : 0);
        if (flake.y + flake.size < floor) continue;
        if (pile) {
          addSnow(column, pile.grain);
          addSnow(column - 1, pile.grain / 2);
          addSnow(column + 1, pile.grain / 2);
          settle(column);
        }
        // Back in at the top at a new place, a little above the edge so arrivals stagger.
        flake.y = -random.float(0, 6);
        flake.x = random.float(0, area.w);
      }
    },
    draw(frame) {
      for (const flake of flakes) {
        const x = Math.floor(wrap(flake.x + swayOffset(flake), area.w));
        const y = Math.floor(flake.y);
        for (let dy = 0; dy < flake.size; dy++) {
          for (let dx = 0; dx < flake.size; dx++) {
            plotClipped(frame, area.x + wrap(x + dx, area.w), area.y + y + dy, flake.color);
          }
        }
      }
      if (pile) drawPile(frame, area, heights, pile);
    },
  };
}

function plotClipped(frame: FrameBuffer, x: number, y: number, color: PaletteIndex): void {
  if (y < 0) return; // flakes waiting above the area
  frame.plot(x, y, color);
}

function drawPile(frame: FrameBuffer, area: Rect, heights: Float64Array, pile: SnowPile): void {
  const bottom = area.y + area.h;
  for (let column = 0; column < area.w; column++) {
    const height = Math.round(heights[column]!);
    for (let k = 0; k < height; k++) {
      // Lit along its top, in the shade of its own body below.
      frame.plot(area.x + column, bottom - 1 - k, k === height - 1 ? pile.colors.surface : pile.colors.body);
    }
  }
}
