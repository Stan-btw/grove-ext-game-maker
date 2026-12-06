import * as THREE from "three";

/**
 * Procedural pixel-art generator + texture helpers.
 *
 *   The point of this file: zero-asset demo. We synthesise every sprite
 *   and tile at runtime on a 2D canvas, then promote it to a
 *   THREE.CanvasTexture.  This lets you run the demo with `npm run dev`
 *   and have it work without a single PNG on disk.
 *
 *   The crisp-texture recipe (used by `makeCrispTexture`) is the
 *   important take-away for real assets:
 *
 *     • magFilter = NearestFilter   — no bilinear blur when zoomed in
 *     • minFilter = NearestFilter   — same for shrinking
 *     • generateMipmaps = false     — mipmaps always blur pixel art
 *     • wrapS/wrapT = ClampToEdge   — avoid bleeding between tiles
 *     • colorSpace = SRGBColorSpace — correct gamma
 *     • flipY = false for sprite-sheet textures oriented top-down
 */

const palette = {
  outline: "#1a1623",
  skin: "#f4c8a8",
  skinShade: "#c69476",
  hair: "#3a2418",
  shirt: "#d24c4c",
  shirtShade: "#a83636",
  pants: "#3b5fa8",
  pantsShade: "#2a4477",
  boots: "#222",
  grass: "#4ea84e",
  grassDark: "#357635",
  grassLight: "#6ec96e",
  water: "#3a78c8",
  waterLight: "#5a9ce8",
  stone: "#8a8a8a",
  stoneDark: "#5e5e5e",
  stoneLight: "#b8b8b8",
  sand: "#e4cf94",
  flower: "#ffd34a",
  flowerPink: "#ff7eb6",
} as const;

/**
 * "Ground" colour for each tile kind — used to pad procedural tiles
 * from their native 32×32 (1:1) up to 64×32 (2:1) so the iso-block
 * Sprite (`scale.set(1, 0.5, 1)`) renders them 1:1 without vertical
 * squish.  Each colour is a darker variant of the tile's main palette
 * entry — reads as "darker ground beneath the surface" rather than
 * empty padding.  Re-used by `loadOneTexture` for the nature pack.
 */
export const groundColors: Record<TileKind, string> = {
  grass: "#1c3018", // very dark green
  water: "#1f4880", // darker blue
  stone: "#3a3a3a", // darker gray
  sand: "#7a6c40",  // darker tan
};

/**
 * Scale a 1:1 source canvas (or image) to 2:1 by stretching it
 * horizontally.  The result matches the 2:1 aspect of the iso-block
 * Sprites so the source texture renders 1:1 instead of being squished
 * 2× vertically.
 *
 * Used by `makeTileTexture` (procedural) and `loadOneTexture`
 * (nature pack) so every tile ends up the right shape for the
 * Sprite's `(1, 0.5, 1)` scale.
 */
export function scaleTo2x1(
  source: HTMLCanvasElement | HTMLImageElement,
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const target = document.createElement("canvas");
  target.width = w * 2;
  target.height = h;
  const ctx = target.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, target.width, target.height);
  return target;
}

export type RGBA = [number, number, number, number];
export type ColorMap = Record<string, string>;

/* ------------------------------------------------------------------ */
/* Crisp-texture helpers                                              */
/* ------------------------------------------------------------------ */

/**
 * Wrap a canvas / image as a Three.js texture with the pixel-art
 * "crisp" filter chain already applied.
 *
 * Pass `repeatable = true` if the texture will be used as part of a
 * sprite sheet — that switches the wrap modes to RepeatWrapping so
 * `texture.offset` and `texture.repeat` actually do something.
 */
