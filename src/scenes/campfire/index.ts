import type { SceneDefinition } from "../../engine/types";

export const campfire: SceneDefinition = {
  id: "campfire",
  assetDir: "assets/scenes/campfire",
  setup: () => ({
    layers: [
      { kind: "image", src: "base.png" },
      // Firelight on the ground, tent, stones and trees. It never goes out; the flicker
      // keeps dropping a share of the lit pixels back to the dim picture. Deeper and
      // quicker than the lamp's, since a fire is far less steady than a bulb.
      {
        kind: "toggle",
        id: "firelight",
        on: "glow_on.png",
        off: "glow_off.png",
        initiallyOn: true,
        transitionSeconds: 0,
        flicker: { depth: 0.35, periodSeconds: 1.6 },
      },
    ],
    hotspots: [],
    // Bottom-right corner, on the dark ground beyond the firelight.
    overlay: { position: { x: 306, y: 168 }, color: 5, dimColor: 3 },
  }),
};
