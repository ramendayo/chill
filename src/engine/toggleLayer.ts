import { ditherOn } from "./dither";
import type { FrameBuffer, PixelImage } from "./framebuffer";
import { TRANSPARENT } from "./palette";
import type { Effect, ToggleControl, ToggleFlicker } from "./types";

export interface ToggleLayerOptions {
  readonly on: PixelImage;
  readonly off: PixelImage;
  readonly initiallyOn: boolean;
  /** Time for a full switch; 0 switches instantly. */
  readonly transitionSeconds: number;
  readonly flicker?: ToggleFlicker | undefined;
}

/**
 * 0..1 strength of the dimming at `seconds`.
 *
 * Three sines at unrelated rates never line up into a visible loop, so the light swells
 * slowly with small, quicker wobbles on top instead of pulsing like a metronome.
 */
function flickerAmount(seconds: number, periodSeconds: number): number {
  const phase = (seconds / periodSeconds) * Math.PI * 2;
  const wave = 0.6 * Math.sin(phase) + 0.3 * Math.sin(phase * 2.3 + 1.1) + 0.1 * Math.sin(phase * 5.7 + 2.7);
  return (wave + 1) / 2;
}

/**
 * Two images that replace each other, switching over gradually.
 *
 * There is no alpha blending: during a transition each pixel shows either the "on" or the
 * "off" image, picked with the Bayer pattern, so the share of "on" pixels follows the
 * progress. Reversing mid-way continues from the current progress, so a quick double
 * click never jumps.
 */
export function createToggleLayer(options: ToggleLayerOptions): Effect & { readonly control: ToggleControl } {
  const { on, off, transitionSeconds, flicker } = options;
  if (on.width !== off.width || on.height !== off.height) {
    throw new Error("Toggle images must have the same size");
  }

  // Only pixels that either image draws take part; precomputing them keeps the per-frame
  // transition cost proportional to the lit area rather than the whole screen.
  const indices: number[] = [];
  for (let i = 0; i < on.pixels.length; i++) {
    if (on.pixels[i] !== TRANSPARENT || off.pixels[i] !== TRANSPARENT) indices.push(i);
  }

  let isOn = options.initiallyOn;
  /** 0 = fully off, 1 = fully on. */
  let progress = isOn ? 1 : 0;
  let elapsedSeconds = 0;

  return {
    control: {
      get isOn() {
        return isOn;
      },
      set(value) {
        isOn = value;
        if (transitionSeconds <= 0) progress = isOn ? 1 : 0;
      },
    },

    update(step) {
      elapsedSeconds += step;
      if (transitionSeconds <= 0) return;
      const change = step / transitionSeconds;
      progress = isOn ? Math.min(1, progress + change) : Math.max(0, progress - change);
    },

    draw(frame: FrameBuffer) {
      // Flicker scales the share of "on" pixels, so it fades in and out with the switch
      // itself and needs no special case while turning on or off.
      const dimming = flicker ? flicker.depth * flickerAmount(elapsedSeconds, flicker.periodSeconds) : 0;
      const level = progress * (1 - dimming);
      if (level >= 1) return frame.drawImage(on);
      if (level <= 0) return frame.drawImage(off);
      const width = frame.width;
      for (const i of indices) {
        const source = ditherOn(i % width, Math.floor(i / width), level) ? on : off;
        const color = source.pixels[i]!;
        if (color !== TRANSPARENT) frame.pixels[i] = color;
      }
    },
  };
}
