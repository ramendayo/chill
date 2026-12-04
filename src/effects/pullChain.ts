import type { Effect, PaletteIndex, Point } from "../engine/types";

interface ChainColors {
  /** The two bead shades, alternating down the chain. */
  readonly link: PaletteIndex;
  readonly linkDark: PaletteIndex;
  readonly knob: PaletteIndex;
}

export interface PullChainOptions {
  /** First chain pixel, where it leaves the lamp. */
  readonly top: Point;
  /** Top-left of the knob at rest; the chain runs straight down from `top` to just above it. */
  readonly knob: Point;
  readonly knobSize: { readonly w: number; readonly h: number };
  /** Lit from above while the lamp is on, darker while it is off. */
  readonly colors: { readonly lit: ChainColors; readonly unlit: ChainColors };
  readonly initiallyLit: boolean;
  /** The tug: how many pixels more chain comes out, how fast, and how long it is held. */
  readonly pull: {
    readonly depth: number;
    readonly downSeconds: number;
    readonly holdSeconds: number;
    readonly returnSeconds: number;
  };
  /** After letting go the chain swings sideways and settles. `amplitude` is at the knob, in pixels. */
  readonly swing: { readonly amplitude: number; readonly periodSeconds: number; readonly decaySeconds: number };
}

export interface PullChain extends Effect {
  /** Tugs the chain down and lets it swing back; tugging again mid-swing starts a new tug from where it is. */
  pull(): void;
  setLit(lit: boolean): void;
}

/** The lamp's pull chain: hangs still until tugged, then springs back and swings for a moment. */
export function createPullChain(options: PullChainOptions): PullChain {
  const { top, knob, knobSize, colors, pull, swing } = options;
  const restLength = knob.y - top.y;
  let lit = options.initiallyLit;
  /** Seconds since the last tug; undefined while the chain has never been tugged. */
  let secondsSincePull: number | undefined;
  /** Extension when the last tug began, so a second tug continues from there instead of jumping. */
  let pullStartExtension = 0;
  let extension = 0;
  let sideways = 0;

  const releaseAt = pull.downSeconds + pull.holdSeconds;

  const extensionAt = (seconds: number): number => {
    if (seconds < pull.downSeconds) {
      const eased = 1 - (1 - seconds / pull.downSeconds) ** 2;
      return pullStartExtension + (pull.depth - pullStartExtension) * eased;
    }
    if (seconds < releaseAt) return pull.depth;
    // Squared, so it snaps back fast at first and eases into place, like the spring inside.
    return pull.depth * Math.max(0, 1 - (seconds - releaseAt) / pull.returnSeconds) ** 2;
  };

  const sidewaysAt = (seconds: number): number => {
    if (seconds < releaseAt) return 0;
    const sinceRelease = seconds - releaseAt;
    return (
      swing.amplitude *
      Math.exp(-sinceRelease / swing.decaySeconds) *
      Math.sin((sinceRelease / swing.periodSeconds) * 2 * Math.PI)
    );
  };

  return {
    pull() {
      pullStartExtension = extension;
      secondsSincePull = 0;
    },

    setLit(value) {
      lit = value;
    },

    update(step) {
      if (secondsSincePull === undefined) return;
      secondsSincePull += step;
      extension = extensionAt(secondsSincePull);
      sideways = sidewaysAt(secondsSincePull);
      // Once the swing is below a tenth of a pixel nothing visible moves any more.
      if (secondsSincePull > releaseAt + pull.returnSeconds && secondsSincePull > releaseAt + swing.decaySeconds * 3) {
        secondsSincePull = undefined;
        extension = 0;
        sideways = 0;
      }
    },

    draw(frame) {
      const { link, linkDark, knob: knobColor } = lit ? colors.lit : colors.unlit;
      const length = restLength + Math.round(extension);
      for (let i = 0; i < length; i++) {
        // A pendulum: the top stays at the lamp, the offset grows towards the knob.
        const x = top.x + Math.round((sideways * (i + 1)) / length);
        // Shades counted from the knob end, so the beads travel with the chain when it is
        // pulled out instead of standing still while it lengthens.
        frame.plot(x, top.y + i, (length - i) % 2 === 1 ? link : linkDark);
      }
      const knobX = top.x + Math.round(sideways);
      const knobY = top.y + length;
      for (let dy = 0; dy < knobSize.h; dy++) {
        for (let dx = 0; dx < knobSize.w; dx++) frame.plot(knobX + dx, knobY + dy, knobColor);
      }
      frame.plot(knobX, knobY, link); // highlight on the knob
    },
  };
}
