import type { Effect } from "../../engine/types";

export interface StokingOptions {
  /** How much one log raises the fire's heat (0..1, capped at 1). */
  readonly heatPerLog: number;
  /** Time constant of the fire settling back: after this long a third of the extra heat is left. */
  readonly settleSeconds: number;
  /**
   * Called whenever the heat has changed noticeably, with the new heat 0..1 (0 = burning
   * as usual). The scene passes it on to everything that reacts to the fire.
   */
  apply(heat: number): void;
}

export interface Stoking extends Effect {
  /** A log goes on the fire. */
  stoke(): void;
}

/** Smallest change worth passing on; below this nobody could see or hear the difference. */
const APPLY_THRESHOLD = 0.005;

/**
 * How fed the fire is. Kept in the scene rather than in the engine or in the flame: the
 * flame, the sparks, the smoke and several sounds all follow the same value, and only this
 * scene knows they belong together. It is an Effect only to be stepped with the scene; it
 * draws nothing.
 */
export function createStoking(options: StokingOptions): Stoking {
  const { heatPerLog, settleSeconds, apply } = options;
  let heat = 0;
  let applied = 0;

  const applyIfChanged = (): void => {
    if (Math.abs(heat - applied) < APPLY_THRESHOLD && !(heat === 0 && applied !== 0)) return;
    applied = heat;
    apply(heat);
  };

  return {
    update(step) {
      if (heat === 0) return;
      heat *= Math.exp(-step / settleSeconds);
      if (heat < APPLY_THRESHOLD) heat = 0;
      applyIfChanged();
    },
    draw() {},
    stoke() {
      heat = Math.min(1, heat + heatPerLog);
      applyIfChanged();
    },
  };
}
