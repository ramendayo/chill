import type { SceneDefinition } from "../../engine/types";

export const rainyWindow: SceneDefinition = {
  id: "rainy-window",
  assetDir: "assets/scenes/rainy-window",
  setup: () => ({
    // Back to front. Window lights, rain, droplets, steam and plant leaves are added
    // between these as their effects are implemented.
    layers: [
      { kind: "image", src: "outside.png" },
      { kind: "image", src: "room.png" },
      { kind: "toggle", id: "lamp", on: "glow_on.png", off: "glow_off.png", initiallyOn: true },
    ],
  }),
};
