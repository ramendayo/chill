import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { whiteNoise } from "./noise";

/** Length of the shared noise every click is cut from; each click starts at a random offset. */
const CLICK_NOISE_SECONDS = 0.5;
/** Fixed traits of a chain tick: very short and ringing, so many of them read as metal links. */
const CHAIN_TICK = { q: 8, decayMs: 4, delayMs: 20 } as const;

export interface LampSwitchOptions {
  readonly gain: number;
  /** How much pitch, length and level change from one press to the next: 0.15 = ±15%. */
  readonly variation: number;
  /** The switch contact snapping ("カチッ"): band-passed noise. `q` above ~10 makes it ring. */
  readonly click: { readonly hz: number; readonly q: number; readonly decayMs: number; readonly gain: number };
  /** The housing knocking ("コトッ"): a sine whose pitch falls by `drop` (0.05 = 5%) as it dies away. */
  readonly body: { readonly hz: number; readonly drop: number; readonly decayMs: number; readonly gain: number };
  /** Links of the pull chain settling ("チャラ"): `ticks` tiny clicks over `lengthMs`, bunched at the start. */
  readonly chain: { readonly ticks: number; readonly lengthMs: number; readonly hz: number; readonly gain: number };
  /** Turning off sounds a little lower and quieter than turning on, relative to it. */
  readonly off: { readonly pitch: number; readonly level: number };
  readonly seed: number;
}

/**
 * The lamp's pull switch. Unlike the rain it only sounds when the lamp is clicked, so it
 * schedules nothing on its own and is triggered with `play`.
 */
export function createLampSwitch(options: LampSwitchOptions): Sound & { play(turningOn: boolean): void } {
  const { click, body, chain, off, variation } = options;
  const random = new Random(options.seed);
  let graph: { context: BaseAudioContext; output: GainNode; noise: AudioBuffer } | undefined;

  const vary = (value: number): number => value * (1 + random.float(-variation, variation));

  const noiseBurst = (at: number, hz: number, q: number, decaySeconds: number, level: number): void => {
    if (!graph) return;
    const { context, output, noise } = graph;
    const source = context.createBufferSource();
    source.buffer = noise;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = hz;
    band.Q.value = q;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(level, at + 0.0005);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.0005 + decaySeconds);
    source.connect(band).connect(envelope).connect(output);
    source.start(at, random.float(0, CLICK_NOISE_SECONDS * 0.8), decaySeconds + 0.02);
  };

  const knock = (at: number, hz: number, decaySeconds: number, level: number): void => {
    if (!graph) return;
    const { context, output } = graph;
    const tone = context.createOscillator();
    tone.frequency.setValueAtTime(hz, at);
    // +1 Hz keeps the target above 0, which an exponential ramp cannot reach.
    tone.frequency.exponentialRampToValueAtTime(hz * (1 - body.drop) + 1, at + decaySeconds);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(level, at + 0.002);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.002 + decaySeconds);
    tone.connect(envelope).connect(output);
    tone.start(at);
    tone.stop(at + decaySeconds + 0.02);
  };

  return {
    connect(context, destination) {
      const output = context.createGain();
      output.gain.value = options.gain;
      output.connect(destination);
      const noise = context.createBuffer(1, Math.round(CLICK_NOISE_SECONDS * context.sampleRate), context.sampleRate);
      noise.getChannelData(0).set(whiteNoise(noise.length, random));
      graph = { context, output, noise };
    },

    update() {},

    dispose() {
      graph?.output.disconnect();
      graph = undefined;
    },

    play(turningOn) {
      // Nothing while sound is off: a suspended context would hold the click and play it
      // late, the moment sound is switched back on.
      if (!graph || graph.context.state !== "running") return;
      const pitch = turningOn ? 1 : off.pitch;
      const level = turningOn ? 1 : off.level;
      const at = graph.context.currentTime + 0.01;

      noiseBurst(at, vary(click.hz * pitch), click.q, vary(click.decayMs / 1000), vary(click.gain * level));
      if (body.gain > 0) knock(at, vary(body.hz * pitch), vary(body.decayMs / 1000), vary(body.gain * level));

      for (let i = 0; i < chain.ticks; i++) {
        // Raising to 1.5 crowds the ticks towards the start, where the chain swings most.
        const t = random.next() ** 1.5;
        const tickAt = at + (CHAIN_TICK.delayMs + t * chain.lengthMs) / 1000;
        const tickLevel = chain.gain * level * (1 - t * 0.8) * random.float(0.4, 1);
        noiseBurst(tickAt, vary(chain.hz), CHAIN_TICK.q, CHAIN_TICK.decayMs / 1000, tickLevel);
      }
    },
  };
}
