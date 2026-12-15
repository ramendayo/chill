import type { Effect, Rect, Sound } from "../../engine/types";
import { createRain } from "../../effects/rain";
import { createSnow } from "../../effects/snow";
import { createGlassTicks, createWaterDrops } from "../../sounds/glassTaps";
import { createNoiseBed } from "../../sounds/noiseBed";
import { SCENE_PY_FRAME_SECONDS } from "./meta";

/** What is falling outside the window, and what it sounds like. */
export interface Weather {
  /** Drawn behind room.png, clipped to the glass. */
  readonly effects: readonly Effect[];
  readonly sounds: readonly Sound[];
}

/** Heavy rain against the glass: the rainy room. */
export function createRainWeather(glass: Rect): Weather {
  // Heavy rain in two depths: many short, slower streaks far away, and fewer long, fast
  // ones close to the glass (counts sized for the 136×90 glass: about 70% of the area the
  // scene had before it pulled back to show the room). Both drift left by a third of
  // their fall like scene.py's rain, but are faster, longer, fainter, and slant along
  // their fall (scene.py's lean the other way), so they no longer match its preview GIF.
  // One step up the blue-grey ramp: buildings (4) and sky (5, 6). 7 is not in the map, so
  // where a near streak crosses a far one it stays at 7 instead of flaring brighter.
  const rainLighten = new Map([
    [4, 5],
    [5, 6],
    [6, 7],
  ]);
  const farRain = createRain({
    area: glass,
    dropCount: 85,
    fallSpeeds: [6 / SCENE_PY_FRAME_SECONDS, 7 / SCENE_PY_FRAME_SECONDS],
    drift: -1 / 3,
    length: { min: 5, max: 8 },
    taper: 0.5,
    lighten: rainLighten,
    seed: 7,
  });
  const nearRain = createRain({
    area: glass,
    dropCount: 42,
    fallSpeeds: [8 / SCENE_PY_FRAME_SECONDS, 9 / SCENE_PY_FRAME_SECONDS, 10 / SCENE_PY_FRAME_SECONDS],
    drift: -1 / 3,
    length: { min: 10, max: 16 },
    taper: 0.5,
    lighten: rainLighten,
    seed: 8,
  });

  // Values chosen by ear with the rain sound prototype: steady rain heard through the
  // glass, softly muffled, with a grainy patter on top.
  const rainBed = createNoiseBed({
    low: { gain: 0.35, cutoffHz: 180 },
    mid: { gain: 0.7, centerHz: 2890, width: 1 },
    high: { gain: 0.15, cutoffHz: 7000 },
    grains: { gain: 0.7, ratePerSecond: 150, decayMs: 2, centerHz: 3000, width: 1.5 },
    muffleHz: 2500,
    swell: { depth: 0.12, intervalSeconds: 6 },
    seed: 21,
  });
  // Light ticks on the glass with the occasional bigger "plip", also chosen with the prototype.
  const glassTicks = createGlassTicks({
    gain: 0.5,
    ratePerSecond: 12,
    lowHz: 2500,
    highHz: 6000,
    decayMs: 18,
    spread: 0.7,
    seed: 22,
  });
  const waterDrops = createWaterDrops({
    gain: 0.2,
    ratePerSecond: 2,
    lowHz: 1100,
    highHz: 1850,
    chirp: 0.6,
    decayMs: 45,
    spread: 0.8,
    seed: 23,
  });

  return { effects: [farRain, nearRain], sounds: [rainBed, glassTicks, waterDrops] };
}

/**
 * Snow drifting down past the window and piling up on the sill outside: the room at
 * Christmas. Slow and swaying where the rain is fast and straight, and all but silent.
 */
export function createSnowWeather(glass: Rect): Weather {
  const snow = createSnow({
    area: glass,
    layers: [
      // Far flakes: single pale pixels, slow. Near ones: 2×2 white, a little quicker.
      { count: 60, fallSpeed: { min: 6, max: 10 }, size: 1, color: 8 },
      { count: 22, fallSpeed: { min: 11, max: 16 }, size: 2, color: 9 },
    ],
    sway: { amplitude: { min: 1, max: 3 }, periodSeconds: { min: 2.5, max: 5 } },
    drift: -0.15,
    // About ten flakes land a second, so the sill takes several minutes to fill: slow
    // enough to notice only on coming back to it.
    pile: { initialHeight: 2, maxHeight: 7, grain: 0.12, colors: { surface: 9, body: 8 } },
    seed: 31,
  });
  // Falling snow makes no sound; what is left is the hush of a quiet room at night: a low,
  // soft rumble that slowly breathes, with nothing bright in it. About a third of the
  // rain's level (measured offline), so the music box carries the scene.
  const hush = createNoiseBed({
    low: { gain: 0.13, cutoffHz: 150 },
    mid: { gain: 0.02, centerHz: 500, width: 1.5 },
    high: { gain: 0, cutoffHz: 7000 },
    grains: { gain: 0, ratePerSecond: 1, decayMs: 2, centerHz: 3000, width: 1.5 },
    muffleHz: 900,
    swell: { depth: 0.25, intervalSeconds: 9 },
    seed: 33,
  });
  return { effects: [snow], sounds: [hush] };
}
