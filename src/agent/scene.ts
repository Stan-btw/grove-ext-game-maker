import type { ToolDef } from "../types";
import {
  buildSceneSnapshot,
  emitSceneTool,
  getRegisteredWorld,
} from '../engine/toolSurface';
import { Entity, Sprite, SpriteAnimation, SpriteSheet, KeyboardMovement, Tilemap } from '../engine';

let screenshotCanvas: HTMLCanvasElement | null = null;

export function setScreenshotCanvas(c: HTMLCanvasElement | null): void {
  screenshotCanvas = c;
}

export function getScreenshotCanvas(): HTMLCanvasElement | null {
  return screenshotCanvas;
}

export const sceneTools: ToolDef[] = [
  {
    name: 'inspectScene',
    category: 'core',
    promptLine:
      'inspectScene {} — return a JSON snapshot of the current game scene: every entity with its id, transform, sprite, animation, and tags; every tilemap with its grid; and the camera position.',
    execute: async () => {
      const snapshot = buildSceneSnapshot();
      return JSON.stringify(snapshot, null, 2);
    },
  },

  {
    name: 'addEntity',
    category: 'core',
    promptLine:
      'addEntity {"x": 0, "y": 0, "sprite": "...", "tags": ["player"]} — add a new entity at the given (x, y). "sprite" is optional; if provided the entity gets a Sprite component.',
    execute: async (args) => {
      const world = getRegisteredWorld();
      if (!world) return 'No active game world. Open a game scene first.';
      const x = Number(args.x ?? 0);
      const y = Number(args.y ?? 0);
      const name = String(args.name ?? `entity-${world.entities.length}`);
      const entity = new Entity(name, { x, y });
      if (args.sprite) {
        entity.add(new Sprite({
          texture: String(args.sprite),
          width: Number(args.width ?? 16),
          height: Number(args.height ?? 16),
          alphaTest: Number(args.alphaTest ?? 0.5),
        }));
      }
      if (args.tags) {
        const tags = Array.isArray(args.tags) ? args.tags : [String(args.tags)];
        for (const t of tags) entity.addTag(t);
      }
      world.addEntity(entity);
      emitSceneTool({ type: 'addEntity', payload: { id: entity.id, x, y, name } });
      return `Entity added: ${entity.id} ("${entity.name}") at (${x}, ${y})`;
    },
  },

  {
    name: 'removeEntity',
    category: 'core',
    promptLine:
      'removeEntity {"id": "ent-1"} — remove the entity with the given id from the scene.',
    execute: async (args) => {
      const world = getRegisteredWorld();
      if (!world) return 'No active game world.';
      const id = String(args.id ?? '');
      if (!id) return 'removeEntity requires an "id" argument.';
      const entity = world.byId(id);
      if (!entity) return `No entity with id "${id}".`;
      entity.destroy();
      emitSceneTool({ type: 'removeEntity', payload: { id } });
      return `Entity "${id}" removed.`;
    },
  },

  {
    name: 'setTransform',
    category: 'core',
    promptLine:
      'setTransform {"id": "ent-1", "x": 5, "y": 3} — set the position (and optionally scaleX, scaleY, rotation, zIndex) of an entity.',
    execute: async (args) => {
      const world = getRegisteredWorld();
      if (!world) return 'No active game world.';
      const id = String(args.id ?? '');
      if (!id) return 'setTransform requires an "id" argument.';
      const entity = world.byId(id);
      if (!entity) return `No entity with id "${id}".`;
      const t = entity.transform;
      if (args.x !== undefined) t.x = Number(args.x);
      if (args.y !== undefined) t.y = Number(args.y);
      if (args.scaleX !== undefined) t.scaleX = Number(args.scaleX);
      if (args.scaleY !== undefined) t.scaleY = Number(args.scaleY);
      if (args.rotation !== undefined) t.rotation = Number(args.rotation);
      if (args.zIndex !== undefined) t.zIndex = Number(args.zIndex);
      emitSceneTool({ type: 'setTransform', payload: { id, ...args } });
      return `Transform updated for "${id}".`;
    },
  },

  {
    name: 'setSprite',
    category: 'core',
    promptLine:
      'setSprite {"id": "ent-1", "texture": "player", "width": 16, "height": 16} — set or replace the Sprite component on an entity. Omit "texture" to remove the sprite.',
    execute: async (args) => {
      const world = getRegisteredWorld();
      if (!world) return 'No active game world.';
      const id = String(args.id ?? '');
      if (!id) return 'setSprite requires an "id" argument.';
      const entity = world.byId(id);
      if (!entity) return `No entity with id "${id}".`;
      const existing = entity.get(Sprite);
      if (args.texture) {
        if (existing) {
          existing.texture = String(args.texture);
          existing.width = Number(args.width ?? existing.width);
          existing.height = Number(args.height ?? existing.height);
        } else {
          entity.add(new Sprite({
            texture: String(args.texture),
            width: Number(args.width ?? 16),
            height: Number(args.height ?? 16),
            alphaTest: Number(args.alphaTest ?? 0.5),
          }));
        }
      } else if (existing) {
        entity.remove(existing);
      }
      emitSceneTool({ type: 'setSprite', payload: { id, ...args } });
      return `Sprite updated for "${id}".`;
    },
  },

  {
    name: 'placeTile',
    category: 'core',
    promptLine:
      'placeTile {"tilemap": "tilemap-1", "gx": 3, "gz": 4, "kind": "stone"} — place a tile on a named tilemap. Set kind to null to erase.',
    execute: async (args) => {
      const world = getRegisteredWorld();
      if (!world) return 'No active game world.';
      const id = String(args.tilemap ?? '').trim();
      if (!id) return 'placeTile requires a "tilemap" argument.';
      const entity = world.byId(id);
      if (!entity || !(entity instanceof Tilemap)) return `No tilemap with id "${id}".`;
      const gx = Number(args.gx);
      const gz = Number(args.gz);
      if (!Number.isFinite(gx) || !Number.isFinite(gz)) return 'gx and gz must be finite numbers.';
      const kind = args.kind === null || args.kind === undefined ? null : String(args.kind);
      entity.set(gx, gz, kind);
      emitSceneTool({ type: 'placeTile', payload: { tilemap: id, gx, gz, kind } });
      return `Tile (${gx}, ${gz}) set to "${kind}".`;
    },
  },

  {
    name: 'fillRegion',
    category: 'core',
    promptLine:
      'fillRegion {"tilemap": "tilemap-1", "gx": 0, "gz": 0, "w": 5, "h": 5, "kind": "grass"} — fill a rectangular region of a tilemap with a single tile kind.',
    execute: async (args) => {
      const world = getRegisteredWorld();
      if (!world) return 'No active game world.';
      const id = String(args.tilemap ?? '').trim();
      if (!id) return 'fillRegion requires a "tilemap" argument.';
      const entity = world.byId(id);
      if (!entity || !(entity instanceof Tilemap)) return `No tilemap with id "${id}".`;
      const gx = Number(args.gx ?? 0);
      const gz = Number(args.gz ?? 0);
      const w = Number(args.w ?? 1);
      const h = Number(args.h ?? 1);
      const kind = args.kind === null ? null : String(args.kind ?? '');
      entity.fillRect(gx, gz, w, h, kind);
      emitSceneTool({ type: 'fillRegion', payload: { tilemap: id, gx, gz, w, h, kind } });
      return `Region (${gx}, ${gz})–(${gx + w - 1}, ${gz + h - 1}) filled with "${kind}".`;
    },
  },

  {
    name: 'eraseTile',
    category: 'core',
    promptLine:
      'eraseTile {"tilemap": "tilemap-1", "gx": 3, "gz": 4} — erase a single tile (set it to null).',
    execute: async (args) => {
      const world = getRegisteredWorld();
      if (!world) return 'No active game world.';
      const id = String(args.tilemap ?? '').trim();
      if (!id) return 'eraseTile requires a "tilemap" argument.';
      const entity = world.byId(id);
      if (!entity || !(entity instanceof Tilemap)) return `No tilemap with id "${id}".`;
      const gx = Number(args.gx);
      const gz = Number(args.gz);
      if (!Number.isFinite(gx) || !Number.isFinite(gz)) return 'gx and gz must be finite numbers.';
      entity.set(gx, gz, null);
      emitSceneTool({ type: 'eraseTile', payload: { tilemap: id, gx, gz } });
      return `Tile (${gx}, ${gz}) erased.`;
    },
  },

  {
    name: 'screenshot',
    category: 'core',
    promptLine:
      'screenshot {} — capture the current state of the game canvas as a data-URL and return its length in bytes.',
    execute: async () => {
      const canvas = getScreenshotCanvas();
      if (!canvas) return 'No canvas registered for screenshot.';
      try {
        const dataUrl = canvas.toDataURL('image/png');
        return `Screenshot captured (${dataUrl.length} bytes).`;
      } catch (err) {
        return `Screenshot failed: ${err}`;
      }
    },
  },

  {
    name: 'setBehavior',
    category: 'core',
    promptLine:
      'setBehavior {"id": "ent-1", "component": "KeyboardMovement", "speed": 4} — add or update a component on an entity. Supported: KeyboardMovement (speed). Pass component: null to remove.',
    execute: async (args) => {
      const world = getRegisteredWorld();
      if (!world) return 'No active game world.';
      const id = String(args.id ?? '');
      if (!id) return 'setBehavior requires an "id" argument.';
      const entity = world.byId(id);
      if (!entity) return `No entity with id "${id}".`;
      const component = String(args.component ?? '').trim();
      if (component === 'KeyboardMovement') {
        const existing = entity.get(KeyboardMovement);
        if (args.speed !== undefined && args.speed !== null) {
          const speed = Number(args.speed);
          if (existing) {
            existing.speed = speed;
          } else {
            entity.add(new KeyboardMovement({ speed }));
          }
          emitSceneTool({ type: 'setBehavior', payload: { id, component, speed } });
          return `KeyboardMovement set on "${id}" (speed=${speed}).`;
        }
        if (existing) {
          entity.remove(existing);
          emitSceneTool({ type: 'setBehavior', payload: { id, component: null } });
          return `KeyboardMovement removed from "${id}".`;
        }
        return `"${id}" has no KeyboardMovement to remove.`;
      }
      if (component === 'null' || component === '' || component === null) {
        emitSceneTool({ type: 'setBehavior', payload: { id, component: null } });
        return `Behavior cleared for "${id}".`;
      }
      return `Unknown component "${component}". Supported: KeyboardMovement.`;
    },
  },
];

/** Set of scene tool names for fast membership checks. */
export const SCENE_TOOL_NAMES: ReadonlySet<string> = new Set(sceneTools.map((t) => t.name));
