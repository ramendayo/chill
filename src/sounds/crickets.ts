import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { LOOKAHEAD_SECONDS } from "./randomEvents";

export interface CricketVoice {
  /** Pitch of the song; real field crickets sit around 4-5 kHz. */
  readonly hz: number;
  /** -1 (left) .. 1 (right). */
  readonly pan: number;
  /** Seconds from one chirp to the next. */
  readonly chirpEverySeconds: number;
}

export interface CricketsOptions {
  readonly gain: number;
  readonly voices: readonly CricketVoice[];
  /** Pulses in one chirp ("リリリ"), each `pulseMs` long with `gapMs` of silence after it. */
  readonly pulses: number;
  readonly pulseMs: number;
  readonly gapMs: number;
  /** How much each gap between chirps varies: 0.1 = ±10%. */
  readonly jitter: number;
  /** After any chirp, the chance a cricket goes quiet for a while, and for how long. */
  readonly rest: { readonly chance: number; readonly minSeconds: number; readonly maxSeconds: number };
  readonly seed: number;
}

interface VoiceState {
  readonly voice: CricketVoice;
  readonly output: StereoPannerNode;
  nextChirpAt: number;
}

/**
 * A few crickets in the grass. Unlike crackle, their chirps come at a nearly steady pace,
 * so each voice keeps its own rhythm (with a little jitter and the odd pause) instead of
 * firing at random moments.
 */
export function createCrickets(options: CricketsOptions): Sound {
  const { pulses, pulseMs, gapMs, jitter, rest } = options;
  const random = new Random(options.seed);
  let graph: { context: BaseAudioContext; bus: GainNode; voices: VoiceState[] } | undefined;

  const chirp = (context: BaseAudioContext, output: AudioNode, hz: number, at: number): void => {
    const pulse = pulseMs / 1000;
    const period = (pulseMs + gapMs) / 1000;
    const tone = context.createOscillator();
    tone.type = "sine";
    // Each chirp drifts a hair in pitch, as a real one does with the wing's speed.
    tone.frequency.value = hz * random.float(0.99, 1.01);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, at);
    for (let i = 0; i < pulses; i++) {
      const start = at + i * period;
      // Short ramps rather than jumps, so every pulse starts and ends without a click.
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(1, start + pulse * 0.3);
      envelope.gain.setValueAtTime(1, start + pulse * 0.7);
      envelope.gain.linearRampToValueAtTime(0, start + pulse);
    }
    tone.connect(envelope).connect(output);
    tone.start(at);
    tone.stop(at + pulses * period + 0.01);
  };

  return {
    connect(context, output) {
      const bus = context.createGain();
      bus.gain.value = options.gain;
      bus.connect(output);
      const voices = options.voices.map((voice) => {
        const panner = context.createStereoPanner();
        panner.pan.value = voice.pan;
        panner.connect(bus);
        // Start at different points in their rhythm, so they do not chirp in unison.
        return { voice, output: panner, nextChirpAt: context.currentTime + random.float(0, voice.chirpEverySeconds) };
      });
      graph = { context, bus, voices };
    },

    update(_stepSeconds, audioTime) {
      if (!graph) return;
      for (const state of graph.voices) {
        // After the context was suspended, carry on from now instead of catching up.
        state.nextChirpAt = Math.max(state.nextChirpAt, audioTime);
        while (state.nextChirpAt < audioTime + LOOKAHEAD_SECONDS) {
          chirp(graph.context, state.output, state.voice.hz, state.nextChirpAt);
          state.nextChirpAt += state.voice.chirpEverySeconds * random.float(1 - jitter, 1 + jitter);
          if (random.next() < rest.chance) state.nextChirpAt += random.float(rest.minSeconds, rest.maxSeconds);
        }
      }
    },

    dispose() {
      // Chirps already scheduled end within a fraction of a second.
      graph?.bus.disconnect();
      graph = undefined;
    },
  };
}
