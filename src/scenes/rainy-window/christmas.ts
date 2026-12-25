import { requireRect } from "../../engine/assets";
import type { Effect, Hotspot, SceneMeta, Sound } from "../../engine/types";
import { createBulbGlow } from "../../effects/bulbGlow";
import { createCandleFlame } from "../../effects/candleFlame";
import { createCocoaMarshmallows } from "../../effects/cocoaMarshmallows";
import { createOpeningMusicBox, type MusicBoxFigure } from "../../effects/openingMusicBox";
import { createSleighFlight } from "../../effects/sleighFlight";
import { createSnowGlobe } from "../../effects/snowGlobe";
import { createStringLights } from "../../effects/stringLights";
import { createTownLights } from "../../effects/townLights";
import { createBell } from "../../sounds/bell";
import { createMusicBox, createMusicBoxPlayer } from "../../sounds/musicBox";
import type { MusicBoxSong } from "../../sounds/musicBoxSong";
import { createSleighBells } from "../../sounds/sleighBells";
import { readChristmasMeta, readRainyWindowMeta } from "./meta";
import { MUSIC_BOX_PROGRAM } from "./musicBoxProgram";
import { SLEIGH_TEAM } from "./sleigh";

/** What only the Christmas look of the room has. */
export interface ChristmasDecor {
  /** Drawn over room.png: the bulbs, the globe's flakes and the candle flame sit on things it shows. */
  readonly effects: readonly Effect[];
  /** Drawn over outside.png, behind the falling snow: the buildings' illuminations and the sleigh. */
  readonly outsideEffects: readonly Effect[];
  readonly hotspots: readonly Hotspot[];
  readonly sounds: readonly Sound[];
  /** Told when the lamp is switched: with it off, the lights' glow takes over the room. */
  setLampOn(on: boolean): void;
  /** Told when the cocoa mug is clicked, so the marshmallows bob along with the steam. */
  onMugClick(): void;
}

