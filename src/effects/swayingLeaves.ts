import type { Effect, PaletteIndex, Point } from "../engine/types";

export interface Leaf {
  /** Which way the leaf curls and where its highlights sit: -1 left, 1 right, 0 straight up. */
  readonly side: -1 | 0 | 1;
  /** Height in pixels. */
  readonly length: number;
  /** Horizontal offset of the tip at rest. */
  readonly lean: number;
}

export interface SwayingLeavesOptions {
  /** Base of the leaves (top of the pot). Leaves grow upwards from here. */
  readonly origin: Point;
  readonly leaves: readonly Leaf[];
  readonly periodSeconds: number;
  /** How far the tips move sideways at the extremes of the sway. */
  readonly swayAmplitude: number;
  /** How far the tips curl towards their side. */
  readonly curl: number;
  readonly colors: {
    readonly leaf: PaletteIndex;
    /** Lighter pixels along the outer, sunlit part of each leaf. */
    readonly highlight: PaletteIndex;
  };
  /** Every `highlightSpacing`-th pixel up a leaf gets a highlight beside it. */
  readonly highlightSpacing: number;
}

/** Long thin leaves that sway gently, bending more towards the tip. */
export function createSwayingLeaves(options: SwayingLeavesOptions): Effect {
  const { origin, leaves, periodSeconds, swayAmplitude, curl, colors, highlightSpacing } = options;
  let elapsedSeconds = 0;

  return {
    update(step) {
      elapsedSeconds += step;
    },

    draw(frame) {
      const sway = Math.sin((elapsedSeconds / periodSeconds) * 2 * Math.PI);
      for (const { side, length, lean } of leaves) {
        for (let i = 0; i < length; i++) {
          const t = i / length;
          // Lean grows linearly with height, sway and curl with its square: the base
          // stays put while the tip does most of the moving.
          const x = origin.x + Math.trunc(lean * t + sway * swayAmplitude * t * t + side * curl * t * t);
          const y = origin.y - i;
          frame.plot(x, y, colors.leaf);
          if (i % highlightSpacing === 0 && i > 0 && i < length - 2) {
            // Highlights only on the outer part of the leaf; near the base it stays dark.
            frame.plot(x + (side === 0 ? 1 : side), y, t > 0.3 ? colors.highlight : colors.leaf);
          }
        }
      }
    },
  };
}
