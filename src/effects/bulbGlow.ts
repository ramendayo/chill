import { containsPoint } from "../engine/geometry";
import type { Effect, Point, Rect } from "../engine/types";
import { type LightenMap, lightPixel } from "./lightPool";

export interface BulbGlowOptions {
  /** The bulbs lit this frame; only they cast light, so the glow follows their blinking. */
  readonly litBulbs: () => readonly Point[];
  /** How far a bulb's light reaches, in pixels. */
  readonly radius: number;
  /** Share of pixels lit right next to a bulb (0..1); it falls off to none at `radius`. */
  readonly strength: number;
  readonly lighten: LightenMap;
  /**
   * The window panes and what the light brightens there instead of `lighten`: only colours
   * of things hanging in front of the glass, never one the night outside uses, as that is
   * far beyond the light.
   */
  readonly window: { readonly panes: readonly Rect[]; readonly lighten: LightenMap };
  /** Time for the glow to come up when the room goes dark, and to fade when it is lit again. */
  readonly fadeSeconds: number;
}

export interface BulbGlow extends Effect {
  /** The glow only shows in a dark room: a lit lamp drowns it out. */
  setRoomDark(dark: boolean): void;
}

/** The soft light fairy lights cast on the walls, floor and branches around them. */
export function createBulbGlow(options: BulbGlowOptions): BulbGlow {
  const { litBulbs, radius, strength, lighten, window, fadeSeconds } = options;
  let dark = false;
  /** 0 = no glow (lamp on), 1 = full glow (room dark). */
  let level = 0;
  // Per-pixel light, reused between frames. Overlapping pools take the brightest rather than
  // adding up, so a crowded tree glows like its single bulbs instead of becoming one blob.
  let light = new Float32Array(0);
  let lightWidth = 0;

  return {
    update(step) {
      const change = fadeSeconds > 0 ? step / fadeSeconds : 1;
      level = dark ? Math.min(1, level + change) : Math.max(0, level - change);
    },
    draw(frame) {
      if (level <= 0) return;
      const { width, height } = frame;
      if (light.length !== width * height) {
        light = new Float32Array(width * height);
        lightWidth = width;
      }
      let x0 = width;
      let y0 = height;
      let x1 = -1;
      let y1 = -1;
      for (const bulb of litBulbs()) {
        for (let y = Math.max(0, bulb.y - radius); y <= Math.min(height - 1, bulb.y + radius); y++) {
          for (let x = Math.max(0, bulb.x - radius); x <= Math.min(width - 1, bulb.x + radius); x++) {
            const closeness = 1 - Math.hypot(x - bulb.x, y - bulb.y) / radius;
            const i = y * lightWidth + x;
            if (closeness > light[i]!) light[i] = closeness;
          }
        }
        x0 = Math.min(x0, bulb.x - radius);
        y0 = Math.min(y0, bulb.y - radius);
        x1 = Math.max(x1, bulb.x + radius);
        y1 = Math.max(y1, bulb.y + radius);
      }
      for (let y = Math.max(0, y0); y <= Math.min(height - 1, y1); y++) {
        for (let x = Math.max(0, x0); x <= Math.min(width - 1, x1); x++) {
          const i = y * lightWidth + x;
          const closeness = light[i]!;
          if (closeness <= 0) continue;
          light[i] = 0;
          const inWindow = window.panes.some((pane) => containsPoint(pane, { x, y }));
          lightPixel(frame, x, y, closeness * strength * level, inWindow ? window.lighten : lighten);
        }
      }
    },
    setRoomDark(value) {
      dark = value;
    },
  };
}
