import { requirePoint, requireRect } from "../../engine/assets";
import type { Point, SceneDefinition } from "../../engine/types";
import { createDroplets } from "../../effects/droplets";
import { createRain } from "../../effects/rain";
import { createSteam } from "../../effects/steam";
import { createSwayingLeaves } from "../../effects/swayingLeaves";
import { createWindowLights } from "../../effects/windowLights";
import { createGlassTicks, createWaterDrops } from "../../sounds/glassTaps";
import { createRainBed } from "../../sounds/rainBed";
import { readRainyWindowMeta } from "./meta";

/**
 * tools/scene.py animates in frames shown for 90 ms each (the GIF's frame duration).
 * Timings below are written as "frames of scene.py" so they can be checked against it.
 */
const SCENE_PY_FRAME_SECONDS = 0.09;

export const rainyWindow: SceneDefinition = {
  id: "rainy-window",
  assetDir: "assets/scenes/rainy-window",
  setup: (meta) => {
    const scene = readRainyWindowMeta(meta);

    // scene.py render_frame: light j is off when (j * 7 + frame // 12) % 23 == 0
    const windowLights = createWindowLights({
      lights: scene.windowLights,
      offColor: scene.windowLightOffColor,
      stepSeconds: 12 * SCENE_PY_FRAME_SECONDS,
      stride: 7,
      cycle: 23,
    });

    // scene.py render_frame: 70 streaks falling 4-6 px per frame, drifting left by a third
    // of that, 4 px long (two bright pixels, two dim), the last one shifted 1 px left.
    const rain = createRain({
      area: scene.glass,
      dropCount: 70,
      fallSpeeds: [4 / SCENE_PY_FRAME_SECONDS, 5 / SCENE_PY_FRAME_SECONDS, 6 / SCENE_PY_FRAME_SECONDS],
      drift: -1 / 3,
      streakColors: [7, 7, 6, 6],
      lean: 1 / 3,
      seed: 7,
    });

    // scene.py render_frame: 14 droplets that cling or slide (0 / 0.5 / 1 px per frame),
    // trails of up to 6 px, and 60 condensation dots, all only visible against the sky.
    const droplets = createDroplets({
      panes: scene.panes,
      condensationArea: scene.glass,
      ambientCount: 14,
      ambientSlideSpeeds: [0, 0, 0.5 / SCENE_PY_FRAME_SECONDS, 0.5 / SCENE_PY_FRAME_SECONDS, 1 / SCENE_PY_FRAME_SECONDS],
      maxTrailLength: 6,
      condensationCount: 60,
      showsOver: new Set([5, 6]),
      colors: { body: 8, highlight: 9, rim: 7, trail: 7, condensation: 7 },
      // Clicked droplets: gather for a moment, then run down a little faster than the
      // quickest ambient droplet so the reaction is easy to notice.
      spawned: { poolSeconds: 1.2, slideSpeed: 1.2 / SCENE_PY_FRAME_SECONDS, maxCount: 40 },
      seed: 11,
    });

    // scene.py render_frame: two wisps 4 px apart, puffs every other phase of a 14-phase
    // cycle advancing 0.5 phase per frame, rising 1.6 px per phase, swaying ±2 px, and
    // fading white → light grey → grey as they rise.
    const steam = createSteam({
      origin: requirePoint(meta, "steam"),
      plumes: [
        { dx: -2, phaseOffset: 0, swayOffset: 0 },
        { dx: 2, phaseOffset: 7, swayOffset: 3 },
      ],
      cycleLength: 14,
      puffSpacing: 2,
      visiblePhases: 12,
      phasesPerSecond: 0.5 / SCENE_PY_FRAME_SECONDS,
      risePerPhase: 1.6,
      sway: { amplitude: 2, frequency: 0.6, phasesPerSecond: 0.2 / SCENE_PY_FRAME_SECONDS },
      colors: [
        { belowPhase: 5, color: 9 },
        { belowPhase: 9, color: 8 },
        { belowPhase: 12, color: 7 },
      ],
      fadeSeconds: 10,
    });

    // scene.py plant_leaves: five leaves swaying ±1.5 px at the tip over 48 frames.
    const plantLeaves = createSwayingLeaves({
      origin: requirePoint(meta, "plant"),
      leaves: [
        { side: -1, length: 22, lean: -6 },
        { side: 1, length: 24, lean: 6 },
        { side: -1, length: 16, lean: -10 },
        { side: 1, length: 18, lean: 10 },
        { side: 0, length: 26, lean: 1 },
      ],
      periodSeconds: 48 * SCENE_PY_FRAME_SECONDS,
      swayAmplitude: 1.5,
      curl: 4,
      colors: { leaf: 15, highlight: 16 },
      highlightSpacing: 3,
    });

    // Values chosen by ear with the rain sound prototype ("ザーザー", heavy steady rain).
    const rainBed = createRainBed({
      low: { gain: 0.6, cutoffHz: 400 },
      mid: { gain: 1, centerHz: 1500, width: 1.4 },
      high: { gain: 0.2, cutoffHz: 6000 },
      muffleHz: 6000,
      swell: { depth: 0.2, intervalSeconds: 5 },
      seed: 21,
    });
    // Many fine ticks with the occasional bigger "plip", also chosen with the prototype.
    const glassTicks = createGlassTicks({
      gain: 1,
      ratePerSecond: 45,
      lowHz: 2000,
      highHz: 5000,
      decayMs: 14,
      spread: 0.8,
      seed: 22,
    });
    const waterDrops = createWaterDrops({
      gain: 0.45,
      ratePerSecond: 3,
      lowHz: 1200,
      highHz: 3000,
      chirp: 0.7,
      decayMs: 40,
      spread: 0.8,
      seed: 23,
    });

    return {
      // Back to front.
      layers: [
        { kind: "image", src: "outside.png" },
        { kind: "effect", effect: windowLights },
        { kind: "effect", effect: rain },
        { kind: "effect", effect: droplets },
        { kind: "image", src: "room.png" },
        {
          kind: "toggle",
          id: "lamp",
          on: "glow_on.png",
          off: "glow_off.png",
          initiallyOn: true,
          transitionSeconds: 0.5,
        },
        { kind: "effect", effect: steam },
        { kind: "effect", effect: plantLeaves },
      ],
      hotspots: [
        // One per pane, so the mullions between them do not react.
        ...scene.panes.map((pane, index) => ({
          id: `glass-${index}`,
          area: pane,
          onClick: (point: Point) => {
            droplets.spawnAt(point);
          },
        })),
        // After the panes: the mug stands in front of the lower right pane and should win there.
        {
          id: "mug",
          area: requireRect(meta, "mug"),
          onClick: () => steam.puff(),
        },
        {
          id: "lamp",
          area: requireRect(meta, "lamp"),
          onClick: (_point, controls) => {
            const lamp = controls.toggle("lamp");
            lamp.set(!lamp.isOn);
          },
        },
      ],
      sounds: {
        // Mix level chosen with the rain sound prototype (masterGain).
        volume: 0.35,
        sources: [rainBed, glassTicks, waterDrops],
        // Bottom-right corner of the dark floor, away from everything in the scene.
        button: { position: { x: 306, y: 168 }, color: 6, mutedColor: 4 },
      },
    };
  },
};
