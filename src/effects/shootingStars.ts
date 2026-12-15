import { Random } from "../engine/random";
import type { Effect, PaletteIndex, Rect } from "../engine/types";
import type { Range } from "./risingParticles";

export interface ShootingStarsOptions {
  /** Where a shooting star may start; its path runs on from there, down and to one side. */
  readonly startArea: Rect;
  /** Like the twinkling stars, only drawn over these, so trees and the moon hide them. */
  readonly skyColors: ReadonlySet<PaletteIndex>;
  /** From the head back along the tail, each covering an equal share of `tailLength`. */
  readonly colors: readonly [PaletteIndex, ...PaletteIndex[]];
  /** Pixels per second along the path. */
  readonly speed: Range;
  /** How far the head travels before it burns out, in pixels. */
  readonly distance: Range;
  readonly tailLength: number;
  /** Below the horizontal; left or right is a coin toss. */
  readonly angleDegrees: Range;
  /**
   * Quiet time between two of them. Random (exponential above `min`) so they come
   * unannounced, sometimes close together and sometimes not for a long while, while
   * `min` keeps them from ever feeling like a firework.
   */
  readonly gapSeconds: { readonly min: number; readonly mean: number };
  readonly seed: number;
}

interface ShootingStar {
  readonly startX: number;
  readonly startY: number;
  readonly stepX: number;
  readonly stepY: number;
  readonly distance: number;
  readonly speed: number;
  /** How far the head would be by now if it had not burnt out; the tail trails behind it. */
  travelled: number;
}

/** Now and then a shooting star streaks across the sky and burns out, one at a time. */
export function createShootingStars(options: ShootingStarsOptions): Effect {
  const { startArea, skyColors, colors, tailLength } = options;
  const random = new Random(options.seed);
  let current: ShootingStar | undefined;

  const drawGap = (): number =>
    options.gapSeconds.min + -Math.log(1 - random.next()) * (options.gapSeconds.mean - options.gapSeconds.min);
  let secondsUntilNext = drawGap();

  const launch = (): ShootingStar => {
    const angle = (random.float(options.angleDegrees.min, options.angleDegrees.max) * Math.PI) / 180;
    const direction = random.next() < 0.5 ? -1 : 1;
    const distance = random.float(options.distance.min, options.distance.max);
    const stepX = Math.cos(angle) * direction;
    const stepY = Math.sin(angle);
    // Start far enough from the side it heads for that the whole path stays in the area's width.
    const run = Math.abs(stepX) * distance;
    const startX =
      direction > 0
        ? random.float(startArea.x, Math.max(startArea.x, startArea.x + startArea.w - run))
        : random.float(Math.min(startArea.x + run, startArea.x + startArea.w), startArea.x + startArea.w);
    return {
      startX,
      startY: random.float(startArea.y, startArea.y + startArea.h),
      stepX,
      stepY,
      distance,
      speed: random.float(options.speed.min, options.speed.max),
      travelled: 0,
    };
  };

  return {
    update(step) {
      if (current) {
        current.travelled += current.speed * step;
        // Gone once the end of the tail has caught up with where the head burnt out.
        if (current.travelled - tailLength >= current.distance) current = undefined;
        return;
      }
      secondsUntilNext -= step;
      if (secondsUntilNext <= 0) {
        current = launch();
        secondsUntilNext = drawGap();
      }
    },
    draw(frame) {
      if (!current) return;
      const { startX, startY, stepX, stepY, distance, travelled } = current;
      const head = Math.min(travelled, distance);
      const tailEnd = Math.max(0, travelled - tailLength);
      // Head first: a pixel drawn once is no longer sky, so the brighter colour keeps it.
      // After burnout the head stays put while the colours keep sliding back from where it
      // would be, so the bright end goes first and the faint tail lingers a moment.
      for (let along = head; along >= tailEnd; along -= 1) {
        const x = Math.round(startX + stepX * along);
        const y = Math.round(startY + stepY * along);
        const background = frame.indexAt(x, y);
        if (background === undefined || !skyColors.has(background)) continue;
        const share = (travelled - along) / tailLength;
        const color = colors[Math.min(colors.length - 1, Math.floor(share * colors.length))] ?? colors[0];
        frame.plot(x, y, color);
      }
    },
  };
}
