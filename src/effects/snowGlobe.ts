import { Random } from "../engine/random";
import type { Effect, PaletteIndex, Point } from "../engine/types";

export interface SnowGlobeOptions {
  /** Centre of the dome's inside. */
  readonly center: Point;
  /** Flakes stay within this distance of the centre (the inside of the glass). */
  readonly radius: number;
  /** Top of the snow inside: flakes that sink to here have settled and are no longer drawn. */
  readonly groundY: number;
  readonly flakeCount: number;
  /** Speed a flake sinks at once the swirl has died down, in pixels per second. */
  readonly sinkSpeed: { readonly min: number; readonly max: number };
  /** How hard a shake throws the flakes about, in pixels per second. */
  readonly shakeSpeed: number;
  /**
   * How quickly the water slows a flake's swirl: the share of its extra speed left after
   * one second. Low enough that the swirl is over in a few seconds, then they drift down.
   */
  readonly dragPerSecond: number;
  readonly colors: readonly [PaletteIndex, ...PaletteIndex[]];
  readonly seed: number;
}

export interface SnowGlobe extends Effect {
  /** Throws every flake up into a swirl, settled or still drifting. */
  shake(): void;
}

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly sinkSpeed: number;
  readonly color: PaletteIndex;
}

/** The snow inside a snow globe: swirls up when shaken, then slowly sinks and settles. */
export function createSnowGlobe(options: SnowGlobeOptions): SnowGlobe {
  const { center, radius, groundY, shakeSpeed, dragPerSecond } = options;
  const random = new Random(options.seed);
  const flakes: Flake[] = Array.from({ length: options.flakeCount }, () => ({
    x: center.x,
    y: groundY,
    vx: 0,
    vy: 0,
    sinkSpeed: random.float(options.sinkSpeed.min, options.sinkSpeed.max),
    color: random.pick(options.colors),
  }));

  /** A random point inside the dome, above the ground. */
  const placeAnywhere = (flake: Flake): void => {
    do {
      flake.x = center.x + random.float(-radius, radius);
      flake.y = center.y + random.float(-radius, radius);
    } while (Math.hypot(flake.x - center.x, flake.y - center.y) > radius || flake.y >= groundY);
  };

  // The scene opens as if the globe had just been shaken and the swirl had died down: the
  // flakes are spread out, already sinking.
  for (const flake of flakes) {
    placeAnywhere(flake);
    flake.vy = flake.sinkSpeed;
  }

  return {
    update(step) {
      const keep = dragPerSecond ** step;
      for (const flake of flakes) {
        if (flake.y >= groundY) continue; // settled
        // The swirl dies away towards a slow, straight sink.
        flake.vx *= keep;
        flake.vy = flake.sinkSpeed + (flake.vy - flake.sinkSpeed) * keep;
        flake.x += flake.vx * step;
        flake.y += flake.vy * step;
        // Still swirling when it reaches the ground: it is kicked back up instead of
        // settling, so a shake keeps the whole globe busy for a moment.
        if (flake.y >= groundY && flake.vy > flake.sinkSpeed * 3) {
          flake.y = groundY - 0.5;
          flake.vy *= -0.5;
        }
        // The glass holds them in: back onto the inside, bouncing softly off it.
        const dx = flake.x - center.x;
        const dy = flake.y - center.y;
        const distance = Math.hypot(dx, dy);
        if (distance > radius) {
          flake.x = center.x + (dx / distance) * radius;
          flake.y = center.y + (dy / distance) * radius;
          const outward = (flake.vx * dx + flake.vy * dy) / distance;
          flake.vx -= (1.5 * outward * dx) / distance;
          flake.vy -= (1.5 * outward * dy) / distance;
        }
      }
    },
    draw(frame) {
      for (const flake of flakes) {
        if (flake.y >= groundY) continue;
        // Rounded, as the centre is the middle of a pixel: rounding down would shift every
        // flake up and left, onto the glass. Kept off the ground, which starts at groundY.
        frame.plot(Math.round(flake.x), Math.min(Math.round(flake.y), groundY - 1), flake.color);
      }
    },
    shake() {
      for (const flake of flakes) {
        // Settled snow lifts off from anywhere along the ground, not from one spot.
        if (flake.y >= groundY) {
          const halfWidth = Math.sqrt(Math.max(0, radius ** 2 - (groundY - center.y) ** 2));
          flake.x = center.x + random.float(-halfWidth, halfWidth);
          flake.y = groundY - 0.5;
        }
        // Upwards, swirling round the centre one way like water in a turned globe.
        const angle = random.float(Math.PI, Math.PI * 2);
        const speed = shakeSpeed * random.float(0.4, 1);
        const swirl = 0.6 * shakeSpeed;
        flake.vx = Math.cos(angle) * speed - ((flake.y - center.y) / radius) * swirl;
        flake.vy = Math.sin(angle) * speed - shakeSpeed * 0.5 + ((flake.x - center.x) / radius) * swirl;
      }
    },
  };
}
