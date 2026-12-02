export interface LoopOptions {
  /** Simulation step in seconds. `update` always receives exactly this value. */
  readonly stepSeconds: number;
  update(stepSeconds: number): void;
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
 * `requestAnimationFrame` loop with a fixed simulation step, so motion speed does not
 * depend on the monitor's refresh rate (60 Hz, 120 Hz, ...).
 */
export function startLoop(options: LoopOptions): LoopHandle {
  const { stepSeconds, update, render } = options;
  let accumulator = 0;
  let previousTime: number | undefined;
  let frameRequest = 0;

  const frame = (timeMs: number): void => {
    const elapsed = previousTime === undefined ? 0 : (timeMs - previousTime) / 1000;
    previousTime = timeMs;
    accumulator += Math.min(elapsed, MAX_FRAME_SECONDS);

    while (accumulator >= stepSeconds) {
      update(stepSeconds);
      accumulator -= stepSeconds;
    }
    render();
    frameRequest = requestAnimationFrame(frame);
  };

  frameRequest = requestAnimationFrame(frame);
  return {
    stop() {
      cancelAnimationFrame(frameRequest);
    },
  };
}
