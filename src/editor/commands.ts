/**
 * Concrete Command implementations for the editor. Each command
 * is a small, focused, undoable mutation. They all live in one
 * place so the editor, the agent tool surface, and the keyboard
 * shortcuts share a single history.
 *
 * Design notes:
 *  - Commands that add or remove entities capture the entity's
 *    full JSON snapshot, so undo restores the *same* id, name,
 *    components, tags, and children — not a near-duplicate.
 *  - Commands that mutate a single field capture `before` and
 *    `after`; `coalesceWith` merges a typing burst into one entry.
 *  - Commands that don't fit the snapshot pattern (e.g. a tilemap
 *    `placeTile`) capture the cell coords and the before/after
 *    tile kind, and undo writes the prior kind back.
 */
import type { Command } from './undoStack';
import {
  Entity, Component, Sprite, SpriteAnimation, KeyboardMovement, Tilemap, SpriteSheet,
  entityToJson, buildEntity, type EntityJSON, type Tile,
} from '../engine';
import type { EditorScene } from './EditorScene';

export type CommandOrigin = 'human' | 'agent' | 'template';

/** Common base for all commands — captures where the change came
 *  from so the editor can show an "edited by" badge later. */
interface OriginCommand extends Command {
  origin: CommandOrigin;
}

// ── addEntity ────────────────────────────────────────────────────

export class AddEntityCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Add Entity';
  readonly id: string;

  constructor(
    private scene: EditorScene,
    private parent: Entity | null,
    private entity: Entity,
    private index: number | null,
    origin: CommandOrigin = 'human',
  ) {
    this.origin = origin;
    this.id = `addEntity:${entity.id}`;
  }

  do(): void {
    if (this.parent) this.parent.addChild(this.entity);
    else this.scene.world.addEntity(this.entity);
    if (this.index !== null && this.parent) {
      // Move to the requested index (the parent may already have it
      // at a different position if siblings were added concurrently).
      const arr = this.parent.children;
      const cur = arr.indexOf(this.entity);
      if (cur >= 0 && cur !== this.index) {
        arr.splice(cur, 1);
        arr.splice(Math.min(this.index, arr.length), 0, this.entity);
      }
    }
    this.entity.lastModifiedBy = this.origin;
    this.entity.lastModifiedAt = Date.now();
  }

  undo(): void {
    this.entity.destroy();
  }
}

// ── removeEntity ─────────────────────────────────────────────────

export class RemoveEntityCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Delete Entity';
  readonly id: string;

  /** Captured at construction time. */
  private snapshot: EntityJSON | null = null;
  private parent: Entity | null = null;
  private index = 0;

  constructor(
    private scene: EditorScene,
    private entity: Entity,
    origin: CommandOrigin = 'human',
  ) {
    this.origin = origin;
    this.id = `removeEntity:${entity.id}`;
    this.snapshot = entityToJson(entity);
    this.parent = entity.parent;
    this.index = this.parent
      ? this.parent.children.indexOf(entity)
      : this.scene.world.entities.indexOf(entity);
  }

  do(): void {
    // If `entity` was already destroyed by a previous command,
    // re-create it from the snapshot.
    if (this.entity.destroyed) {
      if (!this.snapshot) return;
      const rehydrated = buildEntity(this.parent, this.snapshot);
      this.entity = rehydrated;
      this.reinsert();
      this.entity.lastModifiedBy = this.origin;
      this.entity.lastModifiedAt = Date.now();
      return;
    }
    this.entity.destroy();
  }

  undo(): void {
    if (!this.snapshot) return;
    const rehydrated = buildEntity(this.parent, this.snapshot);
    this.entity = rehydrated;
    this.reinsert();
    this.entity.lastModifiedBy = this.origin;
    this.entity.lastModifiedAt = Date.now();
  }

  private reinsert(): void {
    if (this.parent) {
      if (this.index >= this.parent.children.length) this.parent.addChild(this.entity);
      else {
        // Insert at a specific index: detach if already parented, then splice.
        if (this.entity.parent) this.entity.parent.removeChild(this.entity);
        this.parent.children.splice(this.index, 0, this.entity);
        this.entity.parent = this.parent;
        if (this.parent.world) this.parent.world._registerEntity(this.entity);
      }
    } else {
      this.scene.world.addEntity(this.entity);
      const arr = this.scene.world.entities;
      const cur = arr.indexOf(this.entity);
      if (cur >= 0 && this.index !== arr.length - 1) {
        arr.splice(cur, 1);
        arr.splice(Math.min(this.index, arr.length), 0, this.entity);
      }
    }
  }
}

