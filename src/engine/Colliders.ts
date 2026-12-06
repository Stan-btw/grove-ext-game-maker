/**
 * Collider components — pure data, paired with a Collision system
 * that the engine owns. Three collider shapes are supported:
 *
 *   - **BoxCollider** — axis-aligned bounding box in local space.
 *   - **SphereCollider** — sphere of given radius.
 *   - **OBBCollider** — oriented bounding box, defined by a
 *     half-extent plus a rotation. Cheaper than full mesh-vs-mesh
 *     but more flexible than AABB.
 *
 * Collisions are resolved by a sphere-vs-AABB swept test in
 * `CharacterController` and any user-driven movement. The
 * `Collider` system is registered by game code; the components
 * themselves only carry the shape data.
 *
 * No three.js imports — the engine's collision system is pure.
 */

import { Component } from './Entity';

export type ColliderKind = 'box' | 'sphere' | 'obb';

export interface BaseColliderInit {
  /** Whether this collider is a static obstacle (no response when
   *  something runs into it). Dynamic colliders push back; static
   *  ones don't move but still block. Default: static. */
  isStatic?: boolean;
  /** Optional tag for filtering. "ground" colliders only collide
   *  with colliders tagged "player", etc. Untagged colliders
   *  collide with everything. */
  filterTag?: string;
}

abstract class BaseCollider extends Component {
  abstract readonly kind: ColliderKind;
  isStatic: boolean;
  filterTag?: string;
  constructor(init: BaseColliderInit = {}) {
    super();
    this.isStatic = init.isStatic ?? true;
    this.filterTag = init.filterTag;
  }
}

/** Axis-aligned bounding box in local space. The transform handles
 *  world rotation, so use OBBCollider if you need non-axis-aligned. */
export interface BoxColliderInit extends BaseColliderInit {
  width: number;
  height: number;
  /** Local-space offset from the entity origin. */
  offset?: { x: number; y: number; z?: number };
}
export class BoxCollider extends BaseCollider {
  readonly kind: ColliderKind = 'box';
  width: number;
  height: number;
  offset: { x: number; y: number; z: number };
  constructor(init: BoxColliderInit) {
    super(init);
    this.width = init.width;
    this.height = init.height;
    this.offset = { x: 0, y: 0, z: 0, ...(init.offset ?? {}) };
  }
}

/** Sphere of given radius. The cheapest shape; use it liberally
 *  for character movement. */
export interface SphereColliderInit extends BaseColliderInit {
  radius: number;
  offset?: { x: number; y: number; z?: number };
}
export class SphereCollider extends BaseCollider {
  readonly kind: ColliderKind = 'sphere';
  radius: number;
  offset: { x: number; y: number; z: number };
  constructor(init: SphereColliderInit) {
    super(init);
    this.radius = init.radius;
    this.offset = { x: 0, y: 0, z: 0, ...(init.offset ?? {}) };
  }
}

/** Oriented bounding box — half-extent + rotation. Use this when
 *  the entity's own rotation should rotate the collider with it. */
export interface OBBColliderInit extends BaseColliderInit {
  halfWidth: number;
  halfHeight: number;
  /** Local-space rotation in radians. If omitted, follows the
   *  entity's transform.rotation. */
  rotation?: number;
  offset?: { x: number; y: number; z?: number };
}
export class OBBCollider extends BaseCollider {
  readonly kind: ColliderKind = 'obb';
  halfWidth: number;
  halfHeight: number;
  rotation: number;
  offset: { x: number; y: number; z: number };
  constructor(init: OBBColliderInit) {
    super(init);
    this.halfWidth = init.halfWidth;
    this.halfHeight = init.halfHeight;
    this.rotation = init.rotation ?? 0;
    this.offset = { x: 0, y: 0, z: 0, ...(init.offset ?? {}) };
  }
}
