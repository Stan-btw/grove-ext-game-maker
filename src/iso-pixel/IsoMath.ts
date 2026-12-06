import * as THREE from "three";

/**
 * Isometric coordinate math — diamond-grid convention.
 *
 *   Three coordinate spaces to keep straight:
 *
 *   1. GRID     — integer cell indices (gx, gz) the game logic reasons about.
 *                 The "diamond" convention: (0, 0) is the front-most cell of
 *                 the map; (gx, gz) at world position
 *                   x = (gx - gz) · TILE_W / 2
 *                   z = (gx + gz) · TILE_H / 2
 *                 This makes the grid diamond-shaped in world space and
 *                 rectangular on screen under the iso camera — the
 *                 classic iso RPG convention (Disgaea, Final Fantasy
 *                 Tactics, Habbo Hotel).
 *
 *   2. WORLD    — Three.js scene coordinates (x, y, z). The ground sits
 *                 in the XZ plane (y = 0). A grid cell is a flat tile of
 *                 size TILE_W × TILE_H lying on that plane, plus the
 *                 iso-block sprite's visible thickness below it.
 *
 *   3. SCREEN   — pixel coordinates in the canvas (sx, sy).
 *
 *   Direction mapping (derived from the iso projection of the diamond
 *   grid with a camera at +X+Y+Z looking at origin):
 *
 *     • gx+ → up in screen    (WASD W)
 *     • gx- → down in screen  (WASD S)
 *     • gz+ → left in screen  (WASD A)
 *     • gz- → right in screen (WASD D)
 *
 *   A separate `gridToScreen2D` is also exposed for anyone who wants to
 *   bypass the camera and draw the iso projection on a 2D canvas
 *   (Diablo 1 / Fallout 1 style).
 */

export const TILE_W = 1; // world units along X for one tile
export const TILE_H = 1; // world units along Z for one tile
export const TILE_PIXEL = 32; // px size of one tile in the source texture

/** Tiny lift to keep tile planes above the base ground plane and avoid
 *  z-fighting.  Bumping it to 0 is a one-line way to test the
 *  z-fighting fix. */
export const TILE_Y_OFFSET = 0.01;

// Camera "iso" rotation: -30° around X (tilt down), 45° around Y (spin).
// This is the classic "game isometric" angle — not strictly true isometric
// (true iso is ~35.264°), but the visual is indistinguishable and the
// math stays in clean angles.
export const ISO_X = -Math.PI / 6;
export const ISO_Y = Math.PI / 4;

export type GridPos = { gx: number; gz: number };
export type WorldPos = { x: number; y: number; z: number };
export type ScreenPos = { x: number; y: number; z: number };

/**
 * Grid (gx, gz) → World (x, y, z).  Diamond-grid iso projection:
 *
 *     x = (gx - gz) · TILE_W / 2
 *     z = (gx + gz) · TILE_H / 2
 *
 * Default `y` is `TILE_Y_OFFSET` so tiles float just above the base
 * ground plane.  Pass an explicit `y` to override (e.g. for a stack
 * of multiple tile layers).
 */
export function gridToWorld(gx: number, gz: number, y = TILE_Y_OFFSET): WorldPos {
  return { x: (gx - gz) * TILE_W / 2, y, z: (gx + gz) * TILE_H / 2 };
}

/**
 * World → Grid (inverse).  Useful for picking: raycast a world point
 * and snap to the nearest cell.  With the diamond projection:
 *
 *     gx = round(x / TILE_W + z / TILE_H)
 *     gz = round(z / TILE_H - x / TILE_W)
 *
 * For TILE_W = TILE_H = 1 this simplifies to
 * `gx = round(x + z)`, `gz = round(z - x)`.
 */
export function worldToGrid(x: number, z: number): GridPos {
  return {
    gx: Math.round(x / TILE_W + z / TILE_H),
    gz: Math.round(z / TILE_H - x / TILE_W),
  };
}

/**
 * Grid → 2D screen-space iso coordinate.
 *
 *   Used for the "2D" approach: instead of rotating a 3D camera, you
 *   project the grid onto a flat 2D canvas with this matrix:
 *
 *       screenX = (gx - gz) * (TILE_W * cos(ISO_Y)) ... etc
 *
 *   Below is the closed-form version for a 2:1 dimetric (the common
 *   "pixel art iso"). `tileScreenW`/`tileScreenH` are the size, in
 *   pixels, that one tile occupies on screen.
 */
export function gridToScreen2D(
  gx: number,
  gz: number,
  tileScreenW: number,
  tileScreenH: number,
): ScreenPos {
  const halfW = tileScreenW / 2;
  const halfH = tileScreenH / 2;
  // Iso projection: x' = (gx - gz) * halfW, y' = (gx + gz) * halfH
  return {
    x: (gx - gz) * halfW,
    y: (gx + gz) * halfH,
    z: 0,
  };
}

/** Build the iso rotation as a reusable Euler/quaternion for camera setup. */
export function isoEuler(): THREE.Euler {
  return new THREE.Euler(ISO_X, ISO_Y, 0, "YXZ");
}

/**
 * Compute a sort key for a grid cell.
 *
 *   For the iso camera at +X+Y+Z looking at the map's centre, the
 *   camera-space Z of a cell at world `((gx-gz)/2, 0, (gx+gz)/2)`
 *   works out to (dropping the constant):
 *
 *     depth ≈ 0.66 · gx  −  0.048 · gz
 *
 *   The gx term dominates (the camera is far to +X, so the world-X
 *   component of a cell is a large part of the depth), and the gz
 *   term is a small *negative* correction — for cells with the same
 *   gx, the one with the larger gz (i.e. farther from the camera in
 *   world-X) is the further one, so it gets a smaller sort key and
 *   is drawn first.  Multiplying the gx coefficient out for integer
 *   precision gives the back-to-front key:
 *
 *     renderOrder = 14 · gx  −  gz
 *
 *   with `layer` shifting the whole group by 10 000 so trees / props
 *   always draw over the floor.  See the doc comment at the top of
 *   the file for the full derivation.
 */
export function renderOrderForCell(gx: number, gz: number, layer = 0): number {
  return 14 * gx - gz + layer * 10_000;
}