// ── setTransform (coalesced) ─────────────────────────────────────

export class SetTransformCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Set Transform';
  readonly id: string;

  constructor(
    private entity: Entity,
    private field: 'x' | 'y' | 'z' | 'scaleX' | 'scaleY' | 'rotation' | 'zIndex',
    private before: number,
    private after: number,
    origin: CommandOrigin = 'human',
  ) {
    this.origin = origin;
    this.id = `setTransform:${entity.id}:${field}`;
  }

  do(): void {
    if (this.entity.destroyed) return;
    (this.entity.transform as unknown as Record<string, number>)[this.field] = this.after;
    this.entity.lastModifiedBy = this.origin;
    this.entity.lastModifiedAt = Date.now();
  }

  undo(): void {
    if (this.entity.destroyed) return;
    (this.entity.transform as unknown as Record<string, number>)[this.field] = this.before;
  }

  /** Merge two transform edits to the same field into one undoable
   *  step. Keeps the older `before` and the newer `after`. */
  coalesceWith(next: SetTransformCmd): SetTransformCmd | null {
    if (next.entity !== this.entity || next.field !== this.field) return null;
    return new SetTransformCmd(this.entity, this.field, this.before, next.after, this.origin);
  }
}

// ── setName ──────────────────────────────────────────────────────

export class RenameEntityCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Rename';
  readonly id: string;

  constructor(
    private entity: Entity,
    private before: string,
    private after: string,
    origin: CommandOrigin = 'human',
  ) {
    this.origin = origin;
    this.id = `rename:${entity.id}`;
  }

  do(): void {
    if (this.entity.destroyed) return;
    (this.entity as { name: string }).name = this.after;
    this.entity.lastModifiedBy = this.origin;
    this.entity.lastModifiedAt = Date.now();
  }

  undo(): void {
    if (this.entity.destroyed) return;
    (this.entity as { name: string }).name = this.before;
  }

  coalesceWith(next: RenameEntityCmd): RenameEntityCmd | null {
    if (next.entity !== this.entity) return null;
    return new RenameEntityCmd(this.entity, this.before, next.after, this.origin);
  }
}

// ── addTag / removeTag ───────────────────────────────────────────

export class AddTagCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Add Tag';
  readonly id: string;
  constructor(private entity: Entity, private tag: string, origin: CommandOrigin = 'human') {
    this.origin = origin;
    this.id = `addTag:${entity.id}:${tag}`;
  }
  do(): void {
    if (!this.entity.destroyed) {
      this.entity.addTag(this.tag);
      this.entity.lastModifiedBy = this.origin;
      this.entity.lastModifiedAt = Date.now();
    }
  }
  undo(): void { if (!this.entity.destroyed) this.entity.removeTag(this.tag); }
}

export class RemoveTagCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Remove Tag';
  readonly id: string;
  constructor(private entity: Entity, private tag: string, origin: CommandOrigin = 'human') {
    this.origin = origin;
    this.id = `removeTag:${entity.id}:${tag}`;
  }
  do(): void {
    if (!this.entity.destroyed) {
      this.entity.removeTag(this.tag);
      this.entity.lastModifiedBy = this.origin;
      this.entity.lastModifiedAt = Date.now();
    }
  }
  undo(): void { if (!this.entity.destroyed) this.entity.addTag(this.tag); }
}

// ── addComponent / removeComponent ───────────────────────────────

export class AddComponentCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Add Component';
  readonly id: string;
  constructor(
    private entity: Entity,
    private component: Component,
    private index: number | null,
    origin: CommandOrigin = 'human',
  ) {
    this.origin = origin;
    this.id = `addComponent:${entity.id}:${component.constructor.name}`;
  }
  do(): void {
    if (this.entity.destroyed) return;
    this.entity.add(this.component);
    if (this.index !== null) {
      const arr = this.entity.components;
      const cur = arr.indexOf(this.component);
      if (cur >= 0 && cur !== this.index) {
        arr.splice(cur, 1);
        arr.splice(Math.min(this.index, arr.length), 0, this.component);
      }
    }
    this.entity.lastModifiedBy = this.origin;
    this.entity.lastModifiedAt = Date.now();
  }
  undo(): void {
    if (this.entity.destroyed) return;
    this.entity.remove(this.component);
  }
}

