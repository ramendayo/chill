import { ditherOn } from "../engine/dither";
import type { FrameBuffer } from "../engine/framebuffer";
import { Random } from "../engine/random";
import type { Effect, PaletteIndex } from "../engine/types";

export interface OpeningMusicBoxOptions {
  /** The box's body, drawn in the scene's picture: its columns x0..x1 (exclusive) and top row. */
  readonly body: { readonly x0: number; readonly x1: number; readonly top: number };
  /** Whether the tune is playing: the box opens for it and closes once it has wound down. */
  readonly isPlaying: () => boolean;
  /** Height of the lid lying shut on the box, and standing open behind it. */
  readonly lidHeight: { readonly shut: number; readonly open: number };
  readonly openSeconds: number;
  /** Turns a second of the fir on its turntable at full speed. */
  readonly turnsPerSecond: number;
  /** Seconds for the turning to come up to speed, and to run down after the tune. */
  readonly windSeconds: number;
  readonly notes: {
    /** Seconds between notes floating up, picked between these. */
    readonly everySeconds: { readonly min: number; readonly max: number };
    readonly risePerSecond: number;
    readonly lifeSeconds: number;
  };
  readonly colors: {
    readonly wood: PaletteIndex;
    readonly woodLight: PaletteIndex;
    readonly lining: PaletteIndex;
    readonly liningShadow: PaletteIndex;
    readonly turntable: PaletteIndex;
    readonly fir: PaletteIndex;
    readonly firLight: PaletteIndex;
    readonly star: PaletteIndex;
    readonly baubles: readonly [PaletteIndex, PaletteIndex];
    readonly note: PaletteIndex;
  };
  readonly seed: number;
}

/** Half-widths of the fir's rows, top to bottom (as tools/scenes/rainy_window_christmas.py drew it). */
const FIR_ROWS = [0, 1, 1, 2, 2, 3];
/** Baubles round the fir: the row each hangs on and where round the trunk it is. */
const BAUBLES = [
  { row: 2, angle: 0.9, color: 0 },
  { row: 3, angle: -2.2, color: 1 },
  { row: 5, angle: 2.4, color: 0 },
] as const;
/** The light comes from the front left, as with the room's lamp off and the tree's lights on. */
const LIGHT_ANGLE = -0.7;
const NOTE = [".##", ".#.", ".#.", "##.", "##."];

/**
 * A music box whose lid opens while it plays: a little fir rises on its turntable and turns,
 * and notes float up now and then. When the tune ends it winds down and shuts again.
 */
export function createOpeningMusicBox(options: OpeningMusicBoxOptions): Effect {
  const { body, isPlaying, lidHeight, colors, notes } = options;
  const random = new Random(options.seed);
  const centerX = Math.floor((body.x0 + body.x1) / 2);
  /** 0 = shut, 1 = open. */
  let openness = 0;
  /** 0 = still, 1 = turning at full speed. */
  let spin = 0;
  let angle = 0;
  let untilNote = 0;
  const floating: { x: number; age: number; phase: number }[] = [];

  const drawFir = (frame: FrameBuffer, turntableY: number): void => {
    const plot = (x: number, y: number, color: PaletteIndex): void => {
      // The fir rises out of the box: what is still inside it stays hidden.
      if (y < body.top) frame.plot(x, y, color);
    };
    for (let x = centerX - 3; x <= centerX + 3; x++) plot(x, turntableY, colors.turntable);
    FIR_ROWS.forEach((half, row) => {
      const y = turntableY - FIR_ROWS.length + row;
      for (let dx = -half; dx <= half; dx++) {
        // Which way this bit of the cone faces, turned with the fir: the side facing the
        // light is the lighter green, so the highlight sweeps across as it turns.
        const facing = Math.asin(dx / (half + 0.5)) + angle;
        plot(centerX + dx, y, Math.cos(facing - LIGHT_ANGLE) > 0.35 ? colors.firLight : colors.fir);
      }
    });
    for (const bauble of BAUBLES) {
      const facing = bauble.angle + angle;
      if (Math.cos(facing) < 0.2) continue; // round the back
      const half = FIR_ROWS[bauble.row]!;
      const dx = Math.max(-half, Math.min(half, Math.round((half + 0.3) * Math.sin(facing))));
      plot(centerX + dx, turntableY - FIR_ROWS.length + bauble.row, colors.baubles[bauble.color]);
    }
    plot(centerX, turntableY - FIR_ROWS.length - 1, colors.star);
  };

  return {
    update(step) {
      const playing = isPlaying();
      // Opens before the tune and stays open until the fir has nearly stopped, as the
      // spring runs down after the last note.
      const wantOpen = playing || spin > 0.1;
      openness = Math.max(0, Math.min(1, openness + (wantOpen ? 1 : -1) * (step / options.openSeconds)));
      const wantSpin = playing && openness >= 1;
      spin = Math.max(0, Math.min(1, spin + (wantSpin ? 1 : -1) * (step / options.windSeconds)));
      angle += step * spin * options.turnsPerSecond * Math.PI * 2;

      for (const note of floating) note.age += step;
      while (floating.length > 0 && floating[0]!.age > notes.lifeSeconds) floating.shift();
      if (!wantSpin) return;
      untilNote -= step;
      if (untilNote > 0) return;
      untilNote = random.float(notes.everySeconds.min, notes.everySeconds.max);
      floating.push({ x: centerX + random.int(-6, 4), age: 0, phase: random.float(0, Math.PI * 2) });
    },

    draw(frame) {
      // The lid: lying shut it shows its edge; standing open, its red lining.
      const height = Math.round(lidHeight.shut + (lidHeight.open - lidHeight.shut) * openness);
      for (let y = body.top - height; y < body.top; y++) {
        for (let x = body.x0; x < body.x1; x++) {
          const frameEdge = y === body.top - height || x === body.x0 || x === body.x1 - 1;
          let color = colors.wood;
          if (y === body.top - height) color = colors.woodLight;
          else if (!frameEdge && height >= 4) color = x >= body.x1 - 3 ? colors.liningShadow : colors.lining;
          frame.plot(x, y, color);
        }
      }
      // The fir rides up on its turntable during the second half of the opening.
      const rise = Math.max(0, openness * 2 - 1);
      if (rise > 0) drawFir(frame, body.top - 1 + Math.round((1 - rise) * (FIR_ROWS.length + 2)));

      const noteTop = body.top - lidHeight.open - NOTE.length;
      for (const note of floating) {
        const fade = 1 - note.age / notes.lifeSeconds;
        const left = note.x + Math.round(Math.sin(note.age * 2 + note.phase) * 1.5);
        const top = Math.round(noteTop - note.age * notes.risePerSecond);
        NOTE.forEach((row, dy) => {
          for (let dx = 0; dx < row.length; dx++) {
            if (row[dx] === "#" && ditherOn(left + dx, top + dy, fade)) frame.plot(left + dx, top + dy, colors.note);
          }
        });
      }
    },
  };
}
