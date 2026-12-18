/**
 * Small seeded random number generator (mulberry32).
 *
 * Effects use a fixed seed so the scene looks the same on every load, which keeps
 * visual checks repeatable; it is not meant for anything security-related.
 */
export class Random {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform float in [min, max). */
  float(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Uniform integer in [min, max], both ends included (like Python's randint). */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /**
   * Exponentially distributed, averaging `mean`: the gaps between events that come
   * unannounced (a Poisson process), mostly short with now and then a long one.
   */
  exponential(mean: number): number {
    return -Math.log(1 - this.next()) * mean;
  }

  pick<T>(items: readonly [T, ...T[]]): T {
    return items[Math.floor(this.next() * items.length)] ?? items[0];
  }
}

/** Modulo that is always non-negative, for wrapping positions around an area. */
export function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}
