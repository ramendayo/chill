import { ditherOn } from "./dither";
import type { FrameBuffer, PixelImage } from "./framebuffer";
import { TRANSPARENT } from "./palette";
import type { Effect, ToggleControl } from "./types";

export interface ToggleLayerOptions {
  readonly on: PixelImage;
  readonly off: PixelImage;
  readonly initiallyOn: boolean;
  /** Time for a full switch; 0 switches instantly. */
  readonly transitionSeconds: number;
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
  const { on, off, transitionSeconds } = options;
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
      if (transitionSeconds <= 0) return;
      const change = step / transitionSeconds;
      progress = isOn ? Math.min(1, progress + change) : Math.max(0, progress - change);
    },

    draw(frame: FrameBuffer) {
      if (progress >= 1) return frame.drawImage(on);
      if (progress <= 0) return frame.drawImage(off);
      const width = frame.width;
      for (const i of indices) {
        const source = ditherOn(i % width, Math.floor(i / width), progress) ? on : off;
        const color = source.pixels[i]!;
        if (color !== TRANSPARENT) frame.pixels[i] = color;
      }
    },
  };
}
