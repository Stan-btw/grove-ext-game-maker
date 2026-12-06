/**
 * Camera — pure data. Two projections are supported:
 *
 *   - **orthographic** (default, 2.5D): x/y are world units, `zoom`
 *     scales the view, no perspective. `z` is the camera's z offset
 *     from the scene origin.
 *   - **perspective** (3D): `fov` is degrees, `near`/`far` are
 *     clipping planes; x/y are world coords, `z` is the camera's
 *     z position.
 *
 * `follow(target, { lerp })` smooths toward an entity's position
 * each frame; `lerp = 1` snaps, `lerp = 0.1` is a gentle follow.
 * Outside the renderer, the camera is pure data — no three.js
 * imports, no side effects.
 */
export type CameraProjection = 'orthographic' | 'perspective';

export class Camera {
  x = 0;
  y = 0;
  /** z offset. For orthographic, near-far range. For perspective, camera z position. */
  z = 0;
  /** Orthographic zoom only. 1 = default. */
  zoom = 1;

  projection: CameraProjection = 'orthographic';
  /** Field of view in degrees, perspective only. */
  fov = 60;
  near = 0.1;
  far = 1000;

  /** Optional rotation around the y axis (radians) for perspective cameras. */
  yaw = 0;
  /** Optional tilt (radians) for perspective cameras. */
  pitch = 0;

  private followTarget: { x: number; y: number; z?: number } | null = null;
  private followLerp = 0.1;

  follow(target: { x: number; y: number; z?: number }, opts: { lerp?: number } = {}): void {
    this.followTarget = target;
    if (opts.lerp !== undefined) this.followLerp = opts.lerp;
  }

  unfollow(): void {
    this.followTarget = null;
  }

  /** Step the camera one tick. Called by the world; not normally user-driven. */
  update(dt: number): void {
    if (!this.followTarget) return;
    if (this.followLerp >= 1) {
      this.x = this.followTarget.x;
      this.y = this.followTarget.y;
      if (this.followTarget.z !== undefined) this.z = this.followTarget.z;
      return;
    }
    // Frame-rate independent lerp: convert the per-second lerp rate
    // into a per-tick fraction. dt=1/60s, lerp=0.1 → fraction ≈ 0.00166.
    const k = 1 - Math.pow(1 - this.followLerp, dt * 60);
    this.x += (this.followTarget.x - this.x) * k;
    this.y += (this.followTarget.y - this.y) * k;
    if (this.followTarget.z !== undefined) {
      this.z += (this.followTarget.z - this.z) * k;
    }
  }
}
