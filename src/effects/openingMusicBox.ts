import { ditherOn } from "../engine/dither";
import type { FrameBuffer } from "../engine/framebuffer";
import { Random } from "../engine/random";
import type { Effect, PaletteIndex, Point } from "../engine/types";

/** One row of a figure turned like a chess piece, top to bottom. */
export interface TurnedRow {
  /** Pixels either side of the centre. */
  readonly half: number;
  /** The side facing the light, and the side away from it. */
  readonly light: PaletteIndex;
  readonly shade: PaletteIndex;
}

/** Something on the surface of a turned figure (an eye, a bauble), seen only from the front. */
export interface FigureMark {
  readonly row: number;
  /** Where round the figure it is, in radians; 0 faces front when the figure starts. */
  readonly angle: number;
  readonly color: PaletteIndex;
}

/**
 * A figure for the turntable. `turned` is round, like a fir or a snowman: as it turns, its
 * highlight sweeps across and its marks come round. `flat` is cut from a sheet, like a star:
 * it narrows to an edge and widens again, showing its back half the time.
 */
export type MusicBoxFigure =
  | { readonly kind: "turned"; readonly rows: readonly TurnedRow[]; readonly marks: readonly FigureMark[] }
  | {
      readonly kind: "flat";
      /** Rows top to bottom, "#" filled; centred on the turntable. */
      readonly sprite: readonly string[];
      readonly front: PaletteIndex;
      readonly back: PaletteIndex;
    };

export interface OpeningMusicBoxOptions {
  /** The box's body, drawn in the scene's picture: its columns x0..x1 (exclusive) and top row. */
  readonly body: { readonly x0: number; readonly x1: number; readonly top: number };
  /** The song playing, by index, or undefined while the box is quiet. */
  readonly playingSong: () => number | undefined;
  /** The winding key on the box's side: the middle of its wings, which turn while the box is wound. */
  readonly key: Point;
  /** Whether the box is wound to keep playing; the key turns as the spring runs. */
  readonly isWound: () => boolean;
  readonly keyTurnsPerSecond: number;
  /** The figure for each song, by the same index. */
  readonly figures: readonly [MusicBoxFigure, ...MusicBoxFigure[]];
  /** Height of the lid lying shut on the box, and standing open behind it. */
  readonly lidHeight: { readonly shut: number; readonly open: number };
  readonly openSeconds: number;
  /** Time for a figure to rise out of the box, or to sink back into it. */
  readonly riseSeconds: number;
  /** Turns a second of the figure on its turntable at full speed. */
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
    readonly note: PaletteIndex;
    readonly key: PaletteIndex;
    readonly keyShine: PaletteIndex;
  };
  readonly seed: number;
}

/** The light comes from the front left, as with the room's lamp off and the tree's lights on. */
const LIGHT_ANGLE = -0.7;
const NOTE = [".##", ".#.", ".#.", "##.", "##."];

/**
 * A music box whose lid opens while it plays: a figure rises on its turntable and turns,
 * and notes float up now and then. A new song brings its own figure: the old one sinks
 * back in and the new one comes up. When the tune ends it winds down and shuts again.
 */
