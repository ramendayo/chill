import type { FrameBuffer } from "../engine/framebuffer";
import { Random, wrap } from "../engine/random";
import type { Effect, PaletteIndex, Point, Rect } from "../engine/types";

export interface DropletColors {
  /** Centre of a droplet. */
  readonly body: PaletteIndex;
  /** Glint on top of a droplet. */
  readonly highlight: PaletteIndex;
  /** Right and bottom rim of a droplet. */
  readonly rim: PaletteIndex;
  /** Wet streak left behind a sliding droplet. */
  readonly trail: PaletteIndex;
  readonly condensation: PaletteIndex;
}

export interface DropletsOptions {
  /** Droplets stay inside one pane and slide down to its bottom edge. */
  readonly panes: readonly Rect[];
  /** Condensation dots are scattered over this rect. */
  readonly condensationArea: Rect;
  readonly ambientCount: number;
  /** Speed of each ambient droplet is picked from these (px/s); 0 means it clings in place. */
  readonly ambientSlideSpeeds: readonly [number, ...number[]];
  readonly maxTrailLength: number;
  readonly condensationCount: number;
  /**
   * Trails and condensation only show over these colours (the sky). Against the darker
   * buildings a wet streak would not catch any light.
   */
  readonly showsOver: ReadonlySet<PaletteIndex>;
  readonly colors: DropletColors;
  readonly spawned: {
    /** A clicked droplet first grows in place for this long... */
    readonly poolSeconds: number;
    /** ...then slides down at this speed (px/s) until it leaves the pane. */
    readonly slideSpeed: number;
    /** Oldest clicked droplets are dropped beyond this, so rapid clicking stays cheap. */
    readonly maxCount: number;
  };
  readonly seed: number;
}

export interface Droplets extends Effect {
  /** Starts a new droplet at `point` if it is on a pane; returns whether one was made. */
  spawnAt(point: Point): boolean;
}

/** Vertical range a droplet's centre may occupy, leaving room for its 1 px highlight and rim. */
interface Track {
  readonly top: number;
  /** Exclusive. */
  readonly bottom: number;
}

interface AmbientDroplet {
  readonly x: number;
  readonly track: Track;
  /** Offset along the track at time 0. */
  readonly start: number;
  readonly speed: number;
}

interface SpawnedDroplet {
  readonly x: number;
  readonly startY: number;
  readonly track: Track;
  ageSeconds: number;
}

/** Water on the glass: droplets that cling or slide, faint trails, and condensation. */
export function createDroplets(options: DropletsOptions): Droplets {
  const { panes, condensationArea, colors, showsOver, maxTrailLength, spawned: spawnedOptions } = options;
  const firstPane = panes[0];
  if (!firstPane) {
    throw new Error("createDroplets needs at least one pane");
  }
  const random = new Random(options.seed);

  const trackOf = (pane: Rect): Track => ({ top: pane.y + 1, bottom: pane.y + pane.h - 1 });
  // A droplet is 2 px wide (body + rim), so its x stays one short of the right edge.
  const clampX = (pane: Rect, x: number): number => Math.min(Math.max(x, pane.x), pane.x + pane.w - 2);

  const ambient: AmbientDroplet[] = Array.from({ length: options.ambientCount }, () => {
    const pane = panes[random.int(0, panes.length - 1)] ?? firstPane;
    const track = trackOf(pane);
    return {
      x: random.int(pane.x + 2, pane.x + pane.w - 2),
      track,
      start: random.int(0, track.bottom - track.top - 1),
      speed: random.pick(options.ambientSlideSpeeds),
    };
  });

  const condensation: Point[] = Array.from({ length: options.condensationCount }, () => ({
    x: random.int(condensationArea.x, condensationArea.x + condensationArea.w - 1),
    y: random.int(condensationArea.y, condensationArea.y + condensationArea.h - 1),
  }));

  const spawned: SpawnedDroplet[] = [];
  let elapsedSeconds = 0;

  const drawTrail = (frame: FrameBuffer, x: number, y: number, length: number): void => {
    for (let k = 1; k < length; k++) {
      const under = frame.indexAt(x, y - k);
      if (under !== undefined && showsOver.has(under)) {
        frame.plot(x, y - k, colors.trail);
      }
    }
  };

  const drawDroplet = (frame: FrameBuffer, x: number, y: number): void => {
    frame.plot(x, y, colors.body);
    frame.plot(x + 1, y, colors.rim);
    frame.plot(x, y + 1, colors.rim);
    frame.plot(x, y - 1, colors.highlight);
  };

  return {
    update(step) {
      elapsedSeconds += step;
      for (const droplet of spawned) droplet.ageSeconds += step;
      // Remove clicked droplets that have slid past the bottom of their pane.
      for (let i = spawned.length - 1; i >= 0; i--) {
        const droplet = spawned[i]!;
        if (spawnedY(droplet) >= droplet.track.bottom) spawned.splice(i, 1);
      }
    },

    draw(frame) {
      for (const droplet of ambient) {
        const span = droplet.track.bottom - droplet.track.top;
        const y = droplet.track.top + Math.floor(wrap(droplet.start + droplet.speed * elapsedSeconds, span));
        // A clinging droplet leaves no trail; a sliding one leaves one up to where its pane begins.
        drawTrail(frame, droplet.x, y, droplet.speed > 0 ? Math.min(y - droplet.track.top, maxTrailLength) : 0);
        drawDroplet(frame, droplet.x, y);
      }

      for (const droplet of spawned) {
        if (droplet.ageSeconds < spawnedOptions.poolSeconds * 0.4) {
          // Just formed: a single small bead.
          frame.plot(droplet.x, droplet.startY, colors.rim);
          continue;
        }
        const y = spawnedY(droplet);
        drawTrail(frame, droplet.x, y, Math.min(y - droplet.startY, maxTrailLength));
        drawDroplet(frame, droplet.x, y);
      }

      for (const dot of condensation) {
        const under = frame.indexAt(dot.x, dot.y);
        if (under !== undefined && showsOver.has(under)) {
          frame.plot(dot.x, dot.y, colors.condensation);
        }
      }
    },

    spawnAt(point) {
      const pane = panes.find(
        (p) => point.x >= p.x && point.x < p.x + p.w && point.y >= p.y && point.y < p.y + p.h,
      );
      if (!pane) return false;
      const track = trackOf(pane);
      spawned.push({
        x: clampX(pane, point.x),
        startY: Math.min(Math.max(point.y, track.top), track.bottom - 1),
        track,
        ageSeconds: 0,
      });
      if (spawned.length > spawnedOptions.maxCount) spawned.shift();
      return true;
    },
  };

  function spawnedY(droplet: SpawnedDroplet): number {
    const slidingSeconds = Math.max(0, droplet.ageSeconds - spawnedOptions.poolSeconds);
    return droplet.startY + Math.floor(slidingSeconds * spawnedOptions.slideSpeed);
  }
}
