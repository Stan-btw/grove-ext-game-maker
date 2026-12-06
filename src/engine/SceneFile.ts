import type { World } from './World';
import { Entity, Component } from './Entity';
import type { TransformInit } from './Transform';
import { Sprite, type SpriteInit } from './Sprite';
import { SpriteAnimation } from './Sprite';
import { SpriteSheet, type SpriteSheetDescriptor } from './SpriteSheet';
import { KeyboardMovement, type KeyboardMovementInit } from './KeyboardMovement';
import { Tilemap, type TilemapInit } from './Tilemap';
import type { Tile } from './Tilemap';

/**
 * Data-driven scene file format. Mirrors the spirit of the
 * reference engine's `game.json`: a JSON document that fully
 * describes a scene's entities, components, and tilemaps, so
 * non-coders (and the agent) can compose scenes without writing
 * TypeScript. The same format is what the agent tool surface
 * produces and consumes.
 *
 * Each entity may have `children: EntityJSON[]` for nested
 * transforms. Children's local transforms are relative to the
 * parent; the engine composes them into world coordinates.
 * Tilemaps are entities with a `Tilemap` component (which
 * extends Entity), so they can also have children if needed.
 */
/**
 * Scene file format — discriminated on `projection`. The default
 * (orthographic, 2.5D) projects with no perspective; `perspective`
 * (3D) switches the camera to a real perspective projection with
 * `fov`/`near`/`far`. The renderer reads `projection` and wires up
 * the right three.js camera; everything else (entity tree,
 * components, prefabs) is identical between modes.
 */
export type SceneJSON =
  | {
      projection?: 'orthographic';
      name?: string;
      entities: EntityJSON[];
      camera?: never;
    }
  | {
      projection: 'perspective';
      name?: string;
      entities: EntityJSON[];
      camera?: { fov?: number; near?: number; far?: number; x?: number; y?: number; z?: number };
    }
  | {
      /** Default — no projection field means orthographic. */
      name?: string;
      entities: EntityJSON[];
    };

/** Helper: read the projection field with a default of 'orthographic'. */
export function sceneProjection(scene: SceneJSON): 'orthographic' | 'perspective' {
  return 'projection' in scene && scene.projection ? scene.projection : 'orthographic';
}

export interface EntityJSON {
  /** Optional stable id; auto-generated if omitted. Must be unique within the scene. */
  id?: string;
  name?: string;
  transform?: TransformInit;
  tags?: string[];
  components?: ComponentJSON[];
  children?: EntityJSON[];
}

/**
 * A component in a scene file. Discriminated by `type`; each
 * recognised type has its own props. Unknown types are skipped
 * with a console warning.
 *
 * Custom game-defined components register themselves at module
 * load time via `registerComponentFactory`.
 *
 * Note: `Tilemap` is a special case — it is an `Entity` subclass,
 * not a `Component`. The JSON loader treats an entity with a
 * `Tilemap` component as "this entity IS a Tilemap" and replaces
 * the entity with the Tilemap instance.
 */
export type ComponentJSON =
  | ({ type: 'Sprite' } & SpriteInit)
  | ({ type: 'SpriteAnimation' } & SpriteAnimationJSON)
  | ({ type: 'KeyboardMovement' } & KeyboardMovementInit)
  | { type: 'Tilemap'; [key: string]: unknown }
  | { type: string; [key: string]: unknown };

export interface SpriteAnimationJSON {
  sheet: SpriteSheetDescriptor;
  fps?: number;
  loop?: boolean;
  startFrame?: number;
}

export interface TilemapJSON extends TilemapInit {
  tiles?: Tile[];
}

/**
 * Component factory registry. The engine ships with built-in
 * factories (Sprite, SpriteAnimation, KeyboardMovement, Tilemap);
 * games can override or add their own by calling
 * `registerComponentFactory('Type', (json) => new MyComponent(...))`.
 */
export type ComponentFactory = (json: ComponentJSON) => Component;
const componentFactories = new Map<string, ComponentFactory>();

export function registerComponentFactory(type: string, factory: ComponentFactory): void {
  componentFactories.set(type, factory);
}

function buildComponent(json: ComponentJSON): Component | null {
  // User-registered factories take precedence over built-ins.
  const factory = componentFactories.get(json.type);
  if (factory) return factory(json);

  switch (json.type) {
    case 'Sprite': {
      const { type: _t, ...init } = json as { type: string } & SpriteInit;
      void _t;
      return new Sprite(init);
    }
    case 'SpriteAnimation': {
      const { sheet, fps, loop, startFrame } = json as SpriteAnimationJSON;
      return new SpriteAnimation({ sheet: new SpriteSheet(sheet), fps, loop, startFrame });
    }
    case 'KeyboardMovement': {
      const { type: _t, ...init } = json as { type: string } & KeyboardMovementInit;
      void _t;
      return new KeyboardMovement(init);
    }
    case 'Tilemap':
      // Tilemap is an Entity subclass, not a Component. The caller
      // (`buildEntity`) handles this by replacing the entity with
      // a Tilemap instance.
      return null;
    default:
      console.warn(`[grove:engine] loadScene: unknown component type "${json.type}", skipping`);
      return null;
  }
}