export class RemoveComponentCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Remove Component';
  readonly id: string;
  /** JSON of the component, captured at construction so we can rebuild. */
  private json: Record<string, unknown> | null = null;
  private index = 0;

  constructor(
    private entity: Entity,
    private component: Component,
    origin: CommandOrigin = 'human',
  ) {
    this.origin = origin;
    this.id = `removeComponent:${entity.id}:${component.constructor.name}`;
    this.json = componentToJson(component);
    this.index = entity.components.indexOf(component);
  }

  do(): void {
    if (this.entity.destroyed) return;
    this.entity.remove(this.component);
    this.entity.lastModifiedBy = this.origin;
    this.entity.lastModifiedAt = Date.now();
  }

  undo(): void {
    if (this.entity.destroyed || !this.json) return;
    const c = componentFromJson(this.json);
    if (!c) return;
    this.component = c;
    this.entity.add(c);
    const arr = this.entity.components;
    const cur = arr.indexOf(c);
    if (cur >= 0 && this.index !== cur) {
      arr.splice(cur, 1);
      arr.splice(Math.min(this.index, arr.length), 0, c);
    }
  }
}

function componentToJson(c: Component): Record<string, unknown> | null {
  if (c instanceof Sprite) {
    return { type: 'Sprite', texture: c.texture, width: c.width, height: c.height, alphaTest: c.alphaTest, centered: c.centered, layer: c.layer };
  }
  if (c instanceof SpriteAnimation) {
    return {
      type: 'SpriteAnimation',
      sheet: { image: c.sheet.image, imageWidth: c.sheet.imageWidth, frameWidth: c.sheet.frameWidth, frameHeight: c.sheet.frameHeight, frameCount: c.sheet.frameCount, fps: c.sheet.fps, loop: c.sheet.loop },
    };
  }
  if (c instanceof KeyboardMovement) {
    return { type: 'KeyboardMovement', speed: c.speed, bounds: c.bounds, onBound: c.onBound };
  }
  if (c instanceof Tilemap) {
    return { type: 'Tilemap', cols: c.cols, rows: c.rows, tileWidth: c.tileWidth, tileHeight: c.tileHeight, tiles: [...c.rawTiles()] };
  }
  return null;
}

function componentFromJson(json: Record<string, unknown>): Component | null {
  switch (json.type) {
    case 'Sprite':
      return new Sprite({
        texture: String(json.texture ?? ''),
        width: Number(json.width ?? 1),
        height: Number(json.height ?? 1),
        alphaTest: Number(json.alphaTest ?? 0.5),
        centered: Boolean(json.centered ?? true),
        layer: Number(json.layer ?? 0),
      });
    case 'SpriteAnimation': {
      const s = json.sheet as Record<string, unknown>;
      return new SpriteAnimation({
        sheet: new SpriteSheet({
          image: String(s.image ?? ''),
          imageWidth: Number(s.imageWidth ?? 0),
          frameWidth: Number(s.frameWidth ?? 1),
          frameHeight: Number(s.frameHeight ?? 1),
          frameCount: Number(s.frameCount ?? 1),
          fps: Number(s.fps ?? 8),
          loop: Boolean(s.loop ?? true),
        }),
      });
    }
    case 'KeyboardMovement':
      return new KeyboardMovement({
        speed: Number(json.speed ?? 100),
        bounds: json.bounds as KeyboardMovement['bounds'],
        onBound: (json.onBound as KeyboardMovement['onBound']) ?? 'stop',
      });
    case 'Tilemap':
      // Tilemap is an Entity subclass, not a Component. The
      // caller treats the return value as a Component for
      // historical reasons; the runtime shape is identical
      // (it's still object with an `entity` field via the Entity
      // base). We cast to Component here to satisfy the type
      // checker.
      return new Tilemap({
        cols: Number(json.cols ?? 1),
        rows: Number(json.rows ?? 1),
        tileWidth: Number(json.tileWidth ?? 1),
        tileHeight: Number(json.tileHeight ?? 1),
        tiles: (json.tiles as Tile[] | undefined) ?? undefined,
      }) as unknown as Component;
    default:
      return null;
  }
}

