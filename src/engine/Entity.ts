import type { World } from './World';
import { Transform, type TransformInit } from './Transform';

/**
 * Base class for engine components.
 *
 * A component is a unit of behavior attached to an Entity. The engine
 * calls `onAttach` once when added, `onUpdate(dt)` every frame while
 * the entity is in an active world, and `onDetach` once when removed
 * or when the entity is destroyed. Subclasses override what they
 * need; the base class is a no-op.
 *
 * Game code may import `Component` directly or use the higher-level
 * concrete components (`Sprite`, `SpriteAnimation`, `KeyboardMovement`,
 * `Trigger`) that ship with the engine.
 */
export class Component {
  entity: Entity | null = null;

  /** Called once when the component is added to an entity. */
  onAttach(): void {}

  /** Called once when the component is removed (or the entity is destroyed). */
  onDetach(): void {}

  /** Called every frame the world ticks. `dt` is in seconds, fixed-step. */
  onUpdate(_dt: number): void {}

  /** Called once when the world finishes loading from a scene file.
   *  All entities and their components are present, onAttach has
   *  already fired. Use this to resolve cross-entity references. */
  onLoaded(): void {}

  /** Convenience: the world the owning entity belongs to, if any. */
  get world(): World | null {
    return this.entity?.world ?? null;
  }

  /** Convenience: the transform of the owning entity, if any. */
  get transform(): Transform | null {
    return this.entity?.transform ?? null;
  }
}

/**
 * Node in the world. An Entity has exactly one Transform, any
 * number of Components, and zero or more child entities. All
 * behavior lives in components; entities are pure containers.
 *
 * Entities form a tree. `World.addEntity(e)` adds `e` as a root;
 * `e.addChild(c)` adds `c` as a child of `e` (and `c` is also
 * registered with the world if `e` is in one). The world maintains
 * a flat list of every entity (roots + descendants) for tick
 * iteration; renderers walk the tree for scene-graph mirroring.
 *
 * Each entity has a *local* `transform` (its own x/y/scale/etc.)
 * and a cached *world* transform (`worldX`, `worldY`, …) computed
 * each tick by composing with the parent's world transform.
 *
 * Entity IDs are stable for the lifetime of the entity and unique
 * within a World. They're used as keys in the world's entity map
 * and as identifiers in the agent tool surface.
 */
export class Entity {
  readonly id: string;
  readonly name: string;
  readonly transform: Transform;
  readonly components: Component[] = [];
  readonly tags: Set<string> = new Set();
  readonly children: Entity[] = [];

  parent: Entity | null = null;
  world: World | null = null;
  destroyed = false;
  /** Who last mutated this entity. Drives the "edited by" badge
   *  in the inspector / scene tree. Set by the editor's command
   *  pipeline; defaults to 'human' since entity creation is
   *  normally user-driven. */
  lastModifiedBy: 'human' | 'agent' | 'template' = 'human';
  /** ISO timestamp of the last mutation, when known. */
  lastModifiedAt: number = 0;

  /**
   * Cached world transform. Composed from this entity's local
   * `transform` and the parent's world transform. Recomputed by
   * `World` after each fixed step.
   */
  worldX = 0;
  worldY = 0;
  worldZ = 0;
  worldScaleX = 1;
  worldScaleY = 1;
  worldRotation = 0;
  worldZIndex = 0;

  private static nextId = 0;
  private static idPrefix = 'ent';

  constructor(name: string, transformInit: TransformInit = {}, id?: string) {
    this.id = id ?? `${Entity.idPrefix}-${++Entity.nextId}`;
    this.name = name || this.id;
    this.transform = new Transform(transformInit);
  }

  add<T extends Component>(c: T): this {
    if (this.destroyed) throw new Error(`Cannot add to destroyed entity: ${this.id}`);
    if (c.entity) throw new Error(`Component already attached to ${c.entity.id}`);
    c.entity = this;
    this.components.push(c);
    c.onAttach();
    return this;
  }