/**
 * Build the entity for a JSON description. If the JSON contains a
 * `Tilemap` component, the result is a `Tilemap` (which is itself
 * an Entity) rather than a generic Entity.
 */
export function buildEntity(parent: Entity | null, json: EntityJSON): Entity {
  const tilemapJSON = json.components?.find((c) => c.type === 'Tilemap');
  const otherComponents = json.components?.filter((c) => c.type !== 'Tilemap') ?? [];

  let e: Entity;
  if (tilemapJSON) {
    const { cols, rows, tileWidth, tileHeight, tiles } = tilemapJSON as unknown as TilemapJSON;
    e = new Tilemap({ cols, rows, tileWidth, tileHeight, tiles });
  } else {
    e = new Entity(json.name ?? json.id ?? 'entity', json.transform ?? {}, json.id);
  }

  for (const tag of json.tags ?? []) e.addTag(tag);
  for (const c of otherComponents) {
    const component = buildComponent(c);
    if (component) e.add(component);
  }
  if (parent) {
    parent.addChild(e);
  }
  for (const child of json.children ?? []) {
    buildEntity(e, child);
  }
  return e;
}

/**
 * Serialize an entity to JSON, including its components, tags,
 * and children. The result is the inverse of `buildEntity` and is
 * what undo/redo, scene snapshots, and the agent tool surface
 * produce and consume.
 */
export function entityToJson(e: Entity): EntityJSON {
  const json: EntityJSON = {
    id: e.id,
    name: e.name,
    transform: {
      x: e.transform.x,
      y: e.transform.y,
      z: e.transform.z,
      scaleX: e.transform.scaleX,
      scaleY: e.transform.scaleY,
      rotation: e.transform.rotation,
      zIndex: e.transform.zIndex,
    },
    tags: [...e.tags],
    components: componentsToJson(e),
    children: e.children.map((c) => entityToJson(c)),
  };
  return json;
}

function componentsToJson(e: Entity): ComponentJSON[] {
  const out: ComponentJSON[] = [];
  for (const c of e.components) {
    const j = componentToJson(c);
    if (j) out.push(j);
  }
  return out;
}

function componentToJson(c: Component): ComponentJSON | null {
  if (c instanceof Sprite) {
    return { type: 'Sprite', texture: c.texture, width: c.width, height: c.height, alphaTest: c.alphaTest, centered: c.centered, layer: c.layer };
  }
  if (c instanceof SpriteAnimation) {
    const s = c.sheet;
    return {
      type: 'SpriteAnimation',
      sheet: {
        image: s.image,
        imageWidth: s.imageWidth,
        frameWidth: s.frameWidth,
        frameHeight: s.frameHeight,
        frameCount: s.frameCount,
        fps: s.fps,
        loop: s.loop,
      },
    };
  }
  if (c instanceof KeyboardMovement) {
    return { type: 'KeyboardMovement', speed: c.speed, bounds: c.bounds, onBound: c.onBound };
  }
  if (c instanceof Tilemap) {
    return {
      type: 'Tilemap',
      cols: c.cols,
      rows: c.rows,
      tileWidth: c.tileWidth,
      tileHeight: c.tileHeight,
      tiles: [...c.rawTiles()],
    };
  }
  return null;
}

/** Result of a `loadScene` call. */
export interface LoadedScene {
  world: World;
  byName: Map<string, Entity>;
  byId: Map<string, Entity>;
  roots: Entity[];
}

/**
 * Load a scene from JSON into the given world. The world must be
 * empty; existing entities are not cleared. Returns a map of
 * named entities and the roots that were added, so the caller can
 * wire up references (cameras, etc.) after loading.
 */
export function loadScene(world: World, scene: SceneJSON): LoadedScene {
  if (world.entities.length > 0) {
    throw new Error('loadScene: world is not empty; create a fresh World for the scene');
  }
  const byName = new Map<string, Entity>();
  const byId = new Map<string, Entity>();
  const roots: Entity[] = [];
  for (const entityJSON of scene.entities) {
    const e = buildEntity(null, entityJSON);
    world.addEntity(e);
    roots.push(e);
    if (entityJSON.name) byName.set(entityJSON.name, e);
    if (entityJSON.id) byId.set(entityJSON.id, e);
  }
  world.fireOnLoaded();
  return { world, byName, byId, roots };
}
