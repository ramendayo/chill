import type { SceneSounds } from "./types";

export interface AudioOutputOptions {
  /** Time to fade in or out when sound is switched, so it never starts or stops with a click. */
  readonly fadeSeconds: number;
}

export interface AudioOutput {
  /** What the user asked for; stays true while the tab is hidden and sound is paused. */
  readonly isOn: boolean;
  /**
   * Switches sound on or off. Browsers only allow audio to start from a user gesture, so
   * the first `setOn(true)` must be called from inside an input event handler.
   */
  setOn(on: boolean): void;
  /** Forwards the fixed step to the sounds while audio is actually playing. */
  update(stepSeconds: number): void;
  dispose(): void;
}

/**
 * Owns the `AudioContext` and the master volume for one scene.
 *
 * The context is only created the first time sound is switched on, so a visitor who never
 * enables sound never gets an audio context (or a browser autoplay warning). While off, or
 * while the tab is hidden, the context is suspended after fading out, which also stops the
 * looping noise from using CPU.
 */
export function createAudioOutput(sounds: SceneSounds, options: AudioOutputOptions): AudioOutput {
  const { fadeSeconds } = options;
  let isOn = false;
  let graph: { context: AudioContext; master: GainNode } | undefined;
  let suspendTimer: ReturnType<typeof setTimeout> | undefined;

  const ensureGraph = (): { context: AudioContext; master: GainNode } => {
    if (graph) return graph;
    const context = new AudioContext();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    for (const source of sounds.sources) source.connect(context, master);
    graph = { context, master };
    return graph;
  };

  /** Ramps the master volume from wherever it is now; works mid-fade as well. */
  const fadeTo = (master: GainNode, context: AudioContext, target: number): void => {
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(target, now + fadeSeconds);
  };

  const shouldPlay = (): boolean => isOn && document.visibilityState === "visible";

  /** Brings the actual audio in line with `isOn` and the tab's visibility. */
  const sync = (): void => {
    if (!graph) return;
    const { context, master } = graph;
    clearTimeout(suspendTimer);
    if (shouldPlay()) {
      context.resume().catch((error: unknown) => console.warn("Could not resume audio", error));
      fadeTo(master, context, sounds.volume);
    } else if (context.state === "running") {
      fadeTo(master, context, 0);
      // Suspend only after the fade has finished, unless sound was switched back on meanwhile.
      suspendTimer = setTimeout(() => {
        if (!shouldPlay()) void context.suspend();
      }, fadeSeconds * 1000 + 50);
    }
  };

  document.addEventListener("visibilitychange", sync);

  return {
    get isOn() {
      return isOn;
    },
    setOn(on) {
      isOn = on;
      if (on) ensureGraph();
      sync();
    },
    update(stepSeconds) {
      if (!graph || graph.context.state !== "running") return;
      const audioTime = graph.context.currentTime;
      for (const source of sounds.sources) source.update(stepSeconds, audioTime);
    },
    dispose() {
      document.removeEventListener("visibilitychange", sync);
      clearTimeout(suspendTimer);
      void graph?.context.close();
    },
  };
}
