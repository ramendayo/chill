import { requireRect } from "../../engine/assets";
import type { Effect, Hotspot, SceneMeta, Sound } from "../../engine/types";
import { createBulbGlow } from "../../effects/bulbGlow";
import { createCandleFlame } from "../../effects/candleFlame";
import { createSnowGlobe } from "../../effects/snowGlobe";
import { createStringLights } from "../../effects/stringLights";
import { createTownLights } from "../../effects/townLights";
import { createBell } from "../../sounds/bell";
import { createMusicBox } from "../../sounds/musicBox";
import { readChristmasMeta, readRainyWindowMeta } from "./meta";
import { SILENT_NIGHT, SILENT_NIGHT_BEATS } from "./silentNight";

/** What only the Christmas look of the room has. */
export interface ChristmasDecor {
  /** Drawn over room.png: the bulbs, the globe's flakes and the candle flame sit on things it shows. */
  readonly effects: readonly Effect[];
  /** Drawn over outside.png, behind the falling snow: the illuminations on the buildings. */
  readonly outsideEffects: readonly Effect[];
  readonly hotspots: readonly Hotspot[];
  readonly sounds: readonly Sound[];
  /** Told when the lamp is switched: with it off, the lights' glow takes over the room. */
  setLampOn(on: boolean): void;
}

export function createChristmasDecor(meta: SceneMeta): ChristmasDecor {
  const { bulbs, bulbDimColors, snowGlobe, candleFlame, townLights } = readChristmasMeta(meta);
  const room = readRainyWindowMeta(meta);

  // The garland's and the tree's bulbs, as one string (their order in scene.json).
  const lights = createStringLights({
    bulbs,
    dimColors: bulbDimColors,
    patterns: ["twinkle", "chase", "breathe"],
    chaseStepsPerSecond: 3,
    breatheSeconds: 4,
    // Slow, so the room stays calm: each bulb dips once every few seconds.
    twinklesPerSecond: { min: 0.15, max: 0.4 },
    seed: 32,
  });

  // With the lamp off, each lit bulb casts a small warm pool on the wall, floor and branches
  // around it, so the room's light comes from the lights and blinks with them.
  const glow = createBulbGlow({
    litBulbs: () => lights.litBulbs(),
    radius: 12,
    strength: 0.8,
    // Warm rather than one step up the blue-greys, which would read as a cold lamp: the
    // wall's dark blues turn to the dark brown, wood one step lighter, branches to the
    // highlight green, and the window frame and rug one grey lighter.
    lighten: new Map([
      [0, 10],
      [1, 10],
      [2, 10],
      [10, 11],
      [11, 12],
      [3, 4],
      [4, 5],
      [5, 6],
      [15, 16],
    ]),
    // The sky and town outside share the wall's colours but are far beyond the room's light.
    exclude: room.panes,
    // As long as the lamp's own fade, so one light hands over to the other.
    fadeSeconds: 0.5,
  });

  // Illuminations along the roofs and corners of the buildings outside. Far away, so they
  // twinkle more slowly than the room's lights and stay in the background; now and then
  // one building is switched off and back on, lighting up from one end.
  const town = createTownLights({
    strings: townLights,
    offColor: room.windowLightOffColor,
    twinklesPerSecond: { min: 0.08, max: 0.25 },
    relight: { gapSeconds: { min: 12, max: 25 }, darkSeconds: 1.2, bulbsPerSecond: 12 },
    seed: 38,
  });

  // The snow globe on the desk. Its water is thick, so a shake swirls the flakes for a
  // few seconds and they then slowly sink and settle.
  const globe = createSnowGlobe({
    ...snowGlobe,
    // Sized for a dome 20 px across inside: enough flakes to fill it after a shake, and
    // a sink slow enough that they take 10–15 seconds to reach the ground.
    flakeCount: 60,
    sinkSpeed: { min: 1, max: 2.2 },
    shakeSpeed: 28,
    dragPerSecond: 0.15,
    colors: [9, 9, 8],
    seed: 36,
  });

  // The candle on the desk: a small flame flickering at an uneven pace, faintly lighting
  // the wall and desk right around it. A click blows it out, another lights it again.
  const candle = createCandleFlame({
    base: candleFlame,
    colors: { core: 14, tip: 13, smoke: [6, 4] },
    // One step up the wall's blue-greys and the desk's wood; nothing else brightens.
    glow: { radius: 7, strength: 0.7, lighten: new Map([[1, 2], [2, 3], [3, 4], [10, 11], [11, 12]]) },
    flickerSeconds: { min: 0.06, max: 0.3 },
    smokeSeconds: 2.5,
    seed: 37,
  });

  // A small bell for the lights changing pattern: two quick strikes, "チリン". The partials
  // are those of a small round bell; the higher ones die away first.
  const bell = createBell({
    // Peaks near 0.2 (measured offline), like a click answered rather than an alarm.
    gain: 0.12,
    hz: 2200,
    partials: [
      { ratio: 1, weight: 1, decayScale: 1 },
      { ratio: 2.32, weight: 0.5, decayScale: 0.6 },
      { ratio: 4.25, weight: 0.25, decayScale: 0.35 },
      { ratio: 6.63, weight: 0.12, decayScale: 0.2 },
    ],
    ringSeconds: 0.9,
    strikes: { count: 2, spacingSeconds: 0.08, fade: 0.6 },
    variation: 0.04,
    seed: 34,
  });

  // The music box on the desk in front of the window, playing Silent Night now and then. A steel tine is
  // mostly its fundamental, with a bright overtone at about 6.3× (a clamped bar's second
  // mode) that gives the "ting" of the pluck and fades quickly.
  const musicBox = createMusicBox({
    // Measured offline at about 0.03 RMS while playing: a little under the rain's whole
    // mix, so the box sits in the background like the rain does in the other look.
    gain: 0.13,
    tune: SILENT_NIGHT,
    tuneBeats: SILENT_NIGHT_BEATS,
    // An eighth note; about 66 dotted quarters a minute, a slow lullaby.
    beatSeconds: 0.3,
    partials: [
      { ratio: 1, weight: 1, decayScale: 1 },
      { ratio: 2, weight: 0.05, decayScale: 0.5 },
      { ratio: 6.27, weight: 0.18, decayScale: 0.15 },
    ],
    ringSecondsAtA5: 1.8,
    firstPlay: { minSeconds: 4, maxSeconds: 8 },
    // The tune takes about 45 s; long quiet spells between keep it from becoming a loop.
    gap: { minSeconds: 40, maxSeconds: 75 },
    tempoVariation: 0.04,
    pan: -0.35,
    muffleHz: 5000,
    seed: 35,
  });

  // A click on the garland or the tree moves the lights on to their next blink pattern.
  const lightHotspots = ["tree", "garland"].map((id) => ({
    id,
    area: requireRect(meta, id),
    onClick: () => {
      lights.nextPattern();
      bell.play();
    },
  }));
  const globeHotspot = { id: "snowGlobe", area: requireRect(meta, "snowGlobe"), onClick: () => globe.shake() };
  const candleHotspot = { id: "candle", area: requireRect(meta, "candle"), onClick: () => candle.toggle() };

  return {
    // The glow first, so the bulbs stay on top of their own light.
    effects: [glow, lights, globe, candle],
    outsideEffects: [town],
    hotspots: [...lightHotspots, globeHotspot, candleHotspot],
    sounds: [musicBox, bell],
    setLampOn: (on) => glow.setRoomDark(!on),
  };
}
