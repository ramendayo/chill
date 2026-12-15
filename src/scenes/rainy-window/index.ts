import { requirePoint, requireRect } from "../../engine/assets";
import type { Hotspot, LayerSpec, PaletteIndex, Point, SceneDefinition, SceneMeta } from "../../engine/types";
import { createDroplets } from "../../effects/droplets";
import { createPullChain } from "../../effects/pullChain";
import { createSteam } from "../../effects/steam";
import { createStringLights, type StringLights } from "../../effects/stringLights";
import { createSwayingLeaves } from "../../effects/swayingLeaves";
import { createWindowLights } from "../../effects/windowLights";
import { createLampSwitch } from "../../sounds/lampSwitch";
import { readChristmasMeta, readRainyWindowMeta, SCENE_PY_FRAME_SECONDS } from "./meta";
import { createRainWeather, createSnowWeather } from "./weather";

type RoomLook = "rainy" | "christmas";

interface RainyRoomOptions {
  readonly id: string;
  readonly look: RoomLook;
  /** The look the calendar switches to: the rainy room and its Christmas variant swap. */
  readonly calendarSwitchesTo: string;
}

/** Palette slots whose role differs between the looks (see tools/scenes/rainy_window_christmas.py). */
interface LookColors {
  /** Droplet rims and trails, and condensation: a little lighter than the sky behind. */
  readonly onGlass: PaletteIndex;
  /**
   * The end of the steam and the chain's shading. Slot 7 in the rainy room, but that is
   * red at Christmas (the room hardly used it, so the decorations get it).
   */
  readonly faint: PaletteIndex;
  /** The sky seen through the glass: a rainy evening, or a snowy night at Christmas. */
  readonly sky: ReadonlySet<PaletteIndex>;
}

const LOOK_COLORS: Readonly<Record<RoomLook, LookColors>> = {
  rainy: { onGlass: 7, faint: 7, sky: new Set([5, 6]) },
  // The night sky shares its darkest slot with the nearest buildings, so droplets show
  // against those too: still only ever on the glass.
  christmas: { onGlass: 4, faint: 6, sky: new Set([1, 3]) },
};

/**
 * The room as both looks share it. The Christmas variant has its own palette and layer
 * PNGs (tools/scenes/rainy_window_christmas.py) but keeps every position and, apart from
 * `LOOK_COLORS`, every palette slot's role, so the same effect settings serve both. What
 * differs is the weather outside and, at Christmas, the fairy lights.
 */
function createRainyRoom({ id, look, calendarSwitchesTo }: RainyRoomOptions): SceneDefinition {
  return {
    id,
    assetDir: `assets/scenes/${id}`,
    setup: (meta) => {
      const scene = readRainyWindowMeta(meta);
      const colors = LOOK_COLORS[look];
      const weather = look === "rainy" ? createRainWeather(scene.glass) : createSnowWeather(scene.glass);
      const fairyLights = look === "christmas" ? createFairyLights(meta) : undefined;

      // scene.py render_frame: light j is off when (j * 7 + frame // 12) % 23 == 0
      const windowLights = createWindowLights({
        lights: scene.windowLights,
        offColor: scene.windowLightOffColor,
        stepSeconds: 12 * SCENE_PY_FRAME_SECONDS,
        stride: 7,
        cycle: 23,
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
        showsOver: colors.sky,
        colors: {
          body: 8,
          highlight: 9,
          rim: colors.onGlass,
          trail: colors.onGlass,
          condensation: colors.onGlass,
        },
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
          { belowPhase: 12, color: colors.faint },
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
          lit: { link: 8, linkDark: colors.faint, knob: 13 },
          unlit: { link: 6, linkDark: 5, knob: 11 },
        },
        initiallyLit: true,
        pull: { depth: 3, downSeconds: 0.08, holdSeconds: 0.06, returnSeconds: 0.15 },
        swing: { amplitude: 1.5, periodSeconds: 0.8, decaySeconds: 0.7 },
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
          ...weather.effects.map((effect): LayerSpec => ({ kind: "effect", effect })),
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
          // The bulbs sit on the garland and tree in room.png and light up whatever the lamp does.
          ...(fairyLights ? [{ kind: "effect", effect: fairyLights } satisfies LayerSpec] : []),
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
          // Last, so the garland wins over the top of the panes it hangs across.
          ...(fairyLights ? fairyLightHotspots(meta, fairyLights) : []),
        ],
        sounds: {
          // Mix level chosen with the rain sound prototype (masterGain).
          volume: 0.35,
          sources: [...weather.sounds, lampSwitch],
        },
        // Bottom-right corner of the dark floor, away from everything in the scene.
        overlay: { position: { x: 306, y: 168 }, color: 6, dimColor: 4 },
      };
    },
  };
}

/** The garland's and the tree's bulbs, as one string (their order in scene.json). */
function createFairyLights(meta: SceneMeta): StringLights {
  const { bulbs, bulbDimColors } = readChristmasMeta(meta);
  return createStringLights({
    bulbs,
    dimColors: bulbDimColors,
    patterns: ["twinkle", "chase", "breathe"],
    chaseStepsPerSecond: 3,
    breatheSeconds: 4,
    // Slow, so the room stays calm: each bulb dips once every few seconds.
    twinklesPerSecond: { min: 0.15, max: 0.4 },
    seed: 32,
  });
}

/** A click on the garland or the tree moves the lights on to their next blink pattern. */
function fairyLightHotspots(meta: SceneMeta, lights: StringLights): Hotspot[] {
  return ["tree", "garland"].map((id) => ({
    id,
    area: requireRect(meta, id),
    onClick: () => lights.nextPattern(),
  }));
}

export const rainyWindowChristmas = createRainyRoom({
  id: "rainy-window-christmas",
  look: "christmas",
  calendarSwitchesTo: "rainy-window",
});

export const rainyWindow: SceneDefinition = {
  ...createRainyRoom({ id: "rainy-window", look: "rainy", calendarSwitchesTo: rainyWindowChristmas.id }),
  variants: [rainyWindowChristmas],
};
