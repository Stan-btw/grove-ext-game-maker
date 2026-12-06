/**
 * isoRender — editor-side helpers for rendering isometric (iso-pixel)
 * projects in the Scene Editor.
 *
 * Only imports pure modules from `views/iso-pixel/`:
 * IsoMath, PixelArt, PropScatter/PropArt. It deliberately does NOT
 * touch Character.ts / IsoCharacterMovement / the `*Assets` modules
 * (they load PNGs / use `import.meta.glob`).
 *
 * Responsibilities:
 *   - `ISO_OFFSET` — the fixed iso camera offset (same as Scene.ts).
 *   - `buildIsoTileMaterial` — per-TileKind cached SpriteMaterial.
 *   - `findSpawnPoint` / `scatterPropsFor` — prop placement from an
 *     engine Tilemap (the game's visual `TileMap` isn't available in
 *     the editor).
 *   - `fitIsoCamera` — frame the island on the ortho camera.
 *   - `disposeIso` — release cached textures/materials.
 */
import * as THREE from 'three';
import { gridToWorld, worldToGrid, type GridPos } from '../iso-pixel/IsoMath';
import {
  makeTileTexture,
  makeCrispTexture,
  type TileKind,
} from '../iso-pixel/PixelArt';
import {
  scatterProps,
  type PropScatterOptions,
  type PlacedProp,
} from '../iso-pixel/PropScatter';
import type { TileMap as GameTileMap } from '../iso-pixel/TileMap';

/** Distance of the iso camera from its look-at target (Scene.ts:17-22). */
const ISO_DISTANCE = 20;

/** The classic "game iso" camera offset: -30° around X, +45° around Y. */
export const ISO_OFFSET = new THREE.Vector3(
  Math.cos(Math.PI / 6) * Math.sin(Math.PI / 4),
  Math.sin(Math.PI / 6),
  Math.cos(Math.PI / 6) * Math.cos(Math.PI / 4),
).multiplyScalar(ISO_DISTANCE);

// ── tile materials ──────────────────────────────────────────────────

/** One cached SpriteMaterial per TileKind, shared across all cells. */
const tileMaterialCache = new Map<string, THREE.SpriteMaterial>();

/** Whether a material is one of the shared iso tile materials. Used to
 *  tell shared tile materials apart from per-prop materials when
 *  disposing an iso group (props own their material, tiles don't). */
export function isIsoTileMaterial(mat: THREE.Material | null): boolean {
  return !!mat && tileMaterialCache.has(mat.uuid);
}

/**
 * Return the cached SpriteMaterial for a tile kind. The texture is the
 * same procedural pixel-art diamond the game uses
 * (`makeCrispTexture(makeTileTexture(kind))`).
 */
export function buildIsoTileMaterial(kind: string): THREE.SpriteMaterial {
  let mat = tileMaterialCache.get(kind);
  if (mat) return mat;
  const tex = makeCrispTexture(makeTileTexture(kind as TileKind));
  mat = new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5, transparent: true });
  tileMaterialCache.set(kind, mat);
  return mat;
}

/** Dispose every cached tile texture + material (editor teardown). */
export function disposeIso(): void {
  for (const mat of tileMaterialCache.values()) {
    if (mat.map) mat.map.dispose();
    mat.dispose();
  }
  tileMaterialCache.clear();
  tilePreviewCache.clear();
}

// ── tile identity / previews (for the editor Inspector) ─────────────

/** Human-friendly label + accent colour per TileKind. Kept here so the
 *  Inspector can render a tile's kind without reaching into the game's
 *  PixelArt palette tables. */
export const TILE_KIND_META: Record<string, { label: string; color: string }> = {
  grass: { label: 'Grass', color: '#4ea84e' },
  sand: { label: 'Sand', color: '#e4cf94' },
  water: { label: 'Water', color: '#3a78c8' },
  stone: { label: 'Stone', color: '#8a8a8a' },
};

/** Label for a tile kind, falling back to the raw kind string. */
export function tileKindLabel(kind: string): string {
  return TILE_KIND_META[kind]?.label ?? kind;
}

/** Data URLs for the small texture previews the Inspector shows. A
 *  tile texture is a seed-less canvas (speckles are Math.random), so
 *  the preview is generated once and cached; it matches the palette of
 *  the live tile even if the exact speckle positions differ. */
const tilePreviewCache = new Map<string, string>();

export function tileTextureDataUrl(kind: string): string {
  const cached = tilePreviewCache.get(kind);
  if (cached) return cached;
  const preview = makeTileTexture(kind as TileKind);
  const url = preview.toDataURL();
  tilePreviewCache.set(kind, url);
  return url;
}

