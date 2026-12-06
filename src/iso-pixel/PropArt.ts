import * as THREE from 'three';
import { makeCrispTexture } from './PixelArt';

/**
 * Procedural pixel-art prop generator — trees, rocks, bushes, mushrooms.
 *
 *   Same "zero-asset demo" philosophy as `PixelArt.ts`'s tile/character
 *   generators: everything is drawn on a 2D canvas at load time and
 *   promoted to a THREE.CanvasTexture, so `PropScatter` can decorate
 *   the world with no art pack required.
 *
 *   This is a placeholder art style, not a finished look — the goal
 *   here is silhouette + rough shading good enough to read as "tree",
 *   "rock", etc. at iso zoom, so the scatter/collision/render-order
 *   systems can be built and tested now. Swap it for a real asset
 *   loader later (see `natureAssets.ts` / `adventurerAssets.ts` for
 *   the `import.meta.glob` pattern) without touching `PropScatter.ts`
 *   — it only consumes the `{ texture, pixelW, pixelH }` records this
 *   file produces.
 *
 *   Variants: each kind has a few pre-drawn variants (cached once,
 *   not redrawn per instance) so a forest doesn't look like one tree
 *   copy-pasted a hundred times, without paying a draw cost per prop
 *   placed by the scatter system.
 */

export type PropKind = 'tree' | 'rock' | 'bush' | 'mushroom';

export interface PropSprite {
  texture: THREE.Texture;
  /** Source canvas size in px — used to derive the on-screen aspect
   *  ratio so props aren't stretched/squashed relative to how they
   *  were drawn. */
  pixelW: number;
  pixelH: number;
}

const palette = {
  pineDark: '#2c5530',
  pineMid: '#3f7a44',
  pineLight: '#5aa15f',
  trunk: '#5b3a24',
  trunkDark: '#3c2718',
  rock: '#9a9aa0',
  rockDark: '#6c6c74',
  rockLight: '#c4c4ca',
  bush: '#3f7a44',
  bushDark: '#2c5530',
  bushLight: '#5aa15f',
  mushroomCap: '#c94c4c',
  mushroomCapDark: '#a13636',
  mushroomStem: '#e8dcc0',
  mushroomSpot: '#f2ead6',
} as const;

/** Deterministic PRNG (mulberry32). Each (kind, variant) pair draws
 *  from its own seeded stream so a given variant index always looks
 *  the same — required since PropScatter caches these textures and
 *  reuses them across many placed instances. */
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

function newCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

/** Fill a jittery ellipse — the workhorse shape for tree tiers, rocks,
 *  and bushes. `jitter()` should return roughly [0, 1); higher values
 *  push the edge in, giving a rough/organic silhouette instead of a
 *  perfect ellipse. */
function jitteryEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  jitter: () => number,
  edgeJitter = 0.15
) {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (d <= 1 - jitter() * edgeJitter) px(ctx, cx + x, cy + y, color);
    }
  }
}

function drawTree(rand: () => number): HTMLCanvasElement {
  const W = 22;
  const H = 32;
  const { canvas, ctx } = newCanvas(W, H);
  const cx = Math.floor(W / 2);
  const baseY = H - 2;

  // trunk
  const trunkH = 4 + Math.floor(rand() * 2);
  for (let y = baseY - trunkH; y <= baseY; y++) {
    px(ctx, cx - 1, y, palette.trunkDark);
    px(ctx, cx, y, palette.trunk);
  }

  // 3 stacked pine tiers, narrower and higher toward the top
  const tierBaseY = baseY - trunkH + 1;
  const tiers = [
    { cy: tierBaseY - 4, rx: 8, ry: 6 },
    { cy: tierBaseY - 10, rx: 6.5, ry: 5.5 },
    { cy: tierBaseY - 15, rx: 5, ry: 5 },
  ];
  for (const t of tiers) {
    jitteryEllipse(
      ctx,
      cx,
      Math.round(t.cy),
      Math.round(t.rx),
      Math.round(t.ry),
      palette.pineMid,
      rand
    );
  }
  // shade the lower-left quadrant of each tier, then a highlight fleck
  // top-right — cheap "one light source" read without real lighting.
  for (const t of tiers) {
    const rx = Math.round(t.rx);
    const ry = Math.round(t.ry);
    const cy = Math.round(t.cy);
    for (let y = 0; y <= ry; y++) {
      for (let x = -rx; x <= 0; x++) {
        const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
        if (d <= 1 && rand() < 0.55) px(ctx, cx + x, cy + y, palette.pineDark);
      }
    }
    if (rand() < 0.85) {
      px(ctx, cx + Math.round(rx * 0.35), cy - Math.round(ry * 0.45), palette.pineLight);
    }
  }

  return canvas;
}

