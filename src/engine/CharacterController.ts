/**
 * CharacterController — first-person / third-person character
 * movement. Reads the input axis, applies WASD-style movement,
 * mouse-look (yaw + pitch), jump + gravity, and a sphere-vs-AABB
 * collision response against `BoxCollider` / `OBBCollider`
 * components elsewhere in the world.
 *
 * No physics engine: collision is sphere-vs-AABB swept tests,
 * per the engine scope. The character has a `SphereCollider`
 * implicitly (radius defaults to 0.4 world units). Static
 * obstacles are detected by scanning for entities with a
 * `BoxCollider` or `OBBCollider` whose `isStatic` is true.
 *
 * Mouse-look is opt-in (set `look = true`); in pure keyboard
 * mode the camera follows the character with `cameraFollow`.
 */

import { Component } from './Entity';
import { BoxCollider } from './Colliders';
import { OBBCollider } from './Colliders';

export interface CharacterControllerInit {
  /** Movement speed in world units per second. Default 5. */
  speed?: number;
  /** Jump impulse. Default 8. */
  jumpSpeed?: number;
  /** Gravity, world units per second². Default 25. */
  gravity?: number;
  /** Collision radius. Default 0.4. */
  radius?: number;
  /** Whether mouse-look is enabled. Default false (pure keyboard). */
  look?: boolean;
  /** Mouse sensitivity (radians per pixel). Default 0.002. */
  mouseSensitivity?: number;
  /** Have the world's camera follow the character. Default true. */
  cameraFollow?: boolean;
  /** Initial yaw (radians). Default 0. */
  initialYaw?: number;
  /** Initial pitch (radians). Default 0. */
  initialPitch?: number;
}

export class CharacterController extends Component {
  speed: number;
  jumpSpeed: number;
  gravity: number;
  radius: number;
  look: boolean;
  mouseSensitivity: number;
  cameraFollow: boolean;
  yaw: number;
  pitch: number;
  /** Vertical velocity in world units per second. */
  vy = 0;
  /** True while the character is on the ground. */
  onGround = false;
  /** Set to true to consume a jump on the next update. */
  private _wantsJump = false;

  constructor(init: CharacterControllerInit = {}) {
    super();
    this.speed = init.speed ?? 5;
    this.jumpSpeed = init.jumpSpeed ?? 8;
    this.gravity = init.gravity ?? 25;
    this.radius = init.radius ?? 0.4;
    this.look = init.look ?? false;
    this.mouseSensitivity = init.mouseSensitivity ?? 0.002;
    this.cameraFollow = init.cameraFollow ?? true;
    this.yaw = init.initialYaw ?? 0;
    this.pitch = init.initialPitch ?? 0;
  }

  /** Call from input layer on a "jump" event. */
  requestJump(): void {
    this._wantsJump = true;
  }

  /** Call from input layer with the mouse delta in pixels. */
  addMouseDelta(dx: number, dy: number): void {
    if (!this.look) return;
    this.yaw -= dx * this.mouseSensitivity;
    this.pitch -= dy * this.mouseSensitivity;
    // Clamp pitch to avoid gimbal lock.
    const lim = Math.PI / 2 - 0.01;
    if (this.pitch > lim) this.pitch = lim;
    if (this.pitch < -lim) this.pitch = -lim;
  }

  onAttach(): void {
    if (!this.cameraFollow) return;
    const w = this.world;
    const e = this.entity;
    if (!w || !e) return;
    w.camera.follow({ x: e.transform.x, y: e.transform.y, z: e.transform.z }, { lerp: 1 });
    w.camera.yaw = this.yaw;
    w.camera.pitch = this.pitch;
  }

  onUpdate(dt: number): void {
    const w = this.world;
    const e = this.entity;
    if (!w || !e) return;
    const t = e.transform;

    // Movement direction in world space, derived from the input axis
    // and the character's yaw. Yaw rotates around the y axis; the
    // input axis maps onto the (forward, right) plane in the XZ
    // directions.
    const axis = w.input.axis();
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const dx = (fwdX * axis.dy + rightX * axis.dx) * this.speed * dt;
    const dz = (fwdZ * axis.dy + rightZ * axis.dx) * this.speed * dt;

    // Jump / gravity.
    if (this._wantsJump && this.onGround) {
      this.vy = this.jumpSpeed;
      this.onGround = false;
    }
    this._wantsJump = false;
    this.vy -= this.gravity * dt;

    // Resolve collisions by sweeping the sphere against AABBs in
    // the world. We do x, then y, then z — this is the classic
    // sliding-against-walls decomposition.
    this._moveAxis(dx, 0, 0);
    this.onGround = false;
    this._moveAxis(0, this.vy * dt, 0);
    this._moveAxis(0, 0, dz);

    // If the character has a camera follow, keep the camera glued
    // to its position.
    if (this.cameraFollow) {
      w.camera.x = t.x;
      w.camera.y = t.y;
      w.camera.z = t.z;
      w.camera.yaw = this.yaw;
      w.camera.pitch = this.pitch;
    }
  }

