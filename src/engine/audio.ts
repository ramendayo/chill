import type { SceneSounds } from "./types";

export interface AudioOutputOptions {
  /**
   * Time to fade in or out when sound is switched, and to cross-fade between scenes, so
   * sound never starts or stops with a click.
   */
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
  /**
   * Plays these sounds from now on, cross-fading from the ones played before, which are
   * disposed once faded out. `undefined` fades to silence.
   */
  play(sounds: SceneSounds | undefined): void;
  /** Forwards the fixed step to the sounds being played while audio is actually running. */
  update(stepSeconds: number): void;
  dispose(): void;
}

/** One scene's sounds, mixed into the master through their own volume. */
interface Channel {
  readonly sounds: SceneSounds;
  readonly gain: GainNode;
}

/**
 * Owns the page's single `AudioContext`: the on/off switch, the master volume and the
 * scene being heard.
 *
 * There is one context for the whole page, not one per scene. A new context may only be
 * started from a user gesture (strictly so on iOS Safari), and a scene switch reaches
 * the audio only after the next scene has loaded, when that gesture may be over.
 *
 * The context is only created the first time sound is switched on, so a visitor who never
 * enables sound never gets an audio context (or a browser autoplay warning). While off, or
 * while the tab is hidden, the context is suspended after fading out, which also stops the
 * looping noise from using CPU.
 */
export function createAudioOutput(options: AudioOutputOptions): AudioOutput {
  const { fadeSeconds } = options;
  let isOn = false;
  let sounds: SceneSounds | undefined;
  let graph: { context: AudioContext; master: GainNode } | undefined;
  let channel: Channel | undefined;
  let suspendTimer: ReturnType<typeof setTimeout> | undefined;
  /** Channels fading out; disposed by their timer, or at once if the output is disposed. */
  const closing = new Map<Channel, ReturnType<typeof setTimeout>>();

  /** Ramps a gain from wherever it is now; works mid-fade as well. */
  const fadeTo = (gain: GainNode, context: AudioContext, target: number): void => {
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(target, now + fadeSeconds);
  };

  const openChannel = (context: AudioContext, master: GainNode, opened: SceneSounds, startLevel: number): Channel => {
    const gain = context.createGain();
    gain.gain.value = startLevel;
    gain.connect(master);
    for (const source of opened.sources) source.connect(context, gain);
    return { sounds: opened, gain };
  };

  const disposeChannel = (closed: Channel): void => {
    for (const source of closed.sounds.sources) source.dispose();
    closed.gain.disconnect();
  };

  const closeChannel = (context: AudioContext, closed: Channel): void => {
    fadeTo(closed.gain, context, 0);
    // Real time rather than audio time: if sound is off the context is suspended and its
    // clock stands still, but the master is silent then anyway.
    const timer = setTimeout(() => {
      closing.delete(closed);
      disposeChannel(closed);
    }, fadeSeconds * 1000 + 50);
    closing.set(closed, timer);
  };

  const ensureGraph = (): { context: AudioContext; master: GainNode } => {
    if (graph) return graph;
    const context = new AudioContext();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    // The master fades in, so the first channel can start at full level.
    if (sounds) channel = openChannel(context, master, sounds, sounds.volume);
    graph = { context, master };
    return graph;
  };

  const shouldPlay = (): boolean => isOn && document.visibilityState === "visible";

  /** Brings the actual audio in line with `isOn` and the tab's visibility. */
  const sync = (): void => {
    if (!graph) return;
    const { context, master } = graph;
    clearTimeout(suspendTimer);
    if (shouldPlay()) {
      context.resume().then(() => {
        // Switched off (or the tab hidden) before the context got going: it was not running
        // yet, so the branch below had nothing to stop. Now it is, and would play on.
        if (!shouldPlay()) sync();
      }).catch((error: unknown) => console.warn("Could not resume audio", error));
      fadeTo(master, context, 1);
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
    play(next) {
      if (next === sounds) return;
      sounds = next;
      // Before sound was ever switched on there is nothing to fade; ensureGraph picks up
      // `sounds` when it is.
      if (!graph) return;
      const { context, master } = graph;
      if (channel) closeChannel(context, channel);
      channel = next && openChannel(context, master, next, 0);
      if (channel) fadeTo(channel.gain, context, channel.sounds.volume);
    },
    update(stepSeconds) {
      if (!graph || !channel || graph.context.state !== "running") return;
      const audioTime = graph.context.currentTime;
      for (const source of channel.sounds.sources) source.update(stepSeconds, audioTime);
    },
    dispose() {
      document.removeEventListener("visibilitychange", sync);
      clearTimeout(suspendTimer);
      for (const [closed, timer] of closing) {
        clearTimeout(timer);
        disposeChannel(closed);
      }
      closing.clear();
      if (channel) disposeChannel(channel);
      channel = undefined;
      void graph?.context.close();
    },
  };
}