export function makeCrispTexture(
  source: HTMLCanvasElement | HTMLImageElement,
  opts: { repeatable?: boolean; srgb?: boolean } = {},
): THREE.CanvasTexture {
  const { repeatable = false, srgb = true } = opts;
  const tex = new THREE.CanvasTexture(source as HTMLCanvasElement);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = repeatable ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatable ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Canvas helpers                                                     */
/* ------------------------------------------------------------------ */

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

/**
 * Generate a small, low-detail, *seamless* dirt / base-ground texture.
 *
 *   Used as the repeating texture of the large base ground plane
 *   (Phase 1 of the iso scene plan).  The plane is positioned at
 *   y=0 — below the iso-block tiles (which sit at y=TILE_Y_OFFSET)
 *   — and visible only at the edges of the map and inside the small
 *   gaps between the iso-block tiles.
 *
 *   Seamlessness trick: we draw the texture four times onto a 2×2
 *   canvas, each copy offset by (size, size), (size, -size),
 *   (-size, size), (-size, -size).  The edges of the 2×2 sheet then
 *   wrap perfectly.  Finally we resize back to the original `size`
 *   so the visible cell at each `wrap` is the right size.
 *
 *   Cheap, no perlin/simplex needed — the speckle + a few darker
 *   splotches is enough to read as "dirt" at iso zoom.
 */
export function makeBaseDirtTexture(size = 32): HTMLCanvasElement {
  const sheet = document.createElement("canvas");
  sheet.width = size * 2;
  sheet.height = size * 2;
  const ctx = sheet.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  const c = palette.grassDark; // close to dirt brown
  const darker = "#28431c";
  const lighter = "#5e8a3d";
  ctx.fillStyle = c;
  ctx.fillRect(0, 0, size * 2, size * 2);

  // Speckle — each pixel at (x, y) in the 2×2 sheet is the same as
  // (x % size, y % size) in the base cell.  We just write the speckle
  // 4 times to keep the wrap.
  for (let copy = 0; copy < 4; copy++) {
    const ox = (copy % 2) * size;
    const oy = Math.floor(copy / 2) * size;
    for (let i = 0; i < size * 1.4; i++) {
      const x = ox + Math.floor(Math.random() * size);
      const y = oy + Math.floor(Math.random() * size);
      px(ctx, x, y, Math.random() < 0.5 ? darker : lighter);
    }
  }

  // Resize down to the final `size` (the wrap continuity is preserved
  // because the 2×2 sheet was already seamless).
  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const octx = out.getContext("2d")!;
  octx.imageSmoothingEnabled = false;
  octx.drawImage(sheet, 0, 0, size, size);
  return out;
}

function newCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

/* ------------------------------------------------------------------ */
/* Tile textures                                                      */
/* ------------------------------------------------------------------ */

export type TileKind = "grass" | "water" | "stone" | "sand";

/** A single 32×32 tile texture. */
export function makeTileTexture(kind: TileKind): HTMLCanvasElement {
  const size = 32;
  const { canvas, ctx } = newCanvas(size, size);

  // base fill
  switch (kind) {
    case "grass":
      ctx.fillStyle = palette.grass;
      ctx.fillRect(0, 0, size, size);
      // scattered darker / lighter tufts
      for (let i = 0; i < 40; i++) {
        const x = Math.floor(Math.random() * size);
        const y = Math.floor(Math.random() * size);
        px(ctx, x, y, Math.random() < 0.5 ? palette.grassDark : palette.grassLight);
      }
      // little flower
      if (Math.random() < 0.4) {
        const fx = Math.floor(Math.random() * (size - 4)) + 2;
        const fy = Math.floor(Math.random() * (size - 4)) + 2;
        const flower = Math.random() < 0.5 ? palette.flower : palette.flowerPink;
        px(ctx, fx, fy, flower);
        px(ctx, fx - 1, fy, flower);
        px(ctx, fx + 1, fy, flower);
        px(ctx, fx, fy - 1, flower);
        px(ctx, fx, fy + 1, flower);
      }
      break;
    case "water":
      ctx.fillStyle = palette.water;
      ctx.fillRect(0, 0, size, size);
      // wave highlights
      for (let y = 4; y < size; y += 8) {
        for (let x = 0; x < size; x++) {
          if ((x + y) % 9 === 0) px(ctx, x, y, palette.waterLight);
        }
      }
      break;
    case "stone":
      ctx.fillStyle = palette.stone;
      ctx.fillRect(0, 0, size, size);
      // brick pattern
      for (let y = 0; y < size; y += 8) {
        for (let x = 0; x < size; x++) {
          px(ctx, x, y, palette.stoneDark);
        }
        const offset = (y / 8) % 2 === 0 ? 0 : 8;
        for (let x = offset; x < size; x += 16) {
          for (let yy = 0; yy < 8; yy++) px(ctx, x, y + yy, palette.stoneDark);
        }
      }
      // a few highlights
      for (let i = 0; i < 12; i++) {
        const x = Math.floor(Math.random() * size);
        const y = Math.floor(Math.random() * size);
        px(ctx, x, y, palette.stoneLight);
      }
      break;
    case "sand":
      ctx.fillStyle = palette.sand;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 60; i++) {
        const x = Math.floor(Math.random() * size);
        const y = Math.floor(Math.random() * size);
        px(ctx, x, y, "#cdb87a");
      }
      break;
  }

  // Scale the 32×32 (1:1) result to 64×32 (2:1) so the iso-block
  // Sprite (`scale.set(1, 0.5, 1)`) renders it 1:1 without
  // squishing the pixels vertically by 2×.  See the doc comment on
  // `scaleTo2x1` and `groundColors` for the full rationale.
  return scaleTo2x1(canvas);
}