// ── spawn point + props (pure, engine Tilemap) ──────────────────────

/** Minimal surface of the game's `TileMap` that `scatterProps` needs. */
type TilemapSurface = { cols: number; rows: number; get(gx: number, gz: number): string | null };

/**
 * Find a walkable (non-water) cell to spawn on, starting from the map
 * centre and spiralling outward — same algorithm as the game's
 * `TileMap.findSpawnPoint` (TileMap.ts:193-214), but operating on the
 * engine `Tilemap` entity.
 */
export function findSpawnPoint(tm: TilemapSurface): GridPos {
  const cx = Math.floor(tm.cols / 2);
  const cz = Math.floor(tm.rows / 2);
  const at = (gx: number, gz: number): string | null =>
    gx >= 0 && gx < tm.cols && gz >= 0 && gz < tm.rows ? tm.get(gx, gz) : null;
  const k = at(cx, cz);
  if (k === 'grass' || k === 'sand') return { gx: cx, gz: cz };
  const maxRadius = Math.max(tm.cols, tm.rows);
  for (let r = 1; r <= maxRadius; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const gx = cx + dx;
        const gz = cz + dz;
        const kind = at(gx, gz);
        if (kind === 'grass' || kind === 'sand') return { gx, gz };
      }
    }
  }
  return { gx: cx, gz: cz };
}

/**
 * Scatter props for an engine Tilemap (duck-typed onto the game's
 * `TileMap` interface). Returns the placed props plus the spawn point
 * that was used (callers need the spawn to reproduce the clear-radius).
 */
export function scatterPropsFor(
  tm: TilemapSurface,
  opts: PropScatterOptions & { spawn?: GridPos } = {},
): { placed: PlacedProp[]; spawn: GridPos } {
  const spawn = opts.spawn ?? findSpawnPoint(tm);
  const adapter = {
    cols: tm.cols,
    rows: tm.rows,
    get: (gx: number, gz: number) => tm.get(gx, gz),
  } as unknown as GameTileMap;
  const placed = scatterProps(adapter, spawn, opts);
  return { placed, spawn };
}

// ── camera framing ──────────────────────────────────────────────────

/**
 * Position `camera` at the iso angle looking at (cx, 0, cz) and set
 * its zoom so a `cols × rows` diamond island fills ~`margin` of the
 * view. Call after `_resize` has set the frustum (aspect-aware).
 */
export function fitIsoCamera(
  camera: THREE.OrthographicCamera,
  cx: number,
  cz: number,
  cols: number,
  rows: number,
  margin = 0.85,
): void {
  camera.position.set(cx + ISO_OFFSET.x, ISO_OFFSET.y, cz + ISO_OFFSET.z);
  camera.lookAt(cx, 0, cz);
  camera.zoom = 1;
  camera.updateMatrixWorld(true); // also refreshes matrixWorldInverse
  camera.updateProjectionMatrix();

  // Project the diamond's corners + edge midpoints to NDC at zoom 1;
  // the fit zoom is then `margin / maxExtent`. The projection is
  // affine, so the axis-aligned NDC bbox of the island equals the bbox
  // of these points.
  const pts = [
    gridToWorld(0, 0, 0),
    gridToWorld(cols, 0, 0),
    gridToWorld(0, rows, 0),
    gridToWorld(cols, rows, 0),
    gridToWorld(cols / 2, 0, 0),
    gridToWorld(0, rows / 2, 0),
    gridToWorld(cols / 2, rows, 0),
    gridToWorld(cols, rows / 2, 0),
  ];
  let maxExtent = 0;
  for (const p of pts) {
    const v = new THREE.Vector3(p.x, 0, p.z).project(camera);
    maxExtent = Math.max(maxExtent, Math.abs(v.x), Math.abs(v.y));
  }
  if (maxExtent > 0) {
    camera.zoom = margin / maxExtent;
    camera.updateProjectionMatrix();
  }
}

// ── grid snapping (iso) ─────────────────────────────────────────────

/**
 * Snap a world point to the nearest iso cell centre, returning a
 * ground-plane world position `{ x, y: 0, z }`. Used by the editor's
 * pick/placement in iso mode.
 */
export function snapToIsoGrid(x: number, z: number): { x: number; y: number; z: number } {
  const { gx, gz } = worldToGrid(x, z);
  const w = gridToWorld(gx, gz);
  return { x: w.x, y: 0, z: w.z };
}

export type { PlacedProp };
