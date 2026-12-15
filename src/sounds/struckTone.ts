/** One sine of a struck or plucked metal sound, as a multiple of its pitch. */
export interface SinePartial {
  readonly ratio: number;
  readonly weight: number;
  /** Multiplies the ring time: overtones die away sooner than the fundamental. */
  readonly decayScale: number;
}

export interface StruckTone {
  readonly hz: number;
  readonly level: number;
  readonly at: number;
  /** How long the fundamental rings before it has died away. */
  readonly ringSeconds: number;
  readonly partials: readonly SinePartial[];
}

/**
 * A metal tine or bell, struck once: each partial jumps up within a few milliseconds and
 * fades away exponentially. Shared by the music box and the bell.
 */
export function playStruckTone(context: BaseAudioContext, output: AudioNode, tone: StruckTone): void {
  for (const partial of tone.partials) {
    const end = tone.at + tone.ringSeconds * partial.decayScale;
    const oscillator = context.createOscillator();
    oscillator.frequency.value = tone.hz * partial.ratio;
    const envelope = context.createGain();
    // A 2–3 ms rise keeps the strike crisp without clicking.
    envelope.gain.setValueAtTime(0, tone.at);
    envelope.gain.linearRampToValueAtTime(tone.level * partial.weight, tone.at + 0.0025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(envelope).connect(output);
    oscillator.start(tone.at);
    oscillator.stop(end + 0.01);
  }
}
