import * as THREE from "three";
import {
  TILE_W,
  TILE_H,
  gridToWorld,
  renderOrderForCell,
  type GridPos,
} from "./IsoMath";
import {
  makeTileTexture,
  makeCrispTexture,
  type TileKind,
} from "./PixelArt";
import { Tilemap as EngineTilemap } from "../engine";

/** Tile categories the renderer knows about.  Re-exported so the
 *  rest of the engine can `import { TileKind } from "./TileMap"`
 *  without reaching into PixelArt. */
export type { TileKind };

/**
 * TileMap — 2.5D grid of billboarded iso-block Sprites.
 *
 *  Why Sprite (not PlaneGeometry) for the floor?
 *
 *    • Iso-block pixel art is drawn at a specific iso angle (top
 *      face on top, two visible side faces below).  Mapping it onto
 *      a flat 3D plane and viewing it through an iso camera
 *      foreshortens the texture and gives the "flat 2D checkerboard"
 *      look — the plane projects to a parallelogram, the texture is
 *      drawn flat, and the iso projection that the asset was drawn
 *      for is lost.
 *    • A Sprite is always screen-facing, so the iso-block sprite
 *      renders exactly as it was drawn — no foreshortening, no
 *      perspective distortion, regardless of the camera angle.
 *    • The classic 2.5D look (Disgaea, Final Fantasy Tactics,
 *      Habbo Hotel) is exactly this: 2D sprites at 3D-projected
 *      diamond-grid positions, billboarded toward the camera.
 *
 *  One SpriteMaterial per TileKind (cached), one Sprite per cell.
 *  Sprites share the same per-TileKind material so we pay the
 *  material cost once and only the per-cell draw call is added.
 *
 *  Depth sorting: `sprite.renderOrder = renderOrderForCell(gx, gz, 0)`
 *  on every sprite.  The function returns the back-to-front iso sort
 *  key (`14·gx − gz` for the +X+Y+Z camera — see IsoMath), and `0`
 *  is the floor layer so the character sprite (renderOrder on layer
 *  1) still draws over the floor.
 *
 *  `alphaTest = 0.5` hard-cuts the sprite's transparent padding (the
 *  area outside the iso diamond) so adjacent tiles don't bleed a
 *  soft edge into each other through the padding.
 *
 *  Sprite scale: 2:1 (TILE_W wide, TILE_W/2 tall) — the standard
 *  pixel-art iso aspect.  See the inline comment in `rebuildCell`
 *  for the trade-off this implies with the 1:1 nature-pack PNGs.
 */
export class TileMap {
  readonly group: THREE.Group;
  readonly cols: number;
  readonly rows: number;
  /** Engine Tilemap entity — the single source of truth for tile
   *  data.  Added to the World by the Scene for lifecycle management. */
  readonly engine: EngineTilemap;
  private readonly sprites: (THREE.Sprite | null)[][];
  private readonly materialCache = new Map<string, THREE.SpriteMaterial>();
  /** Pre-loaded textures (e.g. from the nature pack).  Falls back to
   *  procedural generation for any kind not present here. */
  private readonly tileTextures: Partial<Record<string, THREE.Texture>>;

  constructor(
    cols: number,
    rows: number,
    tileTextures: Partial<Record<string, THREE.Texture>> = {},
  ) {
    this.cols = cols;
    this.rows = rows;
    this.engine = new EngineTilemap({ cols, rows });
    this.sprites = Array.from({ length: rows }, () => Array(cols).fill(null));
    this.group = new THREE.Group();
    this.group.name = "TileMap";
    this.tileTextures = tileTextures;
  }

  /** Place a tile at (gx, gz). Replaces whatever was there. */
  set(gx: number, gz: number, kind: string) {
    if (!this.inBounds(gx, gz)) return;
    this.engine.set(gx, gz, kind);
    this.rebuildCell(gx, gz);
  }

  get(gx: number, gz: number): string | null {
    if (!this.inBounds(gx, gz)) return null;
    return this.engine.get(gx, gz);
  }

  inBounds(gx: number, gz: number): boolean {
    return this.engine.inBounds(gx, gz);
  }

  /** Convert a world point to a grid cell. */
  worldToGrid(x: number, z: number): GridPos {
    return { gx: Math.round(x / TILE_W), gz: Math.round(z / TILE_H) };
  }

  /**
   * Build a small demo map: a grass field with a pond and a stone path.
   * Procedural; you can ignore this and call `set()` yourself.
   */
  buildDemoMap() {
    for (let z = 0; z < this.rows; z++) {
      for (let x = 0; x < this.cols; x++) this.set(x, z, "grass");
    }
    // a stone path
    for (let i = 0; i < this.cols; i++) this.set(i, 5, "stone");
    for (let i = 0; i < this.rows; i++) this.set(7, i, "stone");
    // a small pond
    for (let z = 10; z < 14; z++) {
      for (let x = 2; x < 6; x++) this.set(x, z, "water");
    }
    // sandy edge of the pond
    this.set(1, 10, "sand");
    this.set(1, 11, "sand");
    this.set(1, 12, "sand");
    this.set(1, 13, "sand");
    this.set(6, 10, "sand");
    this.set(6, 11, "sand");
    this.set(6, 12, "sand");
    this.set(6, 13, "sand");
    for (let x = 2; x < 6; x++) {
      this.set(x, 9, "sand");
      this.set(x, 14, "sand");
    }
  }

  /* ---------------------------------------------------------------- */
  /* internal                                                          */
  /* ---------------------------------------------------------------- */

  private getMaterial(kind: string): THREE.SpriteMaterial {
    let mat = this.materialCache.get(kind);
    if (mat) return mat;
    const tex =
      this.tileTextures[kind] ??
      makeCrispTexture(makeTileTexture(kind as TileKind));
    mat = new THREE.SpriteMaterial({
      map: tex,
      alphaTest: 0.5,
      transparent: true,
    });
    this.materialCache.set(kind, mat);
    return mat;
  }

  private rebuildCell(gx: number, gz: number) {
    const prev = this.sprites[gz]![gx];
    if (prev) {
      this.group.remove(prev);
    }
    const kind = this.engine.get(gx, gz);
    if (!kind) {
      this.sprites[gz]![gx] = null;
      return;
    }
    const mat = this.getMaterial(kind);
    const sprite = new THREE.Sprite(mat);
    const w = gridToWorld(gx, gz);
    sprite.position.set(w.x, w.y, w.z);
    // 2:1 Sprite aspect: x = TILE_W * 1.5 (1.5 world units), y = TILE_W * 0.75.
    // This makes the Sprite larger than the cell spacing (0.5 world units),
    // creating overlap that's resolved by `renderOrderForCell`. The 2:1
    // aspect matches the standard pixel-art iso ratio.
    //
    // NOTE: the nature-pack PNGs are actually 140×146 (≈1:1), so
    // the texture's vertical axis is squished ~2× when mapped to
    // the Sprite. The iso-block drawing inside the PNG (top face
    // on top, two side faces below) ends up looking shorter than
    // the artist drew it. If that becomes objectionable, the
    // fix is to either (a) re-cut the textures to 2:1, or (b)
    // move the nature-pack kinds onto a separate per-TileKind
    // scale table.
    sprite.scale.set(1.5, 0.75, 1);
    sprite.userData.gx = gx;
    sprite.userData.gz = gz;
    sprite.renderOrder = renderOrderForCell(gx, gz, 0);
    this.group.add(sprite);
    this.sprites[gz]![gx] = sprite;
  }
}
