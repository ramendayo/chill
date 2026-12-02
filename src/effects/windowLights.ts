import type { FrameBuffer } from "../engine/framebuffer";
import type { Effect, PaletteIndex, Rect } from "../engine/types";

export interface WindowLight extends Rect {
  readonly color: PaletteIndex;
}

export interface WindowLightsOptions {
  readonly lights: readonly WindowLight[];
  /** Colour of a window that is switched off (the building's wall). */
  readonly offColor: PaletteIndex;
  /** How long one on/off pattern lasts before moving on to the next. */
  readonly stepSeconds: number;
  /**
   * Light `i` is off while `(i * stride + step) % cycle === 0`. With a stride that shares
   * no factor with the cycle, a different handful of windows goes dark each step and
   * every window gets its turn, which reads as people moving around inside.
   */
  readonly stride: number;
  readonly cycle: number;
}

/** Lit windows in distant buildings that occasionally switch off and on again. */
export function createWindowLights(options: WindowLightsOptions): Effect {
  const { lights, offColor, stepSeconds, stride, cycle } = options;
  let elapsedSeconds = 0;

  return {
    update(step) {
      elapsedSeconds += step;
    },
    draw(frame: FrameBuffer) {
      const patternStep = Math.floor(elapsedSeconds / stepSeconds);
      lights.forEach((light, index) => {
        const color = (index * stride + patternStep) % cycle === 0 ? offColor : light.color;
        for (let y = light.y; y < light.y + light.h; y++) {
          for (let x = light.x; x < light.x + light.w; x++) {
            frame.plot(x, y, color);
          }
        }
      });
    },
  };
}
