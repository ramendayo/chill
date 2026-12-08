import { ditherOn } from "../engine/dither";
import { Random } from "../engine/random";
import type { Effect, PaletteIndex, Point } from "../engine/types";

export interface Range {
  readonly min: number;
  readonly max: number;
}

export interface RisingParticlesOptions {
  /** Where particles appear; each starts up to `spread` pixels to either side. */
  readonly origin: Point;
  readonly spread: number;
  /** New particles per second, on average. */
  readonly perSecond: number;
  readonly lifeSeconds: Range;
  /** Pixels per second upwards. */
  readonly riseSpeed: Range;
  /** Constant sideways drift in pixels per second (a breeze); negative is left. */
  readonly drift: number;
  /** Side-to-side wandering on top of the drift. */
  readonly wander: { readonly amplitude: number; readonly cyclesPerSecond: number };
  /** Edge length of the square each particle is drawn as. */
  readonly size: number;
  /** Colour by age (0 at birth, 1 at death): the first entry whose `belowAge` is above it. */
  readonly colors: readonly { readonly belowAge: number; readonly color: PaletteIndex }[];
  /** Thin out with age, as a dithered share of pixels (for smoke rather than sparks). */
  readonly fadeOut: boolean;
  readonly seed: number;
}

interface Particle {
  x: number;
  y: number;
  age: number;
  readonly life: number;
  readonly rise: number;
  readonly wanderPhase: number;
}

export interface RisingParticles extends Effect {
  /** Multiplies `perSecond` from now on (1 = as created). */
  setRateScale(scale: number): void;
  /** Releases `count` extra particles at once, e.g. a shower of sparks. */
  burst(count: number): void;
}

/**
 * Small things that rise and die out: sparks from a fire, or wisps of its smoke. Both are
 * the same motion with different speeds, lifetimes and colours.
 */
export function createRisingParticles(options: RisingParticlesOptions): RisingParticles {
  const { origin, spread, perSecond, lifeSeconds, riseSpeed, drift, wander, size, colors, fadeOut } = options;
  const random = new Random(options.seed);
  const particles: Particle[] = [];
  /** Fractional particles carried between steps, so low rates still spawn at the right pace. */
  let owed = 0;
  let rateScale = 1;

  const spawn = (): void => {
    particles.push({
      x: origin.x + random.float(-spread, spread),
      y: origin.y,
      age: 0,
      life: random.float(lifeSeconds.min, lifeSeconds.max),
      rise: random.float(riseSpeed.min, riseSpeed.max),
      wanderPhase: random.float(0, Math.PI * 2),
    });
  };

  const update = (step: number): void => {
    for (const particle of particles) {
      particle.age += step;
      particle.y -= particle.rise * step;
      const swing = Math.cos(particle.wanderPhase + particle.age * wander.cyclesPerSecond * Math.PI * 2);
      particle.x += (drift + swing * wander.amplitude * wander.cyclesPerSecond * Math.PI * 2) * step;
    }
    // Remove the dead in place; order does not matter for drawing single colours.
    for (let i = particles.length - 1; i >= 0; i--) {
      if (particles[i]!.age >= particles[i]!.life) particles.splice(i, 1);
    }
    owed += perSecond * rateScale * step;
    while (owed >= 1) {
      spawn();
      owed -= 1;
    }
  };

  // Run for one longest lifetime first, so the scene opens with particles already in the air.
  for (let t = 0; t < lifeSeconds.max; t += 1 / 30) update(1 / 30);

  return {
    update,
    setRateScale(scale) {
      rateScale = Math.max(0, scale);
    },
    burst(count) {
      for (let i = 0; i < count; i++) spawn();
    },
    draw(frame) {
      for (const particle of particles) {
        const age = particle.age / particle.life;
        const color = colors.find((entry) => age < entry.belowAge)?.color;
        if (color === undefined) continue;
        const left = Math.round(particle.x);
        const top = Math.round(particle.y);
        for (let dy = 0; dy < size; dy++) {
          for (let dx = 0; dx < size; dx++) {
            const x = left + dx;
            const y = top + dy;
            if (fadeOut && !ditherOn(x, y, 1 - age)) continue;
            frame.plot(x, y, color);
          }
        }
      }
    },
  };
}
