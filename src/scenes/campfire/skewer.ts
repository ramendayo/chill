import { ditherOn } from "../../engine/dither";
import type { FrameBuffer } from "../../engine/framebuffer";
import type { Effect, PaletteIndex, Point, Rect } from "../../engine/types";

export interface SkewerOptions {
  /** Where the stick meets the ground; it pivots here. */
  readonly base: Point;
  /** Only the direction counts: the stick's length is base -> `outTip`. */
  readonly restTip: Point;
  /** The marshmallow while held out, at the edge of the flame. */
  readonly outTip: Point;
  /** Time to tip over to the fire, or back. */
  readonly swingSeconds: number;
  /** Seconds held over a fire burning as usual until the marshmallow catches fire. */
  readonly secondsToBurn: number;
  /** After it is brought back roasted: how long it is shown, then how long until a fresh one is on. */
  readonly showSeconds: number;
  readonly eatenSeconds: number;
  readonly colors: {
    /** The stick's dark side and its fire-facing side. */
    readonly stick: PaletteIndex;
    readonly stickLit: PaletteIndex;
    /**
     * The marshmallow from fresh to charred; doneness steps through them evenly, with a
     * dithered band at each change.
     */
    readonly toast: readonly [PaletteIndex, ...PaletteIndex[]];
    /** Its shaded side for each `toast` colour. */
    readonly shade: ReadonlyMap<PaletteIndex, PaletteIndex>;
  };
  /** Drawn on the marshmallow, at `outTip`, while it is on fire. */
  readonly burnFlame: Effect;
  /** Called the moment the marshmallow catches fire. */
  onCatchFire(): void;
}

export interface Skewer extends Effect {
  /** Where a click reaches the skewer; changes as it moves (see HANDLE_SHARE). */
  readonly area: Rect;
  /** Holds it out to the fire, or brings it back (blowing it out if it burns). */
  click(): void;
  /** The fire's intensity (0 = as usual); a fed fire roasts faster. */
  setHeat(intensity: number): void;
}

/**
 * While the skewer is held out (or moving), only this share of the stick from the ground up
 * is clickable. The rest, and the marshmallow, are over the fire, where a click pokes it.
 */
const HANDLE_SHARE = 0.4;
/** Extra pixels around the stick that still count as a hit; it is thin to aim for. */
const HIT_MARGIN = 3;
/** Roasted less than this when brought back, it is not worth eating yet and stays on. */
const ROASTED = 0.05;

/**
 * - `ready`: on the stick, held out or not.
 * - `shown`: roasted and back, shown for a moment before it is eaten.
 * - `eaten`: gone; a fresh one goes on when the time is up.
 */
type Marshmallow =
  | { readonly kind: "ready" }
  | { readonly kind: "shown"; secondsLeft: number }
  | { readonly kind: "eaten"; secondsLeft: number };

/** A marshmallow on a stick that is held out to the fire, browns, can burn, and gets eaten. */
export function createSkewer(options: SkewerOptions): Skewer {
  const { base, restTip, outTip, swingSeconds, secondsToBurn, colors, burnFlame } = options;
  const length = Math.hypot(outTip.x - base.x, outTip.y - base.y);
  // Screen y grows downwards, hence base.y - tip.y.
  const restAngle = Math.atan2(base.y - restTip.y, restTip.x - base.x);
  const outAngle = Math.atan2(base.y - outTip.y, outTip.x - base.x);

  /** 0 = standing, 1 = held out; `heldOut` is where it is heading. */
  let swing = 0;
  let heldOut = false;
  let doneness = 0;
  let burning = false;
  let heat = 0;
  let marshmallow: Marshmallow = { kind: "ready" };

  const tipAt = (share: number): Point => {
    const eased = swing * swing * (3 - 2 * swing);
    const angle = restAngle + (outAngle - restAngle) * eased;
    return {
      x: Math.round(base.x + Math.cos(angle) * length * share),
      y: Math.round(base.y - Math.sin(angle) * length * share),
    };
  };

  const boundsOf = (a: Point, b: Point): Rect => ({
    x: Math.min(a.x, b.x) - HIT_MARGIN,
    y: Math.min(a.y, b.y) - HIT_MARGIN,
    w: Math.abs(a.x - b.x) + 1 + HIT_MARGIN * 2,
    h: Math.abs(a.y - b.y) + 1 + HIT_MARGIN * 2,
  });

  const toastColor = (x: number, y: number): PaletteIndex => {
    const steps = colors.toast.length;
    let color = colors.toast[0];
    for (let i = 1; i < steps; i++) {
      const threshold = i / steps;
      if (ditherOn(x, y, Math.min(1, Math.max(0, (doneness - threshold) / 0.08 + 0.5)))) color = colors.toast[i]!;
    }
    return color;
  };

  const drawMarshmallow = (frame: FrameBuffer, tip: Point): void => {
    // 3x3, with the stick's end inside it; shaded on the right and underneath. Any bigger
    // and it reads as a lantern next to the 30-pixel flame.
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = tip.x + dx;
        const y = tip.y + dy;
        const body = toastColor(x, y);
        const shaded = dx === 1 || dy === 1;
        frame.plot(x, y, shaded ? (colors.shade.get(body) ?? body) : body);
      }
    }
  };

  return {
    get area() {
      if (swing === 0 && !heldOut) return boundsOf(base, tipAt(1));
      return boundsOf(base, tipAt(HANDLE_SHARE));
    },

    click() {
      // Busy moving, or the hand is full with one about to be eaten.
      if (swing !== 0 && swing !== 1) return;
      if (marshmallow.kind !== "ready") return;
      heldOut = !heldOut;
      // Brought back while burning: blown out, charred as it is.
      if (!heldOut) burning = false;
    },

    setHeat(intensity) {
      heat = Math.max(0, intensity);
    },

    update(step) {
      const change = step / swingSeconds;
      swing = heldOut ? Math.min(1, swing + change) : Math.max(0, swing - change);

      if (swing === 1 && marshmallow.kind === "ready") {
        doneness += (step * (1 + heat)) / secondsToBurn;
        if (doneness >= 1 && !burning) {
          burning = true;
          options.onCatchFire();
        }
      }
      // Back and standing: a roasted one is shown for a moment, then eaten.
      const standing = swing === 0 && !heldOut;
      if (standing && marshmallow.kind === "ready" && doneness > ROASTED) {
        marshmallow = { kind: "shown", secondsLeft: options.showSeconds };
      }
      if (marshmallow.kind === "shown") {
        marshmallow.secondsLeft -= step;
        if (marshmallow.secondsLeft <= 0) marshmallow = { kind: "eaten", secondsLeft: options.eatenSeconds };
      } else if (marshmallow.kind === "eaten") {
        marshmallow.secondsLeft -= step;
        if (marshmallow.secondsLeft <= 0) {
          marshmallow = { kind: "ready" };
          doneness = 0;
        }
      }
      burnFlame.update(step);
    },

    draw(frame) {
      const tip = tipAt(1);
      // The stick stops just short of the tip; the marshmallow covers its end.
      const steps = Math.max(Math.abs(tip.x - base.x), Math.abs(tip.y - base.y));
      for (let i = 0; i <= steps - 1; i++) {
        const x = Math.round(base.x + ((tip.x - base.x) * i) / steps);
        const y = Math.round(base.y + ((tip.y - base.y) * i) / steps);
        frame.plot(x, y, colors.stick);
        frame.plot(x + 1, y, colors.stickLit);
      }
      if (marshmallow.kind !== "eaten") drawMarshmallow(frame, tip);
      if (burning && swing === 1) burnFlame.draw(frame);
    },
  };
}