/* ------------------------------------------------------------------ */
/* Character sprite sheet                                             */
/* ------------------------------------------------------------------ */

export type Facing = "down" | "left" | "right" | "up";
export const FACING_ORDER: Facing[] = ["down", "left", "right", "up"];
export const FRAME_COUNT = 4; // frames per row (walk cycle)
export const FRAME_SIZE = 16; // px per frame
export const SHEET_W = FRAME_SIZE * FRAME_COUNT; // 64
export const SHEET_H = FRAME_SIZE * FACING_ORDER.length; // 64

/**
 * Build a 64×64 character sprite sheet:
 *
 *   ┌──────┬──────┬──────┬──────┐
 *   │ D-0  │ D-1  │ D-2  │ D-3  │  ← row 0: down
 *   ├──────┼──────┼──────┼──────┤
 *   │ L-0  │ L-1  │ L-2  │ L-3  │  ← row 1: left
 *   ├──────┼──────┼──────┼──────┤
 *   │ R-0  │ R-1  │ R-2  │ R-3  │  ← row 2: right
 *   ├──────┼──────┼──────┼──────┤
 *   │ U-0  │ U-1  │ U-2  │ U-3  │  ← row 3: up
 *   └──────┴──────┴──────┴──────┘
 *
 *   In Three.js / WebGL textures, the V axis points UP, so row 0 (the
 *   first row we draw) is actually at the BOTTOM of the texture.  The
 *   SpriteSheet class compensates by inverting the row index when it
 *   sets `texture.offset.y`.
 */
export function makeCharacterSheet(): HTMLCanvasElement {
  const { canvas, ctx } = newCanvas(SHEET_W, SHEET_H);

  for (let row = 0; row < FACING_ORDER.length; row++) {
    const facing = FACING_ORDER[row];
    for (let col = 0; col < FRAME_COUNT; col++) {
      drawCharacterFrame(ctx, col * FRAME_SIZE, row * FRAME_SIZE, facing, col);
    }
  }

  return canvas;
}

/**
 * Draw one 16×16 character frame at (ox, oy).
 *
 * The pose differs by (facing, frame):
 *   • frame 0 = idle (feet together)
 *   • frame 1 = step left foot forward
 *   • frame 2 = feet together (other phase)
 *   • frame 3 = step right foot forward
 *
 * For `up` the eyes are hidden; for `down` a smile is drawn.
 */
function drawCharacterFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  facing: Facing,
  frame: number,
) {
  const C = (col: number, row: number, color: string) => px(ctx, ox + col, oy + row, color);

  // body silhouette: head (rows 2-5), torso (rows 6-9), legs (rows 10-14)
  // outline first
  for (let y = 2; y <= 14; y++) {
    for (let x = 5; x <= 10; x++) {
      const onBorder =
        y === 2 || y === 14 || x === 5 || x === 10 ||
        (y < 6 && (x === 5 || x === 10)) ||
        (y > 9 && (x === 5 || x === 10));
      if (onBorder) C(x, y, palette.outline);
    }
  }
  // hair top
  for (let x = 6; x <= 9; x++) C(x, 2, palette.hair);
  // head
  for (let y = 3; y <= 5; y++) {
    for (let x = 6; x <= 9; x++) C(x, y, palette.skin);
  }
  // head shading
  C(6, 5, palette.skinShade);
  C(9, 3, palette.skinShade);

  // eyes / face — depends on facing
  switch (facing) {
    case "down":
      C(7, 4, palette.outline);
      C(8, 4, palette.outline);
      C(7, 5, palette.outline);
      C(8, 5, palette.outline);
      break;
    case "up":
      // hair covers the back of the head; no face features
      for (let x = 6; x <= 9; x++) C(x, 3, palette.hair);
      for (let x = 6; x <= 9; x++) C(x, 4, palette.hair);
      C(6, 5, palette.hair);
      C(9, 5, palette.hair);
      break;
    case "left":
      C(7, 4, palette.outline);
      C(7, 5, palette.outline);
      break;
    case "right":
      C(8, 4, palette.outline);
      C(8, 5, palette.outline);
      break;
  }

  // shirt (torso)
  for (let y = 6; y <= 9; y++) {
    for (let x = 6; x <= 9; x++) C(x, y, palette.shirt);
  }
  C(6, 6, palette.shirtShade);
  C(6, 7, palette.shirtShade);
  C(6, 8, palette.shirtShade);
  C(6, 9, palette.shirtShade);

  // arms — by facing & frame the arms swing
  const armSwing = [0, -1, 0, 1][frame]!; // -1: forward, 0: neutral, 1: back
  // left arm
  C(5, 6 + Math.max(0, armSwing), palette.shirt);
  C(5, 7 + Math.max(0, armSwing), palette.shirt);
  C(5, 8 + Math.max(0, armSwing), palette.skin);
  // right arm
  C(10, 6 + Math.max(0, -armSwing), palette.shirt);
  C(10, 7 + Math.max(0, -armSwing), palette.shirt);
  C(10, 8 + Math.max(0, -armSwing), palette.skin);
  // outline for arms
  C(5, 9 + Math.max(0, armSwing), palette.outline);
  C(10, 9 + Math.max(0, -armSwing), palette.outline);

  // legs — by frame the legs alternate
  const leftLegOffset = [0, 1, 0, 0][frame]!;
  const rightLegOffset = [0, 0, 0, 1][frame]!;
  // left leg
  for (let y = 10; y <= 13; y++) C(6, y + leftLegOffset, palette.pants);
  C(6, 14 + leftLegOffset, palette.boots);
  C(7, 14 + leftLegOffset, palette.boots);
  // right leg
  for (let y = 10; y <= 13; y++) C(9, y + rightLegOffset, palette.pants);
  C(8, 14 + rightLegOffset, palette.boots);
  C(9, 14 + rightLegOffset, palette.boots);

  // pants shading
  C(6, 10 + leftLegOffset, palette.pantsShade);
  C(9, 10 + rightLegOffset, palette.pantsShade);

  // final outline pass for legs
  C(6, 14 + leftLegOffset, palette.outline);
  C(7, 14 + leftLegOffset, palette.outline);
  C(8, 14 + rightLegOffset, palette.outline);
  C(9, 14 + rightLegOffset, palette.outline);
}
