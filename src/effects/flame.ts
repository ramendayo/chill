import { ditherOn } from "../engine/dither";
import type { Effect, PaletteIndex, Point } from "../engine/types";

export interface FlameOptions {
  /** Centre of the flame's base. */
  readonly origin: Point;
  /** Half the width at the base, in pixels. */
  readonly halfWidth: number;
  /** Height of the tallest tongues, in pixels. */
  readonly height: number;
  /** Colours from coolest (outer edge, tips) to hottest (core). */
  readonly colors: readonly [PaletteIndex, ...PaletteIndex[]];
  /**
   * How often the picture changes. Fire in pixel art reads best a little choppy; smooth
   * 60 fps motion looks like a video filter rather than drawn frames.
   */
  readonly framesPerSecond: number;
  /** Pixels per second the flicker pattern climbs, which is what makes tongues lick upwards. */
  readonly riseSpeed: number;
  readonly seed: number;
}

export interface Flame extends Effect {
  /**
   * How big the fire burns, relative to `height` and `halfWidth`: 0 is as created, 1 is
   * the fire freshly fed, about half again as tall. Read every frame, so changing it
   * gradually makes the flame grow and settle smoothly.
   */
  setIntensity(intensity: number): void;
}

/**
 * A fire drawn as a field of heat: hottest at the base centre, cooling with height and
 * towards the sides. Noise scrolling upwards eats into the field, so tongues split off and
 * lick upwards; the heat then picks a colour, stepping through `colors` with dithering.
 */
export function createFlame(options: FlameOptions): Flame {
  const { origin, colors, framesPerSecond, riseSpeed, seed } = options;
  let elapsedSeconds = 0;
  let intensity = 0;

  /** Colour boundaries spread evenly over heat 0.1..1; the first colour shows below 0.1. */
  const steps = colors.length;
  const colorFor = (x: number, y: number, heat: number): PaletteIndex => {
    let color = colors[0];
    for (let i = 1; i < steps; i++) {
      const threshold = 0.1 + (0.9 * i) / steps;
      // A dithered band of 0.12 around each boundary instead of a hard contour line.
      if (ditherOn(x, y, Math.min(1, Math.max(0, (heat - threshold) / 0.12 + 0.5)))) color = colors[i]!;
    }
    return color;
  };

  return {
    update(step) {
      elapsedSeconds += step;
    },

    setIntensity(value) {
      intensity = Math.max(0, value);
    },

    draw(frame) {
      // Grows mostly upwards: a fed fire gets taller far more than it gets wider.
      const height = options.height * (1 + 0.5 * intensity);
      const halfWidth = options.halfWidth * (1 + 0.2 * intensity);
      const time = Math.floor(elapsedSeconds * framesPerSecond) / framesPerSecond;
      const climb = time * riseSpeed;
      // The whole flame leans a little, slowly, as if in a light breeze.
      const lean = Math.sin(time * 0.9) * 0.12 + Math.sin(time * 2.3) * 0.05;

      const reach = Math.ceil(height * 1.2);
      for (let up = 0; up < reach; up++) {
        const centre = origin.x + lean * up;
        const y = origin.y - up;
        for (let x = Math.floor(centre - halfWidth); x <= Math.ceil(centre + halfWidth); x++) {
          const across = Math.abs(x - centre) / halfWidth;
          if (across >= 1) continue;
          // Each column reaches its own height, which changes over time: neighbouring
          // columns rising and falling apart are what make separate pointed tongues.
          // Columns near the middle reach highest, so the whole stays a flame shape.
          const tongue = 0.5 + 0.7 * valueNoise(x * 0.45, time * 2.5, seed + 1);
          const columnHeight = height * tongue * (1 - across * across);
          const p = up / columnHeight;
          if (p >= 1) continue;
          // Noise bites deeper higher up, so the base stays solid and the top breaks apart.
          const bite = valueNoise(x * 0.5, (y + climb) * 0.25, seed) * p * 0.8;
          // Hottest at the base centre; the sides are cooler even at the bottom.
          const heat = (1 - p) * (1 - across * 0.6) - bite;
          if (heat <= 0.04) continue;
          frame.plot(x, y, colorFor(x, y, heat));
        }
      }
    },
  };
}

/** Smooth 2D value noise in 0..1: random values on a grid, blended with a smoothstep. */
function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  const fy = smooth(y - y0);
  const top = lerp(hash(x0, y0, seed), hash(x0 + 1, y0, seed), fx);
  const bottom = lerp(hash(x0, y0 + 1, seed), hash(x0 + 1, y0 + 1, seed), fx);
  return lerp(top, bottom, fy);
}

/** Repeatable pseudo-random value in 0..1 for a grid point. */
function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
