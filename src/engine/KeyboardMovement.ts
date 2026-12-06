import { Component } from './Entity';

/**
 * KeyboardMovement — translates input axis into a transform change.
 * Pure data: the engine's render hook reads the entity's transform
 * each frame; this component just updates it.
 *
 * `speed` is in world units per second. `bounds` is optional and
 * clamps the entity to a rectangle.
 */
export interface KeyboardMovementInit {
  speed?: number;
  bounds?: { x: number; y: number; width: number; height: number };
  /** Optional tag emitted as a 'collide' event when an axis key is held but the entity is at the bound. */
  onBound?: 'stop' | 'wrap' | 'bump';
}

export class KeyboardMovement extends Component {
  speed: number;
  bounds?: { x: number; y: number; width: number; height: number };
  onBound: 'stop' | 'wrap' | 'bump';

  constructor(init: KeyboardMovementInit = {}) {
    super();
    this.speed = init.speed ?? 100;
    this.bounds = init.bounds;
    this.onBound = init.onBound ?? 'stop';
  }

  onUpdate(dt: number): void {
    if (!this.entity) return;
    const world = this.world;
    if (!world) return;
    const axis = world.input.axis();
    if (axis.dx === 0 && axis.dy === 0) return;
    const t = this.entity.transform;
    const dx = axis.dx * this.speed * dt;
    const dy = axis.dy * this.speed * dt;
    if (!this.bounds) {
      t.translate(dx, dy);
      return;
    }
    const minX = this.bounds.x;
    const minY = this.bounds.y;
    const maxX = this.bounds.x + this.bounds.width;
    const maxY = this.bounds.y + this.bounds.height;
    let nx = clamp(t.x + dx, minX, maxX);
    let ny = clamp(t.y + dy, minY, maxY);
    if (this.onBound === 'wrap') {
      const w = this.bounds.width;
      const h = this.bounds.height;
      if (t.x + dx < minX) nx = maxX;
      else if (t.x + dx > maxX) nx = minX;
      if (t.y + dy < minY) ny = maxY;
      else if (t.y + dy > maxY) ny = minY;
      void w;
      void h;
    }
    t.x = nx;
    t.y = ny;
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
