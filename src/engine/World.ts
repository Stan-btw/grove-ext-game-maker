import { Camera } from './Camera';
import { Entity, type Component } from './Entity';
import { InputManager } from './InputManager';
import { AssetStore } from './AssetStore';
import { buildEntity } from './SceneFile';
import type { EntityJSON } from './SceneFile';

/**
 * World — the root container. One per game instance.
 *
 * The engine exposes two layers:
 *   - **Pure data** (this class) — entity list, camera, input,
 *     assets, event bus, fixed-step tick. Fully testable without
 *     a browser.
 *   - **Render integration** (provided by a host) — translates the
 *     world's state into a three.js scene. The engine never imports
 *     three.js; the renderer module plugs in a `RenderHook` that
 *     the world calls once per tick.
 *
 * The tick is fixed-timestep: `dt = 1/60` regardless of how often
 * `tick()` is called from the host's `requestAnimationFrame`.
 */
export type EventName = string;
export type EventHandler = (...args: unknown[]) => void;

export interface RenderHook {
  attach(world: World): void;
  detach(world: World): void;
  sync(world: World): void;
  /** Called when an entity is added to the world (root or child). */
  onEntityAdded?(entity: import('./Entity').Entity): void;
  /** Called when an entity is removed from the world (root or child). */
  onEntityRemoved?(entity: import('./Entity').Entity): void;
}

export class World {
  readonly entities: Entity[] = [];
  readonly camera: Camera;
  readonly input: InputManager;
  readonly assets: AssetStore;
  readonly events = new EventBus();
  running = false;

  /** Registered prefab templates keyed by name. Used with `spawn`. */
  readonly prefabs = new Map<string, Readonly<EntityJSON>>();

  private readonly entityMap = new Map<string, Entity>();
  private readonly nameMap = new Map<string, Entity>();
  private renderHook: RenderHook | null = null;
  private accumulator = 0;
  private _loaded = false;

  /** Fixed timestep in seconds. The world always ticks at this rate. */
  static readonly DT = 1 / 60;

  constructor() {
    this.camera = new Camera();
    this.input = new InputManager();
    this.assets = new AssetStore();
  }

  /**
   * Add an entity as a root. Throws if the entity is already in a
   * world or has a parent (children of a root are registered
   * automatically when their parent is added).
   */
  addEntity(e: Entity): this {
    if (e.world) throw new Error(`Entity ${e.id} already belongs to a world`);
    if (e.parent) throw new Error(`Entity ${e.id} has a parent; add the parent to the world instead`);
    this._registerEntity(e);
    return this;
  }

  /**
   * Internal: register an entity (and its descendants) with the
   * world. Used by `addEntity` for roots and by `Entity.addChild`
   * to inherit world membership from a parent that is already in
   * a world.
   */
  _registerEntity(e: Entity): void {
    e.world = this;
    this.entities.push(e);
    this.entityMap.set(e.id, e);
    if (e.name) this.nameMap.set(e.name, e);
    // onAttach is already called by Entity.add() — don't double-fire.
    this.renderHook?.onEntityAdded?.(e);
    for (const child of e.children) {
      this._registerEntity(child);
    }
  }

  /**
   * Remove an entity from the world. Idempotent and safe to call
   * on already-destroyed entities (it does not re-fire `onDetach`
   * in that case — the entity's `destroy()` has already done that).
   */
  removeEntity(e: Entity): void {
    const i = this.entities.indexOf(e);
    if (i < 0) return;
    this.renderHook?.onEntityRemoved?.(e);
    if (!e.destroyed) {
      for (const c of [...e.components]) {
        c.onDetach();
        c.entity = null;
      }
    }
    this.entities.splice(i, 1);
    this.entityMap.delete(e.id);
    if (e.name && this.nameMap.get(e.name) === e) {
      this.nameMap.delete(e.name);
    }
    e.world = null;
  }

  /**
   * Internal: unregister an entity and its descendants from the
   * world without firing detach callbacks. Used by
   * `Entity.removeChild` when a child is detached from a parent.
   */
  _unregisterEntity(e: Entity): void {
    for (const child of [...e.children]) {
      this._unregisterEntity(child);
    }
    this.removeEntity(e);
  }

  /** Return the entity with the given id, or undefined. */
  byId(id: string): Entity | undefined {
    return this.entityMap.get(id);
  }

  /** Return the entity with the given name, or undefined. If two
   *  entities share a name, the most recently registered one wins. */
  byName(name: string): Entity | undefined {
    return this.nameMap.get(name);
  }

  /** Return every entity with the given tag. */
  byTag(tag: string): Entity[] {
    return this.entities.filter((e) => e.hasTag(tag));
  }

  /** First entity with a component of the given class. */
  byComponent<T extends Component>(type: new (...args: never[]) => T): Entity | undefined {
    return this.entities.find((e) => e.get(type) !== undefined);
  }

