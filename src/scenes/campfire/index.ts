import { requirePoint, requireRect } from "../../engine/assets";
import type { SceneDefinition } from "../../engine/types";
import { createFlame } from "../../effects/flame";
import { createRisingParticles } from "../../effects/risingParticles";
import { createShootingStars } from "../../effects/shootingStars";
import { createTwinklingStars } from "../../effects/twinklingStars";
import { createCrickets } from "../../sounds/crickets";
import { createFireCrackle } from "../../sounds/fireCrackle";
import { withLevel } from "../../sounds/level";
import { createLogDrop } from "../../sounds/logDrop";
import { createNoiseBed } from "../../sounds/noiseBed";
import { createOwl } from "../../sounds/owl";
import { readCampfireMeta } from "./meta";
import { createSkewer } from "./skewer";
import { createStoking } from "./stoking";

// Palette indices (tools/scenes/campfire.py PAL).
const DIM_STAR = 4;
const SMOKE_LIGHT = 3;
const SMOKE_DARK = 2;
const EMBER = 6;
const FLAME_RED = 7;
const FLAME_ORANGE = 8;
const FLAME_YELLOW = 9;
const FLAME_CORE = 10;
const MOON = 5;
const NIGHT = 0;
const WOOD_DARK = 11;
const WOOD = 12;
const WOOD_LIT = 13;
const WOOD_BRIGHT = 14;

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

    // Every half minute or so, unannounced. Brief and silent, like the real thing: catching one
    // is a small reward for looking up from the fire.
    const shootingStars = createShootingStars({
      startArea: { x: 10, y: 4, w: 300, h: 40 },
      skyColors: scene.skyColors,
      // Bright head, fading through the dim stars' blue to the palest night tone.
      colors: [MOON, DIM_STAR, SMOKE_LIGHT],
      speed: { min: 110, max: 170 },
      distance: { min: 35, max: 70 },
      tailLength: 12,
      angleDegrees: { min: 15, max: 35 },
      gapSeconds: { min: 10, mean: 30 },
      seed: 26,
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

    // The fire's breathing roar: mostly low rumble with a soft "whoosh" above it, and fine
    // fizz from the embers. It swells quicker and deeper than rain, as flames flare and sink.
    const roar = withLevel(createNoiseBed({
      low: { gain: 0.38, cutoffHz: 220 },
      mid: { gain: 0.16, centerHz: 650, width: 1.5 },
      high: { gain: 0.03, cutoffHz: 5000 },
      grains: { gain: 0.35, ratePerSecond: 40, decayMs: 1.5, centerHz: 2500, width: 2 },
      muffleHz: 6000,
      swell: { depth: 0.3, intervalSeconds: 2.5 },
      seed: 31,
    }), 1.5);
    const crackle = createFireCrackle({
      gain: 0.6,
      ratePerSecond: 1.6,
      snaps: { min: 1, max: 6, withinMs: 120 },
      lowHz: 1500,
      highHz: 6000,
      decayMs: 6,
      pop: { chance: 0.12, pitch: 0.35, decay: 4, level: 1 },
      spread: 0.15,
      seed: 32,
    });
    // Two crickets off to either side in the grass, and a fainter, slower one further off.
    const crickets = createCrickets({
      gain: 0.04,
      voices: [
        { hz: 4300, pan: -0.6, chirpEverySeconds: 0.9 },
        { hz: 4700, pan: 0.5, chirpEverySeconds: 1.15 },
        { hz: 4050, pan: 0.1, chirpEverySeconds: 1.6 },
      ],
      pulses: 3,
      pulseMs: 14,
      gapMs: 20,
      jitter: 0.08,
      rest: { chance: 0.06, minSeconds: 3, maxSeconds: 8 },
      seed: 33,
    });
    // Now and then an owl calls from the woods off to the left, far enough away that only
    // the low "ホー" carries over the fire.
    const owl = createOwl({
      gain: 0.12,
      hz: 380,
      calls: [
        // "ホー、ホーホー"
        [
          { offsetSeconds: 0, durationSeconds: 0.55, pitch: 1, level: 1 },
          { offsetSeconds: 0.95, durationSeconds: 0.3, pitch: 1.03, level: 0.8 },
          { offsetSeconds: 1.35, durationSeconds: 0.6, pitch: 1, level: 0.9 },
        ],
        // "ホッ、ホー"
        [
          { offsetSeconds: 0, durationSeconds: 0.22, pitch: 1.04, level: 0.75 },
          { offsetSeconds: 0.4, durationSeconds: 0.7, pitch: 1, level: 1 },
        ],
      ],
      firstCall: { minSeconds: 6, maxSeconds: 15 },
      gap: { minSeconds: 18, maxSeconds: 45 },
      pan: -0.55,
      muffleHz: 1400,
      variation: 0.04,
      seed: 35,
    });

    // Feeding the fire: a log knocks onto the others, then it roars up and settles again.
    const logDrop = createLogDrop({
      gain: 0.5,
      knock: { hz: 110, drop: 0.3, decayMs: 160 },
      thud: { gain: 4, decayMs: 90 },
      variation: 0.12,
      seed: 34,
    });
    // A marshmallow on a stick, held out to the fire's left edge. It browns while held out
    // and, left too long, catches fire.
    const skewerOutTip = requirePoint(meta, "skewerOutTip");
    const skewer = createSkewer({
      base: requirePoint(meta, "skewerBase"),
      restTip: requirePoint(meta, "skewerRestTip"),
      outTip: skewerOutTip,
      swingSeconds: 0.5,
      // Golden around 6-9 s, charred after 12 s, alight at 14 s (sooner on a fed fire).
      secondsToBurn: 14,
      showSeconds: 2.5,
      eatenSeconds: 1.2,
      colors: {
        stick: WOOD_DARK,
        stickLit: WOOD_BRIGHT,
        // fresh (cream) -> golden -> toasted -> dark -> charred
        toast: [FLAME_CORE, FLAME_YELLOW, WOOD_BRIGHT, WOOD, WOOD_DARK],
        shade: new Map([
          // A fresh one's shadow is the cool blue of the moonlit night.
          [FLAME_CORE, MOON],
          [FLAME_YELLOW, WOOD_BRIGHT],
          [WOOD_BRIGHT, WOOD_LIT],
          [WOOD, WOOD_DARK],
          [WOOD_DARK, NIGHT],
        ]),
      },
      burnFlame: createFlame({
        origin: { x: skewerOutTip.x, y: skewerOutTip.y - 1 },
        halfWidth: 2,
        height: 7,
        colors: [FLAME_RED, FLAME_ORANGE, FLAME_YELLOW, FLAME_CORE],
        framesPerSecond: 12,
        riseSpeed: 20,
        seed: 25,
      }),
      onCatchFire: () => {
        // The sugar flares up with a little crackle.
        crackle.playSoon(0);
        crackle.playSoon(0.05);
      },
    });

    const stoking = createStoking({
      heatPerLog: 0.5,
      // About half a minute until the fire is back to how it was.
      settleSeconds: 10,
      // A poke only stirs the embers: a quick flare that is gone in a couple of seconds.
      flarePerPoke: 0.35,
      flareSeconds: 0.7,
      apply: (intensity) => {
        flame.setIntensity(intensity);
        sparks.setRateScale(1 + 4 * intensity);
        smoke.setRateScale(1 + 1.5 * intensity);
        crackle.setRateScale(1 + 3 * intensity);
        roar.setLevel(1 + 0.8 * intensity);
        skewer.setHeat(intensity);
      },
    });

    return {
      layers: [
        { kind: "image", src: "base.png" },
        // Right after the picture, so stars hidden behind trees are already covered by it.
        { kind: "effect", effect: stars },
        { kind: "effect", effect: shootingStars },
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
        // In front of the flame, so the marshmallow stays visible while held in it.
        { kind: "effect", effect: skewer },
        { kind: "effect", effect: sparks },
        { kind: "effect", effect: stoking },
      ],
      hotspots: [
        {
          id: "firewood",
          area: requireRect(meta, "firewood"),
          onClick: () => {
            stoking.stoke();
            // The new log lands on the embers and throws up a shower of sparks.
            sparks.burst(16);
            logDrop.play();
          },
        },
        {
          id: "fire",
          area: requireRect(meta, "fire"),
          onClick: () => {
            stoking.poke();
            // Stirred embers send up more sparks than a new log, but feed nothing.
            sparks.burst(24);
            // A short run of crackles, a little apart, as the embers shift.
            crackle.playSoon(0);
            crackle.playSoon(0.08);
          },
        },
        {
          id: "skewer",
          // Follows the stick as it moves; listed last so it wins where it overlaps the fire.
          get area() {
            return skewer.area;
          },
          onClick: () => skewer.click(),
        },
      ],
      sounds: {
        volume: 0.35,
        sources: [roar, crackle, crickets, owl, logDrop],
      },
      // Bottom-right corner, on the dark ground beyond the firelight.
      overlay: { position: { x: 306, y: 168 }, color: 5, dimColor: 3 },
    };
  },
};
