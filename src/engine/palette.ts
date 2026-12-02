import type { PaletteIndex } from "./types";

/**
 * Packs an opaque colour the way an `ImageData` buffer viewed as `Uint32Array` stores it.
 * Byte order in memory is R, G, B, A, which reads as 0xAABBGGRR on little-endian
 * machines — i.e. every platform browsers run on today.
 */
export function packRgb(r: number, g: number, b: number): number {
  return ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

/** Transparent pixel in a layer buffer. Real colours are always opaque, so 0 never collides. */
export const TRANSPARENT = 0;

export class Palette {
  /** Packed colours, indexed by palette index. */
  readonly packed: Uint32Array;
  private readonly indexByPacked: Map<number, PaletteIndex>;

  constructor(readonly hexColors: readonly string[]) {
    this.packed = Uint32Array.from(hexColors, parseHexColor);
    this.indexByPacked = new Map(Array.from(this.packed, (color, index) => [color, index]));
  }

  color(index: PaletteIndex): number {
    const color = this.packed[index];
    if (color === undefined) {
      throw new RangeError(`Palette index ${index} is out of range (0..${this.packed.length - 1})`);
    }
    return color;
  }

  hex(index: PaletteIndex): string {
    const hex = this.hexColors[index];
    if (hex === undefined) {
      throw new RangeError(`Palette index ${index} is out of range (0..${this.hexColors.length - 1})`);
    }
    return hex;
  }

  contains(packedColor: number): boolean {
    return this.indexByPacked.has(packedColor);
  }

  /** Palette index of a packed colour, or `undefined` if it is not in the palette. */
  indexOf(packedColor: number): PaletteIndex | undefined {
    return this.indexByPacked.get(packedColor);
  }
}

function parseHexColor(hex: string): number {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) {
    throw new Error(`Invalid palette colour "${hex}" (expected #rrggbb)`);
  }
  const [, r, g, b] = match;
  return packRgb(parseInt(r!, 16), parseInt(g!, 16), parseInt(b!, 16));
}