  setRenderHook(hook: RenderHook | null): void {
    if (this.renderHook && this.running) this.renderHook.detach(this);
    this.renderHook = hook;
    if (this.renderHook && this.running) this.renderHook.attach(this);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    if (this.renderHook) this.renderHook.attach(this);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.renderHook) this.renderHook.detach(this);
  }

  /** Tick the world by `frameDt` seconds of real time. Internally
   *  accumulates and steps the fixed-timestep loop. */
  tick(frameDt: number): void {
    if (!this.running) return;
    if (!Number.isFinite(frameDt) || frameDt < 0) return;
    this.accumulator += Math.min(frameDt, 0.1);
    while (this.accumulator >= World.DT) {
      this.stepFixed(World.DT);
      this.accumulator -= World.DT;
    }
    this.renderHook?.sync(this);
  }

  private stepFixed(dt: number): void {
    this.camera.update(dt);
    for (const e of this.entities) {
      for (const c of e.components) c.onUpdate(dt);
    }
    this.updateWorldTransforms();
    this.input.endFrame();
    this.events.flush();
    // Sweep destroyed entities (those marked during this tick).
    for (let i = this.entities.length - 1; i >= 0; i--) {
      if (this.entities[i].destroyed) this.removeEntity(this.entities[i]);
    }
  }

  /**
   * Recompute the cached world transform for every entity in the
   * tree. Called automatically after each fixed step, before the
   * render hook's `sync`. Game code can call it explicitly to
   * force a recompute (e.g. after a batch of transform mutations
   * outside the tick).
   */
  updateWorldTransforms(): void {
    for (const e of this.entities) {
      if (e.parent === null) e._updateWorldTransform();
    }
  }

  emit(event: EventName, ...args: unknown[]): void {
    this.events.emit(event, ...args);
  }

  on(event: EventName, handler: EventHandler): () => void {
    return this.events.on(event, handler);
  }

  // ── onLoaded lifecycle ─────────────────────────────────────────

  /**
   * Fire `onLoaded` on every entity in the world. Called
   * automatically by `loadScene` after the scene JSON has been
   * fully materialised. Idempotent — subsequent calls are no-ops.
   */
  fireOnLoaded(): void {
    if (this._loaded) return;
    for (const e of this.entities) {
      if (e.parent === null) e.onLoaded();
    }
    this._loaded = true;
  }

  // ── Prefabs ────────────────────────────────────────────────────

  /** Register a prefab template that `spawn` can instatiate. */
  registerPrefab(name: string, template: EntityJSON): void {
    this.prefabs.set(name, template);
  }

  /**
   * Spawn an entity from a registered prefab. Deep-merges
   * `overrides` onto the template, builds the entity, adds it
   * to the world, and fires `onLoaded` on it if the world has
   * already been loaded.
   *
   * Returns the spawned root entity.
   */
  spawn(name: string, overrides?: Partial<EntityJSON>): Entity {
    const template = this.prefabs.get(name);
    if (!template) throw new Error(`Unknown prefab: "${name}"`);

    const merged: EntityJSON = {
      ...template,
      ...overrides,
      transform: { ...(template.transform ?? {}), ...(overrides?.transform ?? {}) },
      tags: [...(template.tags ?? []), ...(overrides?.tags ?? [])],
      components: [...(template.components ?? []), ...(overrides?.components ?? [])],
      children: overrides?.children ?? template.children,
    };

    const e = buildEntity(null, merged);
    this.addEntity(e);
    if (this._loaded) e.onLoaded();
    return e;
  }

  // ── Path-based addressing ──────────────────────────────────────

  /**
   * Return the path of indices from the root to `entity`.
   * Each index is the position within the parent's `children`
   * array (or within `entities` for roots). Returns `undefined`
   * if the entity is not in this world.
   */
  pathOf(entity: Entity): number[] | undefined {
    if (!this.entityMap.has(entity.id)) return undefined;
    const path: number[] = [];
    let current: Entity = entity;
    while (current.parent) {
      const idx = current.parent.children.indexOf(current);
      if (idx < 0) return undefined;
      path.unshift(idx);
      current = current.parent;
    }
    const rootIdx = this.entities.indexOf(current);
    if (rootIdx < 0) return undefined;
    path.unshift(rootIdx);
    return path;
  }

  /**
   * Resolve a path of indices (as returned by `pathOf`) back to
   * an entity. Returns `undefined` if no entity exists at the path.
   */
  byPath(indices: number[]): Entity | undefined {
    if (indices.length === 0) return undefined;
    const root = this.entities[indices[0]];
    if (!root) return undefined;
    let current: Entity = root;
    for (let i = 1; i < indices.length; i++) {
      current = current.children[indices[i]];
      if (!current) return undefined;
    }
    return current;
  }
}

/**
 * Simple synchronous event bus. Handlers added during a dispatch are
 * deferred to the next call to `flush` (which the world does at the
 * end of every fixed step). Handlers removed during a dispatch are
 * honored for the current call.
 */
export class EventBus {
  private readonly handlers = new Map<EventName, Set<EventHandler>>();
  private queue: Array<[EventName, unknown[]]> = [];
  private dispatching = false;

  on(event: EventName, handler: EventHandler): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler);
    return () => set?.delete(handler);
  }

  emit(event: EventName, ...args: unknown[]): void {
    if (this.dispatching) {
      this.queue.push([event, args]);
      return;
    }
    this.dispatching = true;
    try {
      const set = this.handlers.get(event);
      if (!set) return;
      for (const h of [...set]) {
        try {
          h(...args);
        } catch (err) {
          console.error(`[grove:engine] event handler for "${event}" threw:`, err);
        }
      }
    } finally {
      this.dispatching = false;
    }
  }

  flush(): void {
    if (this.queue.length === 0) return;
    const drained = this.queue;
    this.queue = [];
    for (const [event, args] of drained) {
      this.emit(event, ...args);
    }
  }
}
