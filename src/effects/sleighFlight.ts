import { Random } from "../engine/random";
import type { Effect, PaletteIndex, Point } from "../engine/types";
import type { Range } from "./risingParticles";

/**
 * The sleigh and its team as sprites facing right, laid out from the sleigh's top-left
 * corner. Flying left, the whole team is mirrored.
 */
export interface SleighTeam {
  /** Rows top to bottom; "." is empty, any other letter a colour from `colors`. */
  readonly sleigh: readonly string[];
  /** Two gallop frames of one reindeer, the same size. */
  readonly reindeer: readonly [readonly string[], readonly string[]];
  readonly reindeerCount: number;
  /** Top-left of the reindeer nearest the sleigh. */
  readonly firstReindeer: Point;
  /** From one reindeer to the next: a step up as well, so the team looks to be climbing. */
  readonly reindeerStep: Point;
  /** Drawn behind the reindeer, from the sleigh's front to the nearest reindeer. */
  readonly reins: { readonly from: Point; readonly to: Point; readonly color: PaletteIndex };
  /** A red nose on the leading reindeer only, relative to its top-left. */
  readonly leadNose: { readonly at: Point; readonly color: PaletteIndex };
  /** Where the sparkles fall from, relative to the sleigh: the back of its runner. */
  readonly sparkleFrom: Point;
  readonly colors: Readonly<Record<string, PaletteIndex>>;
}

export interface SleighFlightOptions {
  readonly team: SleighTeam;
  /** The columns it crosses (the window): it flies in from beyond one side and out past the other. */
  readonly span: { readonly x0: number; readonly x1: number };
  /** Where the top of the sleigh is as it comes in, picked once a flight. */
  readonly entryTop: Range;
  /** How far it rises over the crossing. */
  readonly climb: number;
  /** Pixels per second across. */
  readonly speed: Range;
  /** Gallop frames a second; each reindeer bobs a pixel with its stride. */
  readonly gallopFramesPerSecond: number;
  /** Seconds for the sleigh to rock up and back down a pixel. */
  readonly rockSeconds: number;
  /** Soon enough after the scene appears that someone watching sees it. */
  readonly firstFlightSeconds: Range;
  /** Quiet time from the end of one flight to the next: random above `min` so it stays a surprise. */
  readonly gapSeconds: { readonly min: number; readonly mean: number };
  readonly sparkles: {
    readonly everySeconds: number;
    readonly lifeSeconds: number;
    readonly fallPerSecond: number;
    /** From newest to oldest, each covering an equal share of its life. */
    readonly colors: readonly [PaletteIndex, ...PaletteIndex[]];
  };
  readonly seed: number;
}

export interface SleighPosition {
  /** The middle of the team, in scene pixels. */
  readonly x: number;
  /** 0 as the team starts in from beyond the span, 1 once it has left on the other side. */
  readonly progress: number;
}

export interface SleighFlight extends Effect {
  /** Where the sleigh is while one is crossing, for its bells to follow. */
  readonly position: SleighPosition | undefined;
}

interface Flight {
  /** 1 flying right, -1 flying left. */
  readonly direction: 1 | -1;
  readonly entryTop: number;
  readonly speed: number;
  travelled: number;
  secondsUntilSparkle: number;
}

interface Sparkle {
  readonly x: number;
  y: number;
  age: number;
}

/**
 * Now and then Santa's sleigh crosses the sky, its reindeer galloping and a trail of
 * golden sparkles drifting down behind it. One flight at a time.
 */
