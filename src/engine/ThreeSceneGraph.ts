import type { World, RenderHook } from './World';
import { Entity } from './Entity';
import * as THREE from 'three';

/**
 * ThreeSceneGraph — mirror the engine's entity tree to a three.js
 * scene. The engine itself never imports three.js; this module is
 * the host integration that turns pure data into draw calls.
 *
 * Each entity gets a `THREE.Group` keyed by `Entity.id`. Children's
 * nodes are nested under their parent's, so three.js's standard
 * transformation chain handles local-vs-world coordinates.
 *
 * On every `sync()` (called by the world after each frame's
 * accumulated fixed steps), the cached world transform of every
 * entity is copied to its three.js node's position/rotation/scale.
 * The world recomputes world transforms before `sync()` automatically
 * inside `stepFixed`.
 *
 * Tilemaps are passed through as plain groups; the host (game code)
 * is responsible for populating the tilemap group with the actual
 * tile sprites, because the engine has no knowledge of texture
 * assets. See `MiniAdventureScene` for an example.
 *
 * Usage:
 *   const world = new World();
 *   const scene = new THREE.Scene();
 *   const graph = new ThreeSceneGraph(scene);
 *   world.setRenderHook(graph);
 *   world.start();
 *   // ... add entities; graph mirrors the tree automatically
 */
export class ThreeSceneGraph implements RenderHook {
  readonly scene: THREE.Scene;
  /** Map from entity id → three.js node. Mirrors the entity tree. */
  readonly nodes = new Map<string, THREE.Object3D>();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  attach(world: World): void {
    for (const e of world.entities) {
      if (e.parent === null) this._ensureNode(e);
    }
    void world;
  }

  /** RenderHook: called when an entity is added to the world. */
  onEntityAdded(e: import('./Entity').Entity): void {
    this._ensureNode(e);
  }

  /** RenderHook: called when an entity is removed from the world. */
  onEntityRemoved(e: import('./Entity').Entity): void {
    this.forgetEntity(e);
  }

  detach(_world: World): void {
    for (const node of this.nodes.values()) {
      node.removeFromParent();
    }
    this.nodes.clear();
  }

  /**
   * Sync three.js node transforms from the cached world transforms.
   * Z is composed: `worldZ` for true 3D depth plus `worldZIndex`
   * (negated, scaled) for the 2.5D draw-order knob. Rotation is
   * applied around the z axis; 3D rotations (yaw/pitch/roll) come
   * from the camera and mesh components.
   */
  sync(world: World): void {
    for (const e of world.entities) {
      const node = this.nodes.get(e.id);
      if (!node) continue;
      node.position.set(e.worldX, e.worldY, e.worldZ - e.worldZIndex * 0.001);
      node.rotation.z = e.worldRotation;
      node.scale.set(e.worldScaleX, e.worldScaleY, 1);
    }
  }

  /**
   * Get or create the three.js node for an entity. Recursively
   * ensures ancestors and children exist. New nodes are added to
   * the scene root (or to the parent's three node if the entity
   * has a parent).
   */
  private _ensureNode(e: Entity): THREE.Object3D {
    let node = this.nodes.get(e.id);
    if (node) return node;

    node = new THREE.Group();
    node.name = e.name;
    node.userData['entityId'] = e.id;
    this.nodes.set(e.id, node);

    if (e.parent) {
      const parentNode = this._ensureNode(e.parent);
      parentNode.add(node);
    } else {
      this.scene.add(node);
    }

    for (const child of e.children) {
      this._ensureNode(child);
    }
    return node;
  }

  /**
   * Look up the entity that owns a three.js object, by walking up
   * to a group with a `userData.entityId` and resolving it against
   * the world.
   */
  entityForNode(node: THREE.Object3D, world: World): import('./Entity').Entity | undefined {
    let current: THREE.Object3D | null = node;
    while (current) {
      const id = current.userData['entityId'] as string | undefined;
      if (id) return world.byId(id);
      current = current.parent;
    }
    return undefined;
  }

  /**
   * Drop the three.js node for an entity (and any descendants that
   * no longer have a parent in the entity tree). Called from the
   * world's entity lifecycle hooks — not from game code.
   */
  forgetEntity(e: Entity): void {
    const node = this.nodes.get(e.id);
    if (node) {
      node.removeFromParent();
      this.nodes.delete(e.id);
    }
    for (const child of e.children) {
      this.forgetEntity(child);
    }
  }
}
