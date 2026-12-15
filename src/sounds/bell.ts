import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { playStruckTone, type SinePartial } from "./struckTone";

export interface BellOptions {
  readonly gain: number;
  /** Pitch of the lowest partial. */
  readonly hz: number;
  /** A small bell's partials are not whole multiples of its pitch, which is what makes it ring "metal". */
  readonly partials: readonly [SinePartial, ...SinePartial[]];
  /** How long the lowest partial rings. */
  readonly ringSeconds: number;
  /** Strikes per ring and the time between them: two close together read as "チリン". */
  readonly strikes: { readonly count: number; readonly spacingSeconds: number; readonly fade: number };
  /** How much pitch and level change from one ring to the next: 0.04 = ±4%. */
  readonly variation: number;
  readonly seed: number;
}

/** A little bell, rung with `play` (e.g. when the fairy lights change their pattern). */
export function createBell(options: BellOptions): Sound & { play(): void } {
  const { partials, strikes, variation } = options;
  const random = new Random(options.seed);
  let graph: { context: BaseAudioContext; output: GainNode } | undefined;

  return {
    connect(context, destination) {
      const output = context.createGain();
      output.gain.value = options.gain;
      output.connect(destination);
      graph = { context, output };
    },

    update() {},

    dispose() {
      graph?.output.disconnect();
      graph = undefined;
    },

    play() {
      // Nothing while sound is off: a suspended context would hold the ring and play it
      // late, the moment sound is switched back on.
      if (!graph || graph.context.state !== "running") return;
      const at = graph.context.currentTime + 0.01;
      const hz = options.hz * random.float(1 - variation, 1 + variation);
      for (let i = 0; i < strikes.count; i++) {
        // Each strike a touch softer, and the bell swinging back slightly off its pitch.
        const level = strikes.fade ** i * random.float(1 - variation * 2, 1);
        playStruckTone(graph.context, graph.output, {
          hz: hz * (1 + random.float(-0.01, 0.01)),
          level,
          at: at + i * strikes.spacingSeconds,
          ringSeconds: options.ringSeconds,
          partials,
        });
      }
    },
  };
}