function drawRock(rand: () => number): HTMLCanvasElement {
  const W = 16;
  const H = 12;
  const { canvas, ctx } = newCanvas(W, H);
  const cx = Math.floor(W / 2);
  const cy = H - 5;

  jitteryEllipse(ctx, cx, cy, 7, 5, palette.rock, rand, 0.25);
  // shadow underside
  for (let x = -6; x <= 6; x++) {
    if (rand() < 0.7) px(ctx, cx + x, cy + 4, palette.rockDark);
  }
  // shaded lower-left facet
  for (let y = -1; y <= 4; y++) {
    for (let x = -6; x <= -1; x++) {
      const d = (x * x) / 49 + (y * y) / 25;
      if (d <= 0.9 && rand() < 0.6) px(ctx, cx + x, cy + y, palette.rockDark);
    }
  }
  // top highlight facets
  for (let i = 0; i < 4; i++) {
    px(ctx, cx - 2 + Math.floor(rand() * 4), cy - 3 + Math.floor(rand() * 2), palette.rockLight);
  }

  return canvas;
}

function drawBush(rand: () => number): HTMLCanvasElement {
  const W = 16;
  const H = 12;
  const { canvas, ctx } = newCanvas(W, H);
  const cx = Math.floor(W / 2);
  const cy = H - 5;

  jitteryEllipse(ctx, cx, cy, 7, 5, palette.bush, rand);
  for (let y = -1; y <= 4; y++) {
    for (let x = -6; x <= -1; x++) {
      const d = (x * x) / 49 + (y * y) / 25;
      if (d <= 1 && rand() < 0.5) px(ctx, cx + x, cy + y, palette.bushDark);
    }
  }
  for (let i = 0; i < 5; i++) {
    px(ctx, cx - 3 + Math.floor(rand() * 6), cy - 3 + Math.floor(rand() * 3), palette.bushLight);
  }

  return canvas;
}

function drawMushroom(rand: () => number): HTMLCanvasElement {
  const W = 8;
  const H = 10;
  const { canvas, ctx } = newCanvas(W, H);
  const cx = Math.floor(W / 2);
  const baseY = H - 1;

  // stem
  px(ctx, cx - 1, baseY - 1, palette.mushroomStem);
  px(ctx, cx, baseY - 1, palette.mushroomStem);
  px(ctx, cx - 1, baseY - 2, palette.mushroomStem);
  px(ctx, cx, baseY - 2, palette.mushroomStem);

  // cap
  jitteryEllipse(ctx, cx, baseY - 4, 3, 2, palette.mushroomCap, rand, 0.2);
  for (let x = -3; x <= -1; x++) px(ctx, cx + x, baseY - 5, palette.mushroomCapDark);
  // spots
  if (rand() < 0.9) px(ctx, cx - 1, baseY - 4, palette.mushroomSpot);
  if (rand() < 0.7) px(ctx, cx + 1, baseY - 3, palette.mushroomSpot);

  return canvas;
}

const DRAWERS: Record<PropKind, (rand: () => number) => HTMLCanvasElement> = {
  tree: drawTree,
  rock: drawRock,
  bush: drawBush,
  mushroom: drawMushroom,
};

/** How many pre-drawn variants to cache per kind. */
export const VARIANT_COUNT: Record<PropKind, number> = {
  tree: 3,
  rock: 3,
  bush: 2,
  mushroom: 2,
};

/** Base seed for the deterministic per-variant art. Unrelated to the
 *  world/scatter seeds — this only controls what the art looks like,
 *  not where props are placed. */
const ART_SEED = 9001;

let atlas: Record<PropKind, PropSprite[]> | null = null;

/**
 * Build (or return the cached) atlas of prop textures: a few variants
 * per kind, drawn once. `PropScatter` picks a `(kind, variantIndex)`
 * per placed prop and looks it up here rather than drawing on demand.
 */
export function getPropAtlas(): Record<PropKind, PropSprite[]> {
  if (atlas) return atlas;
  const built = {} as Record<PropKind, PropSprite[]>;
  for (const kind of Object.keys(DRAWERS) as PropKind[]) {
    const draw = DRAWERS[kind];
    const count = VARIANT_COUNT[kind];
    const sprites: PropSprite[] = [];
    for (let v = 0; v < count; v++) {
      const rand = mulberry32(ART_SEED + kind.charCodeAt(0) * 97 + v);
      const canvas = draw(rand);
      sprites.push({
        texture: makeCrispTexture(canvas),
        pixelW: canvas.width,
        pixelH: canvas.height,
      });
    }
    built[kind] = sprites;
  }
  atlas = built;
  return atlas;
}
