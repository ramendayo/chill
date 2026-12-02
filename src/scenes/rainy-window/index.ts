import { requireRect } from "../../engine/assets";
import type { Point, SceneDefinition } from "../../engine/types";
import { createDroplets } from "../../effects/droplets";
import { createRain } from "../../effects/rain";
import { createWindowLights } from "../../effects/windowLights";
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

    return {
      // Back to front. Steam and plant leaves are added on top as their effects are implemented.
      layers: [
        { kind: "image", src: "outside.png" },
        { kind: "effect", effect: windowLights },
        { kind: "effect", effect: rain },
        { kind: "effect", effect: droplets },
        { kind: "image", src: "room.png" },
        { kind: "toggle", id: "lamp", on: "glow_on.png", off: "glow_off.png", initiallyOn: true },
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
        {
          id: "lamp",
          area: requireRect(meta, "lamp"),
          onClick: (_point, controls) => {
            const lamp = controls.toggle("lamp");
            lamp.set(!lamp.isOn);
          },
        },
      ],
    };
  },
};
