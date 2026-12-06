/**
 * 2.5D / 3D transform — pure data, with a few small helpers.
 *
 * The engine supports two projection modes:
 *   - **orthographic** (default, "2.5D"): x/y are world units, zIndex
 *     controls draw order, and z is meaningful for entities that
 *     want true depth (lights, 3D meshes) but the camera is a flat
 *     ortho projection.
 *   - **perspective** (3D): z is real depth in front of the camera;
 *     x/y are horizontal/vertical; zIndex is ignored.
 *
 * `z` (world depth) is composed along the parent chain, same as x/y.
 * `rotation` is a 2D z-axis rotation in both modes; meshes that want
 * 3D rotation should use the `Mesh` component's extra fields.
 */
export interface TransformInit {
  x?: number;
  y?: number;
  /** Z depth. 0 = at the camera plane, negative = behind, positive = in front. */
  z?: number;
  scaleX?: number;
  scaleY?: number;
  /** 2D rotation in radians (around the z axis). */
  rotation?: number;
  /** Render-order knob (orthographic mode only). Higher = drawn on top. */
  zIndex?: number;
}

export class Transform {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  zIndex: number;

  constructor(init: TransformInit = {}) {
    this.x = init.x ?? 0;
    this.y = init.y ?? 0;
    this.z = init.z ?? 0;
    this.scaleX = init.scaleX ?? 1;
    this.scaleY = init.scaleY ?? 1;
    this.rotation = init.rotation ?? 0;
    this.zIndex = init.zIndex ?? 0;
  }

  set(p: TransformInit): this {
    if (p.x !== undefined) this.x = p.x;
    if (p.y !== undefined) this.y = p.y;
    if (p.z !== undefined) this.z = p.z;
    if (p.scaleX !== undefined) this.scaleX = p.scaleX;
    if (p.scaleY !== undefined) this.scaleY = p.scaleY;
    if (p.rotation !== undefined) this.rotation = p.rotation;
    if (p.zIndex !== undefined) this.zIndex = p.zIndex;
    return this;
  }

  translate(dx: number, dy: number, dz = 0): this {
    this.x += dx;
    this.y += dy;
    this.z += dz;
    return this;
  }

  /** Copy values from another transform. Useful for snapping to a target. */
  copyFrom(other: Transform): this {
    this.x = other.x;
    this.y = other.y;
    this.z = other.z;
    this.scaleX = other.scaleX;
    this.scaleY = other.scaleY;
    this.rotation = other.rotation;
    this.zIndex = other.zIndex;
    return this;
  }
}
