import type { Effect } from "../../engine/types";

export interface StokingOptions {
  /** How much one log raises the fire's heat (0..1, capped at 1). */
  readonly heatPerLog: number;
  /** Time constant of the fire settling back: after this long a third of the extra heat is left. */
  readonly settleSeconds: number;
  /** How much a poke makes the fire flare up for a moment, on top of its heat. */
  readonly flarePerPoke: number;
  /** Time constant of a flare dying down; much shorter than `settleSeconds`. */
  readonly flareSeconds: number;
  /**
   * Called whenever the fire's intensity has changed noticeably, with the new value
   * (0 = burning as usual, 1 = fully fed, a little more while it flares). The scene passes
   * it on to everything that reacts to the fire.
   */
  apply(intensity: number): void;
}

export interface Stoking extends Effect {
  /** A log goes on the fire: it burns bigger for the next half minute or so. */
  stoke(): void;
  /** The fire is poked: it flares up for a moment, but is no more fed than before. */
  poke(): void;
}

/** Smallest change worth passing on; below this nobody could see or hear the difference. */
const APPLY_THRESHOLD = 0.005;

/**
 * How fed the fire is, and how much it is flaring. Kept in the scene rather than in the
 * engine or in the flame: the flame, the sparks, the smoke and several sounds all follow the
 * same value, and only this scene knows they belong together. It is an Effect only to be
 * stepped with the scene; it draws nothing.
 *
 * Heat (from logs) and flare (from pokes) are kept apart because they fade at very
 * different speeds; everything else only sees their sum.
 */
export function createStoking(options: StokingOptions): Stoking {
  const { heatPerLog, settleSeconds, flarePerPoke, flareSeconds, apply } = options;
  let heat = 0;
  let flare = 0;
  let applied = 0;

  const applyIfChanged = (): void => {
    const intensity = heat + flare;
    if (Math.abs(intensity - applied) < APPLY_THRESHOLD && !(intensity === 0 && applied !== 0)) return;
    applied = intensity;
    apply(intensity);
  };

  /** Exponential fade, snapping to 0 once too small to matter so updates can stop. */
  const fade = (value: number, step: number, seconds: number): number => {
    const next = value * Math.exp(-step / seconds);
    return next < APPLY_THRESHOLD ? 0 : next;
  };

  return {
    update(step) {
      if (heat === 0 && flare === 0) return;
      heat = fade(heat, step, settleSeconds);
      flare = fade(flare, step, flareSeconds);
      applyIfChanged();
    },
    draw() {},
    stoke() {
      heat = Math.min(1, heat + heatPerLog);
      applyIfChanged();
    },
    poke() {
      // Poking again while it still flares does not stack up: a fire only flares so much.
      flare = Math.max(flare, flarePerPoke);
      applyIfChanged();
    },
  };
}
