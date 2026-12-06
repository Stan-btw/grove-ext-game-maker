import type { TileKind } from './PixelArt';

/**
 * Procedural world generator — biome-driven terrain, ISO-CORE style.
 *
 * Two independent noise fields drive the terrain:
 *   - `elevation`: height, used to carve water / beaches / highlands
 *   - `moisture`:  reserved for future biome variety (forest vs.
 *     desert vs. plains) — already sampled and passed to `classify()`
 *     so that adding new TileKinds later doesn't require touching the
 *     noise pipeline at all
 *
 * Currently only four TileKinds exist (grass / water / stone / sand),
 * so `classify()` only branches on elevation, but moisture is threaded
 * through end-to-end so extending the biome table is a one-function
 * change — see the comment on `classify` below.
 *
 * Implementation: seeded value-noise fractal Brownian motion (fBm),
 * not "true" Perlin gradient noise. Cheaper, zero dependencies, and
 * plenty smooth for tile-grid terrain at this scale. Swap in a
 * gradient-noise implementation later if you want more organic
 * coastlines (the `ValueNoise2D` class is the only thing to replace —
 * everything downstream just consumes `.fbm(x, y, octaves)`).
 */

export interface WorldGenOptions {
  /** Same seed → same world. Used for save/load and (later) for
   *  regenerating a chunk identically client- and server-side. */
  seed?: number;
  /** How many fBm octaves to sum. More = more detail, slower. */
  octaves?: number;
  /** Lower = smoother/larger landmasses, higher = noisier terrain. */
  frequency?: number;
  /** Elevation below this is water. Elevation ranges roughly [-1, 1]. */
  waterLevel?: number;
  /** Elevation band just above waterLevel that becomes sand/beach. */
  beachBand?: number;
  /** Elevation above this becomes stone (mountains/rock). */
  mountainLevel?: number;
  /** 0 = no island shaping, 1 = strong radial falloff toward water at
   *  the map edges (classic "survival game island"). Default gives a
   *  soft coastline instead of terrain abruptly cut off at the grid
   *  border. */
  islandStrength?: number;
}

const DEFAULTS: Required<WorldGenOptions> = {
  seed: 1337,
  octaves: 4,
  frequency: 0.08,
  waterLevel: -0.15,
  beachBand: 0.08,
  mountainLevel: 0.45,
  islandStrength: 0.6,
};

/** Deterministic PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeLattice(seed: number, size: number): Float32Array {
  const rand = mulberry32(seed);
  const lattice = new Float32Array(size * size);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rand() * 2 - 1;
  return lattice;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 2D value noise sampled from a wrapping lattice, bilinearly
 *  interpolated with a smoothstep easing curve. Returns roughly [-1, 1].
 *
 *  Exported so other systems that want the same "cheap natural-looking
 *  clustering" (e.g. `PropScatter`'s forest-patch/clearing noise) can
 *  reuse it instead of re-implementing value noise from scratch. */
export class ValueNoise2D {
  private readonly lattice: Float32Array;
  private readonly size: number;

  constructor(seed: number, latticeSize = 256) {
    this.size = latticeSize;
    this.lattice = makeLattice(seed, latticeSize);
  }

  private at(x: number, y: number): number {
    const s = this.size;
    const xi = ((x % s) + s) % s;
    const yi = ((y % s) + s) % s;
    return this.lattice[yi * s + xi]!;
  }

  sample(x: number, y: number): number {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = smoothstep(x - x0);
    const ty = smoothstep(y - y0);
    const a = this.at(x0, y0);
    const b = this.at(x0 + 1, y0);
    const c = this.at(x0, y0 + 1);
    const d = this.at(x0 + 1, y0 + 1);
    return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
  }

  /** Fractal Brownian motion: sum octaves at doubling frequency and
   *  halving amplitude for natural-looking terrain. */
  fbm(x: number, y: number, octaves: number): number {
    let amplitude = 1;
    let frequency = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += this.sample(x * frequency, y * frequency) * amplitude;
      norm += amplitude;
      amplitude *= 0.5;
      frequency *= 2;
    }
    return sum / norm;
  }
}

export interface GeneratedWorld {
  cols: number;
  rows: number;
  /** [gz][gx] — matches TileMap's row-major convention. */
  tiles: TileKind[][];
  /** Raw elevation field, exposed for spawn-point picking, prop
   *  placement (e.g. don't spawn trees on beaches), minimap, etc. */
  elevation: Float32Array;
}

/**
 * Generate a `cols` × `rows` tile grid of biomes.
 *
 * Classification (elevation-only for now — see file header):
 *   elevation < waterLevel                     → water
 *   waterLevel <= elevation < waterLevel+beach  → sand
 *   elevation > mountainLevel                   → stone
 *   otherwise                                   → grass
 */
export function generateWorld(
  cols: number,
  rows: number,
  opts: WorldGenOptions = {}
): GeneratedWorld {
  const o = { ...DEFAULTS, ...opts };
  const elevationNoise = new ValueNoise2D(o.seed, 256);
  const moistureNoise = new ValueNoise2D(o.seed ^ 0x9e3779b9, 256);

  const tiles: TileKind[][] = Array.from({ length: rows }, () => new Array<TileKind>(cols));
  const elevation = new Float32Array(cols * rows);

  const cx = (cols - 1) / 2;
  const cz = (rows - 1) / 2;
  const maxDist = Math.hypot(cx, cz);

  for (let gz = 0; gz < rows; gz++) {
    for (let gx = 0; gx < cols; gx++) {
      let e = elevationNoise.fbm(gx * o.frequency, gz * o.frequency, o.octaves);
      const m = moistureNoise.fbm(gx * o.frequency * 1.3, gz * o.frequency * 1.3, o.octaves);

      if (o.islandStrength > 0) {
        const d = Math.hypot(gx - cx, gz - cz) / maxDist; // 0 centre → 1 edge
        const falloff = Math.pow(d, 2) * o.islandStrength;
        e -= falloff;
      }

      elevation[gz * cols + gx] = e;
      tiles[gz]![gx] = classify(e, m, o);
    }
  }

  return { cols, rows, tiles, elevation };
}

/**
 * Elevation/moisture → TileKind. Split out from `generateWorld` so
 * adding a biome later (forest, desert, snow…) is a change to this
 * one function plus a new TileKind + texture, not a rewrite of the
 * noise pipeline. `moisture` is unused today (only 4 TileKinds exist)
 * but kept in the signature so callers don't change when that lands —
 * e.g. you'd later split the "grass" branch into forest/plains based
 * on `_moisture` crossing some threshold.
 */
function classify(elevation: number, _moisture: number, o: Required<WorldGenOptions>): TileKind {
  if (elevation < o.waterLevel) return 'water';
  if (elevation < o.waterLevel + o.beachBand) return 'sand';
  if (elevation > o.mountainLevel) return 'stone';
  return 'grass';
}
