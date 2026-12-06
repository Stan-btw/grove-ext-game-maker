import * as THREE from 'three';
import { gridToWorld, renderOrderForCell, type GridPos } from './IsoMath';
import { ValueNoise2D } from './WorldGen';
import { getPropAtlas, VARIANT_COUNT, type PropKind, type PropSprite } from './PropArt';
import type { TileMap } from './TileMap';

/**
 * PropScatter — decorates a generated TileMap with trees, rocks,
 * bushes and mushrooms.
 *
 *   Placement isn't uniform-random per cell: trees are gated by a
 *   second, low-frequency noise field ("forest noise") so they form
 *   patches with clearings between them, the way the reference
 *   screenshots look, rather than an even grey-noise scatter of
 *   individual trees. Rocks/bushes/mushrooms are simpler flat-density
 *   rolls since they don't need the same "clumping" read.
 *
 *   One prop per cell max: each eligible cell gets a single random
 *   draw that's bucketed into tree / bush / mushroom / rock / nothing,
 *   rather than independent rolls per kind — that would occasionally
 *   stack two props in one cell (a mushroom under a tree, say), which
 *   both looks wrong and complicates collision.
 */

export interface PropScatterOptions {
  seed?: number;
  /** Frequency of the forest-clustering noise. Lower = larger, more
   *  contiguous forest patches; higher = smaller, choppier clumps. */
  forestFrequency?: number;
  /** Base chance a cell inside a forest patch gets a tree (before the
   *  forest-noise multiplier is applied). */
  treeDensity?: number;
  rockDensity?: number;
  bushDensity?: number;
  mushroomDensity?: number;
  /** Cells within this radius of the spawn point are kept completely
   *  clear so the player never spawns wedged against a tree/rock. */
  clearRadius?: number;
}

const DEFAULTS: Required<PropScatterOptions> = {
  seed: 4242,
  forestFrequency: 0.06,
  treeDensity: 0.55,
  rockDensity: 0.025,
  bushDensity: 0.06,
  mushroomDensity: 0.015,
  clearRadius: 3,
};

/** Kinds that physically block the player. Trees (trunk) and rocks
 *  (boulder) are solid; bushes/mushrooms are low ground cover you can
 *  walk through/over — matches how these usually read in top-down/iso
 *  survival games (mushrooms in particular are typically walk-up-and-
 *  harvest, not obstacles). Flip this table if you want denser bushes
 *  to block too. */
const BLOCKING: Record<PropKind, boolean> = {
  tree: true,
  rock: true,
  bush: false,
  mushroom: false,
};

/** How wide (world units) each kind should render, before deriving
 *  height from the source art's aspect ratio. Tuned by eye against
 *  TILE_W = 1, not derived from any pixel-per-unit constant — these
 *  are placeholder-art proportions, adjust freely. */
const TARGET_WIDTH: Record<PropKind, number> = {
  tree: 1.0,
  rock: 0.55,
  bush: 0.55,
  mushroom: 0.28,
};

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

export interface PlacedProp {
  gx: number;
  gz: number;
  kind: PropKind;
  variant: number;
}

/**
 * Decide where props go. Pure function of the tile map + options — no
 * rendering here, so it's cheap to re-roll with different density
 * settings while you're tuning without touching THREE objects.
 */
