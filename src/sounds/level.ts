import type { Sound } from "../engine/types";

export interface LevelledSound extends Sound {
  /** Glides the sound's volume to `level` (1 = as created) over about `glideSeconds`. */
  setLevel(level: number): void;
}

/**
 * Puts a volume control in front of any Sound, so a scene can make one louder or softer
 * while it plays (a fire roaring up after being fed) without every Sound needing its own.
 */
export function withLevel(sound: Sound, glideSeconds: number): LevelledSound {
  let graph: { context: BaseAudioContext; gain: GainNode } | undefined;
  let level = 1;

  return {
    connect(context, output) {
      const gain = context.createGain();
      gain.gain.value = level;
      gain.connect(output);
      sound.connect(context, gain);
      graph = { context, gain };
    },
    update(stepSeconds, audioTime) {
      sound.update(stepSeconds, audioTime);
    },
    dispose() {
      sound.dispose();
      graph?.gain.disconnect();
      graph = undefined;
    },
    setLevel(value) {
      level = value;
      if (!graph) return;
      // setTargetAtTime approaches exponentially; a third of the glide as the time
      // constant gets most of the way there within `glideSeconds`.
      graph.gain.gain.setTargetAtTime(value, graph.context.currentTime, glideSeconds / 3);
    },
  };
}
