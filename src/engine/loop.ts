export interface LoopOptions {
  /** Simulation step in seconds. `update` always receives exactly this value. */
  readonly stepSeconds: number;
  update(stepSeconds: number): void;
  /** Called once at the start, then only after `update` has run. */
  render(): void;
}

export interface LoopHandle {
  stop(): void;
}

/**
 * Longest real-time gap simulated in one animation frame. After a background tab or a
 * debugger pause we skip ahead instead of running hundreds of catch-up steps at once.
 */
const MAX_FRAME_SECONDS = 0.25;

/**
 * How far frame times may be off the monitor's true rhythm: they wobble a little, and some
 * browsers round them to whole milliseconds. Taken at face value, a 60 Hz frame would now
 * and then come out just short of a step and the next one run two, which shows as a stutter.
 */
const FRAME_JITTER_SECONDS = 0.001;

/**
 * `requestAnimationFrame` loop with a fixed simulation step, so motion speed does not
 * depend on the monitor's refresh rate (60 Hz, 120 Hz, ...).
 */
export function startLoop(options: LoopOptions): LoopHandle {
  const { stepSeconds, update, render } = options;
  let accumulator = 0;
  let previousTime: number | undefined;
  let frameRequest = 0;
  // Nothing changes between steps, so on a faster monitor the frames without one would
  // only draw the same picture again.
  let needsRender = true;

  /** Real time that `steady` has left out so far (negative: added). */
  let leftOut = 0;

  /**
   * Evens out a frame time close to a whole number of half steps (30, 60 and 120 Hz), so
   * those monitors get the same number of steps every time. What that leaves out is made up
   * for once it comes to a whole step, so motion still keeps real time on any monitor.
   */
  const steady = (seconds: number): number => {
    const halfStep = stepSeconds / 2;
    const nearest = Math.round(seconds / halfStep) * halfStep;
    if (Math.abs(seconds - nearest) > FRAME_JITTER_SECONDS) return seconds;
    leftOut += seconds - nearest;
    if (Math.abs(leftOut) < stepSeconds) return nearest;
    const madeUp = nearest + leftOut;
    leftOut = 0;
    return madeUp;
  };

  const frame = (timeMs: number): void => {
    const elapsed = previousTime === undefined ? 0 : (timeMs - previousTime) / 1000;
    previousTime = timeMs;
    accumulator += steady(Math.min(elapsed, MAX_FRAME_SECONDS));

    // A step that is all but due runs now; the accumulator goes just below zero to make up for it.
    while (accumulator >= stepSeconds - FRAME_JITTER_SECONDS) {
      update(stepSeconds);
      accumulator -= stepSeconds;
      needsRender = true;
    }
    if (needsRender) {
      render();
      needsRender = false;
    }
    frameRequest = requestAnimationFrame(frame);
  };

  frameRequest = requestAnimationFrame(frame);
  return {
    stop() {
      cancelAnimationFrame(frameRequest);
    },
  };
}