  /** Move along a single axis and resolve collisions against
   *  static AABB / OBB colliders. The axis is the dominant axis of
   *  motion this step; the other two are zero. */
  private _moveAxis(dx: number, dy: number, dz: number): void {
    if (dx === 0 && dy === 0 && dz === 0) return;
    const w = this.world;
    const e = this.entity;
    if (!w || !e) return;
    const t0 = e.transform;
    const nx = t0.x + dx;
    const ny = t0.y + dy;
    const nz = t0.z + dz;
    const r = this.radius;

    // Collect obstacles: BoxCollider / OBBCollider on any entity in
    // the world, optionally filtered to the local neighborhood.
    for (const other of w.entities) {
      if (other === e) continue;
      const box = other.get(BoxCollider) as BoxCollider | undefined;
      if (box && box.isStatic) {
        // AABB in world space: take the entity's world transform
        // and the box's local offset + size.
        const cx = other.worldX + box.offset.x * other.worldScaleX;
        const cy = other.worldY + box.offset.y * other.worldScaleY;
        const cz = (other.worldZ ?? 0) + box.offset.z;
        const hw = (box.width * other.worldScaleX) / 2;
        const hh = (box.height * other.worldScaleY) / 2;
        const minX = cx - hw, maxX = cx + hw;
        const minY = cy - hh, maxY = cy + hh;
        const minZ = cz - hh, maxZ = cz + hh;
        // Sphere-vs-AABB overlap test, then resolve.
        const closestX = clamp(nx, minX, maxX);
        const closestY = clamp(ny, minY, maxY);
        const closestZ = clamp(nz, minZ, maxZ);
        const ddx = nx - closestX;
        const ddy = ny - closestY;
        const ddz = nz - closestZ;
        const dist2 = ddx * ddx + ddy * ddy + ddz * ddz;
        if (dist2 < r * r) {
          // Push the character out along the dominant axis of the
          // collision. This is the cheap "slide along walls"
          // behaviour.
          if (Math.abs(dx) > 0 && ((ny > minY && ny < maxY) || Math.abs(ddy) < 1e-6)) {
            // x-axis collision
            t0.x = (ddx < 0) ? minX - r : maxX + r;
          } else if (Math.abs(dy) > 0) {
            // y-axis collision
            if (ddy < 0) {
              t0.y = minY - r;
              this.onGround = true;
            } else {
              t0.y = maxY + r;
            }
            this.vy = 0;
          } else if (Math.abs(dz) > 0) {
            t0.z = (ddz < 0) ? minZ - r : maxZ + r;
          }
          return;
        }
      }
      const obb = other.get(OBBCollider) as OBBCollider | undefined;
      if (obb && obb.isStatic) {
        // For the moment OBB resolves as an AABB at the entity's
        // world position; a full OBB-vs-sweep would rotate into the
        // OBB's local frame. This is good enough for level design;
        // games that need true OBB collision should add it later.
        const cx = other.worldX + obb.offset.x * other.worldScaleX;
        const cy = other.worldY + obb.offset.y * other.worldScaleY;
        const cz = (other.worldZ ?? 0) + obb.offset.z;
        const hw = obb.halfWidth * other.worldScaleX;
        const hh = obb.halfHeight * other.worldScaleY;
        const minX = cx - hw, maxX = cx + hw;
        const minY = cy - hh, maxY = cy + hh;
        const minZ = cz - hh, maxZ = cz + hh;
        const closestX = clamp(nx, minX, maxX);
        const closestY = clamp(ny, minY, maxY);
        const closestZ = clamp(nz, minZ, maxZ);
        const ddx = nx - closestX;
        const ddy = ny - closestY;
        const ddz = nz - closestZ;
        const dist2 = ddx * ddx + ddy * ddy + ddz * ddz;
        if (dist2 < r * r) {
          if (Math.abs(dx) > 0) t0.x = (ddx < 0) ? minX - r : maxX + r;
          else if (Math.abs(dy) > 0) {
            if (ddy < 0) { t0.y = minY - r; this.onGround = true; }
            else t0.y = maxY + r;
            this.vy = 0;
          } else if (Math.abs(dz) > 0) t0.z = (ddz < 0) ? minZ - r : maxZ + r;
          return;
        }
      }
    }
    t0.x = nx;
    t0.y = ny;
    t0.z = nz;
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