export function createChristmasDecor(meta: SceneMeta): ChristmasDecor {
  const { bulbs, bulbDimColors, snowGlobe, candleFlame, townLights, musicBox: box, cocoaMarshmallows } =
    readChristmasMeta(meta);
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
    // Nothing out there is in the branches' green, so the garland and tree still catch it.
    window: { panes: room.panes, lighten: new Map([[15, 16]]) },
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

  // Now and then Santa's sleigh crosses the sky above the town, from one side of the
  // window to the other in about ten seconds, leaving golden sparkles that drift down.
  // The first comes soon after the room appears so it gets seen; after that it is rare.
  const highestRoof = Math.min(...townLights.flat().map((bulb) => bulb.y));
  const sleigh = createSleighFlight({
    team: SLEIGH_TEAM,
    span: { x0: room.glass.x, x1: room.glass.x + room.glass.w },
    // Even after its climb, below the garland swagging along the top of the window (down
    // to about 10 px into the glass); and, 9 px tall, well clear of the roofs and their
    // illuminations.
    entryTop: { min: room.glass.y + 16, max: highestRoof - 34 },
    climb: 4,
    speed: { min: 14, max: 18 },
    gallopFramesPerSecond: 6,
    rockSeconds: 1.6,
    firstFlightSeconds: { min: 15, max: 30 },
    gapSeconds: { min: 60, mean: 150 },
    sparkles: { everySeconds: 0.12, lifeSeconds: 1.6, fallPerSecond: 2, colors: [14, 13, 6] },
    seed: 40,
  });
  // Its harness bells: a high, quick jingle from far off through the glass, quieter than
  // the room's own bell and following the sleigh across from one side to the other.
  const sleighBells = createSleighBells({
    // Peaks near 0.09 mid-crossing (measured offline): under half the room's bell, so it
    // sounds far off but still carries over the music box.
    gain: 0.15,
    position: () => sleigh.position,
    panSpan: { x0: room.glass.x, x1: room.glass.x + room.glass.w },
    panDepth: 0.7,
    hz: { low: 3000, high: 4800 },
    partials: [
      { ratio: 1, weight: 1, decayScale: 1 },
      { ratio: 2.32, weight: 0.4, decayScale: 0.5 },
      { ratio: 4.25, weight: 0.2, decayScale: 0.3 },
    ],
    ringSeconds: 0.25,
    shakesPerSecond: 9,
    bellsPerShake: { min: 2, max: 4 },
    shakeSpreadSeconds: 0.03,
    muffleHz: 4000,
    followSeconds: 0.15,
    seed: 41,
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

  // Two plump marshmallows peeking over the mug's rim beside the candy cane, gently bobbing
  // and bouncing when the mug is clicked.
  const marshmallows = createCocoaMarshmallows({
    ...cocoaMarshmallows,
    colors: { top: 9, shade: 8 },
    ambient: { periodSeconds: { min: 3.2, max: 4.6 } },
    clickBounce: { amplitude: 2.2, frequencyHz: 1.4, decaySeconds: 0.85, staggerSeconds: 0.09 },
    seed: 42,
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

  // The music box on the desk in front of the window. Its look and its sound follow one
  // player, so the box opens and turns whether or not sound is on. It plays the songs in
  // turn, by itself now and then; a click plays the next one at once, also in place of one
  // already playing.
  const musicBoxPlayer = createMusicBoxPlayer({
    songs: MUSIC_BOX_PROGRAM.map((piece) => piece.song) as [MusicBoxSong, ...MusicBoxSong[]],
    tempoVariation: 0.04,
    // The lid's opening and the figure rising, so the first note comes as it starts to turn.
    leadInSeconds: 1,
    // The old figure sinking and the new one rising.
    switchLeadInSeconds: 0.8,
    // Wound up, a short breath between songs while the figures swap.
    loopGapSeconds: 2.5,
    firstPlay: { minSeconds: 4, maxSeconds: 8 },
    // A song takes 25–45 s; long quiet spells between keep it from becoming a loop.
    gap: { minSeconds: 40, maxSeconds: 75 },
    seed: 35,
  });
  // A steel tine is mostly its fundamental, with a bright overtone at about 6.3× (a clamped
  // bar's second mode) that gives the "ting" of the pluck and fades quickly.
  const musicBox = createMusicBox({
    // Measured offline at about 0.03 RMS while playing: a little under the rain's whole
    // mix, so the box sits in the background like the rain does in the other look.
    gain: 0.13,
    player: musicBoxPlayer,
    switchClick: { hz: 3200, level: 0.35, ringSeconds: 0.04 },
    winding: { hz: 2600, level: 0.25, ringSeconds: 0.03, ticks: 6, spacingSeconds: 0.05 },
    partials: [
      { ratio: 1, weight: 1, decayScale: 1 },
      { ratio: 2, weight: 0.05, decayScale: 0.5 },
      { ratio: 6.27, weight: 0.18, decayScale: 0.15 },
    ],
    ringSecondsAtA5: 1.8,
    // A third of the way in from the left, where it stands on the desk.
    pan: -0.35,
    muffleHz: 5000,
  });
  const musicBoxLook = createOpeningMusicBox({
    body: box,
    playingSong: () => musicBoxPlayer.playback?.songIndex,
    key: box.key,
    isWound: () => musicBoxPlayer.looping,
    // A slow half turn a second, as the spring unwinds.
    keyTurnsPerSecond: 0.5,
    figures: MUSIC_BOX_PROGRAM.map((piece) => piece.figure) as [MusicBoxFigure, ...MusicBoxFigure[]],
    lidHeight: { shut: 2, open: box.lidOpenHeight },
    openSeconds: 0.5,
    riseSeconds: 0.3,
    // One slow turn every 2.5 s, like a figure on a real box; it runs down over 1.5 s.
    turnsPerSecond: 0.4,
    windSeconds: 1.5,
    notes: { everySeconds: { min: 1.5, max: 3 }, risePerSecond: 4, lifeSeconds: 3.5 },
    colors: { wood: 11, woodLight: 12, lining: 7, liningShadow: 10, turntable: 13, note: 14, key: 13, keyShine: 14 },
    seed: 39,
  });
  // The player keeps time with the scene, so it is stepped along with the box's look.
  const musicBoxEffect: Effect = {
    update(step) {
      musicBoxPlayer.update(step);
      musicBoxLook.update(step);
    },
    draw: (frame) => musicBoxLook.draw(frame),
  };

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
  const musicBoxHotspot = {
    id: "musicBox",
    area: requireRect(meta, "musicBox"),
    onClick: () => {
      const switching = musicBoxPlayer.playback !== undefined;
      musicBoxPlayer.playNext();
      if (switching) musicBox.changeCylinder();
    },
  };
  // Winding the key sets the box looping through the songs; another click lets it run down.
  const musicBoxKeyHotspot = {
    id: "musicBoxKey",
    area: requireRect(meta, "musicBoxKey"),
    onClick: () => {
      musicBoxPlayer.setLooping(!musicBoxPlayer.looping);
      musicBox.turnKey(musicBoxPlayer.looping);
    },
  };

  return {
    // The glow first, so the bulbs stay on top of their own light.
    effects: [glow, lights, globe, candle, marshmallows, musicBoxEffect],
    outsideEffects: [town, sleigh],
    hotspots: [...lightHotspots, globeHotspot, candleHotspot, musicBoxHotspot, musicBoxKeyHotspot],
    sounds: [musicBox, bell, sleighBells],
    setLampOn: (on) => glow.setRoomDark(!on),
    onMugClick: () => marshmallows.bob(),
  };
}
