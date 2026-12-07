import { isPoint } from "../../engine/assets";
import type { PaletteIndex, SceneMeta } from "../../engine/types";
import type { Star } from "../../effects/twinklingStars";

/** The parts of scene.json only this scene uses (see scene_meta in tools/scenes/campfire.py). */
export interface CampfireMeta {
  readonly stars: readonly Star[];
  readonly skyColors: ReadonlySet<PaletteIndex>;
}

export function readCampfireMeta(meta: SceneMeta): CampfireMeta {
  const fail = (what: string): never => {
    throw new Error(`campfire scene.json: ${what}; re-run tools/scene.py export campfire`);
  };
  const paletteSize = meta.palette.length;
  const isPaletteIndex = (value: unknown): value is PaletteIndex =>
    Number.isInteger(value) && (value as number) >= 0 && (value as number) < paletteSize;
  const isStar = (value: unknown): value is Star =>
    isPoint(value) && isPaletteIndex((value as Star & { readonly color?: unknown }).color);

  const { stars, skyColors } = meta;
  if (!Array.isArray(stars) || !stars.every(isStar)) fail("stars must be a list of {x, y, color}");
  if (!Array.isArray(skyColors) || !skyColors.every(isPaletteIndex)) fail("skyColors must be a list of palette indices");

  return {
    stars: stars as Star[],
    skyColors: new Set(skyColors as PaletteIndex[]),
  };
}
