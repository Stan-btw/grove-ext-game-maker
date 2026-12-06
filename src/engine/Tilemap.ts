import { Entity } from './Entity';

/**
 * Tilemap — a 2.5D grid of tiles. Each cell is a `Tile` (a
 * string-or-null kind). The engine stores the grid as data; the
 * renderer is responsible for turning it into a draw call (one
 * Sprite per cell, batched by TileKind in a real renderer).
 *
 * Coordinate convention: the grid is a flat `cols × rows` array;
 * (gx, gz) is the integer cell, and the diamond-iso projection
 * `gridToWorld(gx, gz)` is the responsibility of the renderer's
 * host code (the engine deliberately doesn't take a position on
 * "which iso projection?"). The pure data lives here.
 */
export type Tile = string | null;

export interface TilemapInit {
  cols: number;
  rows: number;
  tileWidth?: number;
  tileHeight?: number;
  /** Initial tiles. Length must equal `cols * rows` if provided. */
  tiles?: Tile[];
}

export class Tilemap extends Entity {
  readonly cols: number;
  readonly rows: number;
  readonly tileWidth: number;
  readonly tileHeight: number;
  private readonly tiles: Tile[];

  constructor(init: TilemapInit) {
    super(`tilemap-${init.cols}x${init.rows}`);
    this.cols = init.cols;
    this.rows = init.rows;
    this.tileWidth = init.tileWidth ?? 1;
    this.tileHeight = init.tileHeight ?? 1;
    if (init.tiles && init.tiles.length !== init.cols * init.rows) {
      throw new Error(
        `Tilemap: tiles length ${init.tiles.length} != ${init.cols * init.rows}`
      );
    }
    this.tiles = init.tiles ? [...init.tiles] : new Array(init.cols * init.rows).fill(null);
  }

  inBounds(gx: number, gz: number): boolean {
    return gx >= 0 && gx < this.cols && gz >= 0 && gz < this.rows;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(gx: any, gz?: any): any {
    if (!this.inBounds(gx, gz)) return null;
    return this.tiles[gz * this.cols + gx] ?? null;
  }

  set(gx: number, gz: number, kind: Tile): boolean {
    if (!this.inBounds(gx, gz)) return false;
    this.tiles[gz * this.cols + gx] = kind;
    return true;
  }

  fill(kind: Tile): void {
    for (let i = 0; i < this.tiles.length; i++) this.tiles[i] = kind;
  }

  fillRect(x: number, z: number, w: number, h: number, kind: Tile): void {
    for (let dz = 0; dz < h; dz++) {
      for (let dx = 0; dx < w; dx++) {
        this.set(x + dx, z + dz, kind);
      }
    }
  }

  /** Iterate every cell. Callback receives (gx, gz, tile). */
  forEach(cb: (gx: number, gz: number, tile: Tile) => void): void {
    for (let gz = 0; gz < this.rows; gz++) {
      for (let gx = 0; gx < this.cols; gx++) {
        cb(gx, gz, this.tiles[gz * this.cols + gx] ?? null);
      }
    }
  }

  /** All cells whose tile kind equals `kind`. */
  findAll(kind: string): Array<{ gx: number; gz: number }> {
    const out: Array<{ gx: number; gz: number }> = [];
    this.forEach((gx, gz, tile) => {
      if (tile === kind) out.push({ gx, gz });
    });
    return out;
  }

  /** Test seam: raw access to the underlying buffer. Treat as read-only. */
  rawTiles(): readonly Tile[] {
    return this.tiles;
  }
}