export function createSleighFlight(options: SleighFlightOptions): SleighFlight {
  const { team, span, sparkles: sparkleOptions } = options;
  const random = new Random(options.seed);
  const reindeerWidth = team.reindeer[0][0]?.length ?? 0;
  const lastReindeerX = team.firstReindeer.x + team.reindeerStep.x * (team.reindeerCount - 1);
  const teamWidth = Math.max(
    team.sleigh[0]?.length ?? 0,
    lastReindeerX + Math.max(reindeerWidth, team.leadNose.at.x + 1),
  );
  // From fully off one side to fully off the other, so it never pops in or out over the glass.
  const crossing = span.x1 - span.x0 + teamWidth;

  let flight: Flight | undefined;
  let sparkles: Sparkle[] = [];
  let elapsed = 0;
  let secondsUntilNext = random.float(options.firstFlightSeconds.min, options.firstFlightSeconds.max);

  const drawGap = (): number =>
    options.gapSeconds.min + random.exponential(options.gapSeconds.mean - options.gapSeconds.min);

  /** The team's left edge in scene pixels, whichever way it flies. */
  const leftEdge = (current: Flight): number =>
    current.direction > 0 ? span.x0 - teamWidth + current.travelled : span.x1 - current.travelled;
  const topEdge = (current: Flight): number => current.entryTop - (options.climb * current.travelled) / crossing;

  const launch = (): Flight => ({
    direction: random.next() < 0.5 ? 1 : -1,
    entryTop: random.float(options.entryTop.min, options.entryTop.max),
    speed: random.float(options.speed.min, options.speed.max),
    travelled: 0,
    secondsUntilSparkle: 0,
  });

  return {
    get position() {
      if (!flight) return undefined;
      return { x: leftEdge(flight) + teamWidth / 2, progress: flight.travelled / crossing };
    },

    update(step) {
      elapsed += step;
      for (const sparkle of sparkles) {
        sparkle.age += step;
        sparkle.y += sparkleOptions.fallPerSecond * step;
      }
      sparkles = sparkles.filter((sparkle) => sparkle.age < sparkleOptions.lifeSeconds);

      if (!flight) {
        secondsUntilNext -= step;
        if (secondsUntilNext <= 0) flight = launch();
        return;
      }
      flight.travelled += flight.speed * step;
      flight.secondsUntilSparkle -= step;
      if (flight.secondsUntilSparkle <= 0) {
        flight.secondsUntilSparkle += sparkleOptions.everySeconds;
        const localX = flight.direction > 0 ? team.sparkleFrom.x : teamWidth - 1 - team.sparkleFrom.x;
        // Shaken off a little apart, so the trail is a scatter rather than a line.
        sparkles.push({
          x: Math.round(leftEdge(flight) + localX + random.float(-1, 1)),
          y: topEdge(flight) + team.sparkleFrom.y + random.float(-1, 1),
          age: 0,
        });
      }
      // Done once it is out of sight; its last sparkles fade on their own.
      if (flight.travelled >= crossing) {
        flight = undefined;
        secondsUntilNext = drawGap();
      }
    },

    draw(frame) {
      for (const sparkle of sparkles) {
        const share = sparkle.age / sparkleOptions.lifeSeconds;
        const colors = sparkleOptions.colors;
        frame.plot(sparkle.x, Math.round(sparkle.y), colors[Math.floor(share * colors.length)] ?? colors[0]);
      }
      if (!flight) return;

      // Rounded once, and every part drawn at whole offsets from it, so the reindeer and
      // the sleigh never drift a pixel apart.
      const originX = Math.round(leftEdge(flight));
      const originY = Math.round(topEdge(flight));
      const mirrored = flight.direction < 0;
      const plot = (x: number, y: number, color: PaletteIndex): void =>
        frame.plot(originX + (mirrored ? teamWidth - 1 - x : x), originY + y, color);

      drawLine(team.reins.from, team.reins.to, (x, y) => plot(x, y, team.reins.color));

      const gallopFrame = Math.floor(elapsed * options.gallopFramesPerSecond) % 2;
      for (let index = 0; index < team.reindeerCount; index++) {
        const x = team.firstReindeer.x + team.reindeerStep.x * index;
        // Neighbours in opposite strides, so the team ripples rather than bouncing as one.
        const stride = (gallopFrame + index) % 2;
        const y = team.firstReindeer.y + team.reindeerStep.y * index - stride;
        drawSprite(team.reindeer[stride] ?? team.reindeer[0], team.colors, (dx, dy, color) => plot(x + dx, y + dy, color));
        if (index === team.reindeerCount - 1) plot(x + team.leadNose.at.x, y + team.leadNose.at.y, team.leadNose.color);
      }

      // A slow rock of a pixel, out of step with the gallop, as it rides the air.
      const rock = Math.round((Math.sin((elapsed * 2 * Math.PI) / options.rockSeconds) - 1) / 2);
      drawSprite(team.sleigh, team.colors, (dx, dy, color) => plot(dx, dy + rock, color));
    },
  };
}

function drawSprite(
  rows: readonly string[],
  colors: Readonly<Record<string, PaletteIndex>>,
  plot: (x: number, y: number, color: PaletteIndex) => void,
): void {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = colors[row[x]!];
      if (color !== undefined) plot(x, y, color);
    }
  });
}

function drawLine(from: Point, to: Point, plot: (x: number, y: number) => void): void {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  for (let step = 0; step <= steps; step++) {
    const share = steps === 0 ? 0 : step / steps;
    plot(Math.round(from.x + (to.x - from.x) * share), Math.round(from.y + (to.y - from.y) * share));
  }
}