// ── mutateComponentField (coalesced, generic) ────────────────────

/**
 * Generic per-field edit for any component. Used for Sprite.width,
 * KeyboardMovement.speed, etc. Coalesces a typing burst into one
 * undo step.
 */
export class SetComponentFieldCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Edit Component';
  readonly id: string;

  constructor(
    private component: Component,
    private field: string,
    private before: unknown,
    private after: unknown,
    origin: CommandOrigin = 'human',
  ) {
    this.origin = origin;
    this.id = `setComponentField:${componentId(component)}:${field}`;
  }

  /** Walk the dotted path, write `value` at the leaf, return a new
   *  object with the change applied. Empty paths = identity. */
  private static setPath(target: unknown, path: string, value: unknown): void {
    if (!path) return;
    const parts = path.split('.');
    let cur: Record<string, unknown> = target as Record<string, unknown>;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i]!;
      cur = cur[k] as Record<string, unknown>;
      if (!cur) return;
    }
    cur[parts[parts.length - 1]!] = value;
  }

  do(): void {
    const next = structuredClone(this.after);
    SetComponentFieldCmd.setPath(this.component, this.field, next);
    const c = this.component as { entity: Entity | null };
    if (c.entity) {
      c.entity.lastModifiedBy = this.origin;
      c.entity.lastModifiedAt = Date.now();
    }
  }

  undo(): void {
    const prev = structuredClone(this.before);
    SetComponentFieldCmd.setPath(this.component, this.field, prev);
  }

  coalesceWith(next: SetComponentFieldCmd): SetComponentFieldCmd | null {
    if (next.component !== this.component || next.field !== this.field) return null;
    return new SetComponentFieldCmd(this.component, this.field, this.before, next.after, this.origin);
  }
}

function componentId(c: Component): string {
  // Components don't have stable ids; use the entity id + class
  // name + a class-internal counter is overkill. The (entity.id +
  // class name) pair is unique enough for coalescing because the
  // editor never has two components of the same class on the same
  // entity (per the "Add component" UI which disables duplicates).
  const e = c.entity;
  return e ? `${e.id}:${c.constructor.name}` : c.constructor.name;
}

// ── placeTile / fillRegion ───────────────────────────────────────

export class PlaceTileCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Place Tile';
  readonly id: string;
  constructor(
    private tilemap: Tilemap,
    private gx: number,
    private gz: number,
    private before: Tile,
    private after: Tile,
    origin: CommandOrigin = 'human',
  ) {
    this.origin = origin;
    this.id = `placeTile:${tilemap.id}:${gx},${gz}`;
  }
  do(): void {
    this.tilemap.set(this.gx, this.gz, this.after);
    this.tilemap.lastModifiedBy = this.origin;
    this.tilemap.lastModifiedAt = Date.now();
  }
  undo(): void { this.tilemap.set(this.gx, this.gz, this.before); }
}

export class FillRegionCmd implements OriginCommand {
  origin: CommandOrigin;
  label = 'Fill Region';
  readonly id: string;
  /** Captured tiles for the affected rectangle, by index. */
  private before: Tile[] = [];
  private after: Tile[] = [];
  constructor(
    private tilemap: Tilemap,
    private x: number,
    private y: number,
    private w: number,
    private h: number,
    kind: Tile,
    origin: CommandOrigin = 'human',
  ) {
    this.origin = origin;
    this.id = `fillRegion:${tilemap.id}:${x},${y},${w},${h}`;
    for (let dz = 0; dz < h; dz++) {
      for (let dx = 0; dx < w; dx++) {
        this.before.push(tilemap.get(x + dx, y + dz));
        this.after.push(kind);
      }
    }
  }
  do(): void {
    for (let dz = 0; dz < this.h; dz++) {
      for (let dx = 0; dx < this.w; dx++) {
        this.tilemap.set(this.x + dx, this.y + dz, this.after[dz * this.w + dx] ?? null);
      }
    }
    this.tilemap.lastModifiedBy = this.origin;
    this.tilemap.lastModifiedAt = Date.now();
  }
  undo(): void {
    for (let dz = 0; dz < this.h; dz++) {
      for (let dx = 0; dx < this.w; dx++) {
        this.tilemap.set(this.x + dx, this.y + dz, this.before[dz * this.w + dx] ?? null);
      }
    }
  }
}
