import { requirePoint, requireRect } from "../../engine/assets";
import type { Point, SceneDefinition } from "../../engine/types";
import { createDroplets } from "../../effects/droplets";
import { createPullChain } from "../../effects/pullChain";
import { createRain } from "../../effects/rain";
import { createSteam } from "../../effects/steam";
import { createSwayingLeaves } from "../../effects/swayingLeaves";
import { createWindowLights } from "../../effects/windowLights";
import { createGlassTicks, createWaterDrops } from "../../sounds/glassTaps";
import { createLampSwitch } from "../../sounds/lampSwitch";
import { createNoiseBed } from "../../sounds/noiseBed";
import { readRainyWindowMeta } from "./meta";

/**
 * tools/scene.py animates in frames shown for 90 ms each (the GIF's frame duration).
 * Timings below are written as "frames of scene.py" so they can be checked against it.
 */
const SCENE_PY_FRAME_SECONDS = 0.09;

interface RainyRoomOptions {
  readonly id: string;
  /** The look the calendar switches to: the rainy room and its Christmas variant swap. */
  readonly calendarSwitchesTo: string;
}

/**
 * The room as both looks share it. The Christmas variant has its own palette and layer
 * PNGs (tools/scenes/rainy_window_christmas.py) but keeps every palette slot's role and
 * every position, so the same effect settings serve both.
 */
function createRainyRoom({ id, calendarSwitchesTo }: RainyRoomOptions): SceneDefinition {
  return {
    id,
    assetDir: `assets/scenes/${id}`,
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

      // Heavy rain in two depths: many short, slower streaks far away, and fewer long, fast
      // ones close to the glass (counts sized for the 136×90 glass: about 70% of the area the
      // scene had before it pulled back to show the room). Both drift left by a third of their fall like scene.py's
      // rain, but are faster, longer, fainter, and slant along their fall (scene.py's lean
      // the other way), so they no longer match its preview GIF.
      // One step up the blue-grey ramp: buildings (4) and sky (5, 6). 7 is not in the map, so
      // where a near streak crosses a far one it stays at 7 instead of flaring brighter.
      const rainLighten = new Map([
        [4, 5],
        [5, 6],
        [6, 7],
      ]);
      const farRain = createRain({
        area: scene.glass,
        dropCount: 85,
        fallSpeeds: [6 / SCENE_PY_FRAME_SECONDS, 7 / SCENE_PY_FRAME_SECONDS],
        drift: -1 / 3,
        length: { min: 5, max: 8 },
        taper: 0.5,
        lighten: rainLighten,
        seed: 7,
      });
      const nearRain = createRain({
        area: scene.glass,
        dropCount: 42,
        fallSpeeds: [8 / SCENE_PY_FRAME_SECONDS, 9 / SCENE_PY_FRAME_SECONDS, 10 / SCENE_PY_FRAME_SECONDS],
        drift: -1 / 3,
        length: { min: 10, max: 16 },
        taper: 0.5,
        lighten: rainLighten,
        seed: 8,
      });

      // scene.py render_frame: droplets that cling or slide (0 / 0.5 / 1 px per frame), trails
      // of up to 6 px, and condensation dots, all only visible against the sky. scene.py has
      // 14 and 60 of them; these are scaled down with the smaller glass.
      const droplets = createDroplets({
        panes: scene.panes,
        condensationArea: scene.glass,
        ambientCount: 10,
        ambientSlideSpeeds: [0, 0, 0.5 / SCENE_PY_FRAME_SECONDS, 0.5 / SCENE_PY_FRAME_SECONDS, 1 / SCENE_PY_FRAME_SECONDS],
        maxTrailLength: 6,
        condensationCount: 42,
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

      // scene.py draw_pull_chain: beads alternating two shades, a 2×3 knob, brighter while
      // the lamp is on. Pulling it out 3 px and the swing after it are the web version's own.
      const pullChain = createPullChain({
        top: requirePoint(meta, "pullChainTop"),
        knob: requirePoint(meta, "pullChainKnob"),
        knobSize: { w: 2, h: 3 },
        colors: {
          lit: { link: 8, linkDark: 7, knob: 13 },
          unlit: { link: 6, linkDark: 5, knob: 11 },
        },
        initiallyLit: true,
        pull: { depth: 3, downSeconds: 0.08, holdSeconds: 0.06, returnSeconds: 0.15 },
        swing: { amplitude: 1.5, periodSeconds: 0.8, decaySeconds: 0.7 },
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
      // The lamp's pull switch: a ringing "カチッ" and the chain settling, chosen with the
      // lamp switch prototype. The faint knock and ±15% variation keep repeated clicks from
      // sounding pasted in.
      const lampSwitch = createLampSwitch({
        gain: 0.78,
        variation: 0.15,
        click: { hz: 5540, q: 15, decayMs: 34, gain: 1.5 },
        body: { hz: 100, drop: 0.05, decayMs: 10, gain: 0.05 },
        chain: { ticks: 8, lengthMs: 285, hz: 5500, gain: 0.25 },
        off: { pitch: 0.9, level: 0.9 },
        seed: 24,
      });

      return {
        // Back to front.
        layers: [
          { kind: "image", src: "outside.png" },
          { kind: "effect", effect: windowLights },
          { kind: "effect", effect: farRain },
          { kind: "effect", effect: nearRain },
          { kind: "effect", effect: droplets },
          { kind: "image", src: "room.png" },
          {
            kind: "toggle",
            id: "lamp",
            on: "glow_on.png",
            off: "glow_off.png",
            initiallyOn: true,
            transitionSeconds: 0.5,
            // At most about 5 of every 16 lit pixels dim at once: clearly breathing, but
            // still short of reading as a faulty bulb.
            flicker: { depth: 0.32, periodSeconds: 4 },
          },
          { kind: "effect", effect: pullChain },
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
            id: "calendar",
            area: requireRect(meta, "calendar"),
            onClick: (_point, controls) => controls.switchScene(calendarSwitchesTo),
          },
          {
            id: "lamp",
            area: requireRect(meta, "lamp"),
            onClick: (_point, controls) => {
              const lamp = controls.toggle("lamp");
              lamp.set(!lamp.isOn);
              pullChain.setLit(lamp.isOn);
              pullChain.pull();
              lampSwitch.play(lamp.isOn);
            },
          },
        ],
        sounds: {
          // Mix level chosen with the rain sound prototype (masterGain).
          volume: 0.35,
          sources: [rainBed, glassTicks, waterDrops, lampSwitch],
        },
        // Bottom-right corner of the dark floor, away from everything in the scene.
        overlay: { position: { x: 306, y: 168 }, color: 6, dimColor: 4 },
      };
    },
  };
}

export const rainyWindowChristmas = createRainyRoom({
  id: "rainy-window-christmas",
  calendarSwitchesTo: "rainy-window",
});

export const rainyWindow: SceneDefinition = {
  ...createRainyRoom({ id: "rainy-window", calendarSwitchesTo: rainyWindowChristmas.id }),
  variants: [rainyWindowChristmas],
};