export function scatterProps(
  map: TileMap,
  spawn: GridPos,
  opts: PropScatterOptions = {}
): PlacedProp[] {
  const o = { ...DEFAULTS, ...opts };
  const rand = mulberry32(o.seed);
  const forestNoise = new ValueNoise2D(o.seed, 256);
  const placed: PlacedProp[] = [];

  for (let gz = 0; gz < map.rows; gz++) {
    for (let gx = 0; gx < map.cols; gx++) {
      const dgx = gx - spawn.gx;
      const dgz = gz - spawn.gz;
      if (Math.hypot(dgx, dgz) < o.clearRadius) continue;

      const kind = map.get(gx, gz);
      if (!kind || kind === 'water') continue;

      // Forest-noise sample in [0, 1]; high = "inside a forest patch".
      const forest = (forestNoise.fbm(gx * o.forestFrequency, gz * o.forestFrequency, 3) + 1) / 2;

      let treeChance = 0;
      let rockChance = 0;
      let bushChance = 0;
      let mushroomChance = 0;

      if (kind === 'grass') {
        // Trees need forest > ~0.45 to appear at all, then scale up
        // to treeDensity — this is what actually carves the clearings
        // instead of just thinning an even scatter.
        const forestGate = Math.max(0, (forest - 0.45) / 0.55);
        treeChance = o.treeDensity * forestGate;
        bushChance = o.bushDensity;
        mushroomChance = o.mushroomDensity * (0.4 + forestGate); // mushrooms favour forest edges
        rockChance = o.rockDensity;
      } else if (kind === 'stone') {
        rockChance = o.rockDensity * 3; // rocky ground → more loose rocks
      }
      // sand: no props for now (could add driftwood/shells later)

      const roll = rand();
      let acc = 0;
      let chosen: PropKind | null = null;
      if (roll < (acc += treeChance)) chosen = 'tree';
      else if (roll < (acc += bushChance)) chosen = 'bush';
      else if (roll < (acc += mushroomChance)) chosen = 'mushroom';
      else if (roll < (acc += rockChance)) chosen = 'rock';

      if (!chosen) continue;
      const variant = Math.floor(rand() * VARIANT_COUNT[chosen]);
      placed.push({ gx, gz, kind: chosen, variant });
    }
  }

  return placed;
}

/**
 * PropLayer — owns the THREE.Group of prop sprites and answers
 * "is this cell blocked" for movement. Analogous to `TileMap`, but
 * static: props don't get edited cell-by-cell at runtime (yet — see
 * `removeAt` for the hook a future harvesting system would use).
 */
export class PropLayer {
  readonly group: THREE.Group;
  private readonly blocked = new Set<string>();
  private readonly sprites = new Map<string, THREE.Sprite>();

  constructor(placed: PlacedProp[]) {
    this.group = new THREE.Group();
    this.group.name = 'PropLayer';
    const atlas = getPropAtlas();

    for (const p of placed) {
      const key = cellKey(p.gx, p.gz);
      const art = atlas[p.kind][p.variant % atlas[p.kind].length]!;
      const sprite = this.buildSprite(p.kind, art);
      const w = gridToWorld(p.gx, p.gz);
      sprite.position.set(w.x, w.y, w.z);
      // Same layer (1) as the player sprite, so depth sort between
      // props and the player falls out of the shared `renderOrderForCell`
      // cell-based key instead of a fixed "always in front/behind"
      // offset — a tree the player walks behind correctly occludes
      // them, and vice versa. See the doc comment on
      // `renderOrderForCell` in IsoMath.ts.
      sprite.renderOrder = renderOrderForCell(p.gx, p.gz, 1);
      this.group.add(sprite);
      this.sprites.set(key, sprite);
      if (BLOCKING[p.kind]) this.blocked.add(key);
    }
  }

  isBlocked(gx: number, gz: number): boolean {
    return this.blocked.has(cellKey(gx, gz));
  }

  /** Remove whatever prop occupies (gx, gz), if any. Hook for a future
   *  "chop tree" / "mine rock" interaction — not wired to gameplay
   *  yet, just here so that system doesn't need to reach into
   *  PropLayer internals when it lands. */
  removeAt(gx: number, gz: number) {
    const key = cellKey(gx, gz);
    const sprite = this.sprites.get(key);
    if (!sprite) return;
    this.group.remove(sprite);
    this.sprites.delete(key);
    this.blocked.delete(key);
  }

  private buildSprite(kind: PropKind, art: PropSprite): THREE.Sprite {
    const material = new THREE.SpriteMaterial({
      map: art.texture,
      transparent: true,
      alphaTest: 0.5,
    });
    const sprite = new THREE.Sprite(material);
    const width = TARGET_WIDTH[kind];
    const height = width * (art.pixelH / art.pixelW);
    sprite.scale.set(width, height, 1);
    // Anchor at the bottom-centre of the sprite so it "stands on" its
    // grid cell instead of being centred through the ground — same
    // trick as the player sprite in Character.ts.
    sprite.center.set(0.5, 0);
    return sprite;
  }
}

function cellKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
}
