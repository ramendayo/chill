import { requirePoint } from "../../engine/assets";
import type { SceneDefinition } from "../../engine/types";
import { createFlame } from "../../effects/flame";
import { createRisingParticles } from "../../effects/risingParticles";
import { createTwinklingStars } from "../../effects/twinklingStars";
import { readCampfireMeta } from "./meta";

// Palette indices (tools/scenes/campfire.py PAL).
const DIM_STAR = 4;
const SMOKE_LIGHT = 3;
const SMOKE_DARK = 2;
const EMBER = 6;
const FLAME_RED = 7;
const FLAME_ORANGE = 8;
const FLAME_YELLOW = 9;
const FLAME_CORE = 10;

export const campfire: SceneDefinition = {
  id: "campfire",
  assetDir: "assets/scenes/campfire",
  setup: (meta) => {
    const scene = readCampfireMeta(meta);
    const fire = requirePoint(meta, "fire");
    // Flames stand on the logs, a little above the centre of the ember bed.
    const flameBase = { x: fire.x, y: fire.y - 1 };

    const stars = createTwinklingStars({
      stars: scene.stars,
      skyColors: scene.skyColors,
      dimColor: DIM_STAR,
      cyclesPerSecond: { min: 0.05, max: 0.25 },
      seed: 21,
    });

    // Behind the flames: starts at their tips and drifts off slowly to the right.
    const smoke = createRisingParticles({
      origin: { x: fire.x, y: fire.y - 24 },
      spread: 3,
      perSecond: 5,
      lifeSeconds: { min: 5, max: 9 },
      riseSpeed: { min: 6, max: 10 },
      drift: 1.5,
      wander: { amplitude: 2, cyclesPerSecond: 0.15 },
      size: 2,
      colors: [
        { belowAge: 0.4, color: SMOKE_LIGHT },
        { belowAge: 1, color: SMOKE_DARK },
      ],
      fadeOut: true,
      seed: 22,
    });

    const flame = createFlame({
      origin: flameBase,
      halfWidth: 10,
      height: 30,
      colors: [FLAME_RED, FLAME_ORANGE, FLAME_YELLOW, FLAME_CORE],
      framesPerSecond: 12,
      riseSpeed: 28,
      seed: 23,
    });

    // In front of the flames: a few sparks at a time, cooling from yellow to a dull ember.
    const sparks = createRisingParticles({
      origin: { x: fire.x, y: fire.y - 6 },
      spread: 6,
      perSecond: 3,
      lifeSeconds: { min: 0.8, max: 2.2 },
      riseSpeed: { min: 18, max: 40 },
      drift: 2,
      wander: { amplitude: 3, cyclesPerSecond: 0.8 },
      size: 1,
      colors: [
        { belowAge: 0.25, color: FLAME_YELLOW },
        { belowAge: 0.55, color: FLAME_ORANGE },
        { belowAge: 0.85, color: FLAME_RED },
        { belowAge: 1, color: EMBER },
      ],
      fadeOut: false,
      seed: 24,
    });

    return {
      layers: [
        { kind: "image", src: "base.png" },
        // Right after the picture, so stars hidden behind trees are already covered by it.
        { kind: "effect", effect: stars },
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
        { kind: "effect", effect: smoke },
        { kind: "effect", effect: flame },
        { kind: "effect", effect: sparks },
      ],
      hotspots: [],
      // Bottom-right corner, on the dark ground beyond the firelight.
      overlay: { position: { x: 306, y: 168 }, color: 5, dimColor: 3 },
    };
  },
};