  remove(c: Component): boolean {
    const i = this.components.indexOf(c);
    if (i < 0) return false;
    c.onDetach();
    c.entity = null;
    this.components.splice(i, 1);
    return true;
  }

  /** Return the first component that is an instance of the given class. */
  get<T extends Component>(type: new (...args: never[]) => T): T | undefined {
    return this.components.find((c) => c instanceof type) as T | undefined;
  }

  hasTag(tag: string): boolean {
    return this.tags.has(tag);
  }

  addTag(tag: string): void {
    this.tags.add(tag);
  }

  removeTag(tag: string): void {
    this.tags.delete(tag);
  }

  /**
   * Add `e` as a child of this entity. The child is also registered
   * with the world if this entity is in one. Children's transforms
   * are local to the parent; the engine composes them into world
   * coordinates automatically.
   */
  addChild(e: Entity): this {
    if (e.destroyed) throw new Error(`Cannot add destroyed entity as child: ${e.id}`);
    if (e.parent) throw new Error(`Entity ${e.id} already has a parent ${e.parent.id}`);
    if (e.world) throw new Error(`Entity ${e.id} is in a world; remove it first`);
    e.parent = this;
    this.children.push(e);
    if (this.world) this.world._registerEntity(e);
    return this;
  }

  /** Remove a child from this entity's children list (and from the world, if any). */
  removeChild(e: Entity): boolean {
    const i = this.children.indexOf(e);
    if (i < 0) return false;
    this.children.splice(i, 1);
    e.parent = null;
    const w = e.world;
    if (w) w._unregisterEntity(e);
    return true;
  }

  /**
   * Mark the entity for destruction. The world removes it at the
   * end of the current tick. Destroying an entity also destroys
   * every descendant; `onDetach` fires for every component exactly
   * once.
   */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    // Destroy descendants first; they will detach from us via their
    // own destroy()'s `parent` cleanup, but we also clear this.children
    // below to break the cycle in case of weird ordering.
    for (const child of [...this.children]) child.destroy();
    // Detach from parent (if we are a child).
    if (this.parent) {
      const i = this.parent.children.indexOf(this);
      if (i >= 0) this.parent.children.splice(i, 1);
      this.parent = null;
    }
    // Detach all components.
    for (const c of [...this.components]) {
      c.onDetach();
      c.entity = null;
    }
    this.components.length = 0;
    this.children.length = 0;
    this.world?.removeEntity(this);
  }

  /**
   * Called once when the world finishes loading from a scene file.
   * Propagates to all components, then to children depth-first.
   */
  onLoaded(): void {
    for (const c of this.components) c.onLoaded();
    for (const child of this.children) child.onLoaded();
  }

  /**
   * Recursively compute the world transform by composing this
   * entity's local transform with its parent's. Called by the
   * world after each fixed step; do not call from game code.
   */
  _updateWorldTransform(): void {
    if (this.parent) {
      const p = this.parent;
      const t = this.transform;
      this.worldX = p.worldX + t.x * p.worldScaleX;
      this.worldY = p.worldY + t.y * p.worldScaleY;
      this.worldZ = p.worldZ + t.z;
      this.worldScaleX = p.worldScaleX * t.scaleX;
      this.worldScaleY = p.worldScaleY * t.scaleY;
      this.worldRotation = p.worldRotation + t.rotation;
      this.worldZIndex = p.worldZIndex + t.zIndex;
    } else {
      this.worldX = this.transform.x;
      this.worldY = this.transform.y;
      this.worldZ = this.transform.z;
      this.worldScaleX = this.transform.scaleX;
      this.worldScaleY = this.transform.scaleY;
      this.worldRotation = this.transform.rotation;
      this.worldZIndex = this.transform.zIndex;
    }
    for (const child of this.children) {
      child._updateWorldTransform();
    }
  }
}