export function createOpeningMusicBox(options: OpeningMusicBoxOptions): Effect {
  const { body, playingSong, figures, lidHeight, colors, notes } = options;
  const random = new Random(options.seed);
  const centerX = Math.floor((body.x0 + body.x1) / 2);
  /** 0 = shut, 1 = open. */
  let openness = 0;
  /** The figure on the turntable, by song, and how far it is up: 0 = in the box, 1 = up. */
  let figureSong = 0;
  let figureUp = 0;
  /** 0 = still, 1 = turning at full speed. */
  let spin = 0;
  let angle = 0;
  let untilNote = 0;
  /** The key's turn; 0 (and every half turn) shows its wings flat to the front. */
  let keyAngle = 0;
  const floating: { x: number; age: number; phase: number }[] = [];

  const approach = (value: number, target: number, change: number): number =>
    target > value ? Math.min(target, value + change) : Math.max(target, value - change);

  const drawFigure = (frame: FrameBuffer, figure: MusicBoxFigure, turntableY: number): void => {
    const plot = (x: number, y: number, color: PaletteIndex): void => {
      // The figure rises out of the box: what is still inside it stays hidden.
      if (y < body.top) frame.plot(x, y, color);
    };
    for (let x = centerX - 3; x <= centerX + 3; x++) plot(x, turntableY, colors.turntable);
    if (figure.kind === "flat") {
      const width = Math.cos(angle);
      const middle = Math.floor(figure.sprite[0]!.length / 2);
      figure.sprite.forEach((row, index) => {
        const y = turntableY - figure.sprite.length + index;
        for (let column = 0; column < row.length; column++) {
          if (row[column] !== "#") continue;
          plot(centerX + Math.round((column - middle) * width), y, width >= 0 ? figure.front : figure.back);
        }
      });
      return;
    }
    const top = turntableY - figure.rows.length;
    figure.rows.forEach((row, index) => {
      for (let dx = -row.half; dx <= row.half; dx++) {
        // Which way this bit of the surface faces, turned with the figure: the side facing
        // the light is the lighter colour, so the highlight sweeps across as it turns.
        const facing = Math.asin(dx / (row.half + 0.5)) + angle;
        plot(centerX + dx, top + index, Math.cos(facing - LIGHT_ANGLE) > 0.35 ? row.light : row.shade);
      }
    });
    for (const mark of figure.marks) {
      const facing = mark.angle + angle;
      if (Math.cos(facing) < 0.2) continue; // round the back
      const half = figure.rows[mark.row]!.half;
      const dx = Math.max(-half, Math.min(half, Math.round((half + 0.3) * Math.sin(facing))));
      plot(centerX + dx, top + mark.row, mark.color);
    }
  };

  const figureHeight = (figure: MusicBoxFigure): number =>
    figure.kind === "flat" ? figure.sprite.length : figure.rows.length;

  return {
    update(step) {
      const playing = playingSong();
      const wanted = playing ?? figureSong;
      // A figure only swaps while it is down in the box.
      if (figureUp <= 0 && wanted !== figureSong && wanted < figures.length) figureSong = wanted;
      // Stays out until the turning has nearly stopped, as the spring runs down after the
      // last note; a switch of song sinks it for the swap.
      const stayOut = playing !== undefined || spin > 0.1;
      figureUp = approach(
        figureUp,
        stayOut && openness >= 0.6 && figureSong === wanted ? 1 : 0,
        step / options.riseSeconds,
      );
      openness = approach(openness, stayOut || figureUp > 0 ? 1 : 0, step / options.openSeconds);
      const wantSpin = playing !== undefined && figureUp >= 1;
      spin = approach(spin, wantSpin ? 1 : 0, step / options.windSeconds);
      angle += step * spin * options.turnsPerSecond * Math.PI * 2;
      const keyTurn = step * options.keyTurnsPerSecond * Math.PI * 2;
      if (options.isWound()) keyAngle += keyTurn;
      // Unwound, it carries on to the next point where its wings face front and rests there.
      else keyAngle = Math.min(Math.ceil(keyAngle / Math.PI - 1e-9) * Math.PI, keyAngle + keyTurn);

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
      // The key's wings turn round its shaft, which points at us side-on: seen flat they are
      // five pixels tall, edge-on just the one.
      const facing = Math.abs(Math.cos(keyAngle));
      const reach = Math.round(2 * facing);
      for (let dy = -reach; dy <= reach; dy++) {
        frame.plot(options.key.x, options.key.y + dy, dy === 0 && facing > 0.9 ? colors.keyShine : colors.key);
      }
      if (figureUp > 0) {
        const figure = figures[figureSong] ?? figures[0];
        drawFigure(frame, figure, body.top - 1 + Math.round((1 - figureUp) * (figureHeight(figure) + 2)));
      }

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
