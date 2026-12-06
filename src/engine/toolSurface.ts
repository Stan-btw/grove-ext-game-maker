import type { World } from './World';
import { Entity } from './Entity';
import { Sprite, SpriteAnimation } from './Sprite';
import { KeyboardMovement } from './KeyboardMovement';
import { Tilemap } from './Tilemap';

export interface SceneEntitySnapshot {
  id: string;
  name: string;
  tags: string[];
  transform: {
    x: number; y: number;
    scaleX: number; scaleY: number;
    rotation: number; zIndex: number;
  };
  sprite: { texture: string; width: number; height: number; alphaTest: number; layer: number } | null;
  animation: { currentFrame: number; frameCount: number; fps: number; loop: boolean; playing: boolean } | null;
  movement: { speed: number } | null;
}

export interface TilemapSnapshot {
  id: string;
  cols: number;
  rows: number;
  tiles: (string | null)[];
}

export interface SceneSnapshot {
  entities: SceneEntitySnapshot[];
  tilemaps: TilemapSnapshot[];
  camera: { x: number; y: number };
}

export type SceneToolEventType =
  | 'addEntity'
  | 'removeEntity'
  | 'setTransform'
  | 'setSprite'
  | 'placeTile'
  | 'fillRegion'
  | 'eraseTile'
  | 'setBehavior';

export interface SceneToolEvent {
  type: SceneToolEventType;
  payload: Record<string, unknown>;
}

let worldAccessor: () => World | null = () => null;

export function registerWorld(w: World): void {
  worldAccessor = () => w;
}

export function unregisterWorld(): void {
  worldAccessor = () => null;
}

export function getRegisteredWorld(): World | null {
  return worldAccessor();
}

export function emitSceneTool(event: SceneToolEvent): void {
  document.dispatchEvent(
    new CustomEvent('scene:tool-applied', { detail: event }),
  );
}

function entityToSnapshot(e: Entity): SceneEntitySnapshot {
  const t = e.transform;
  const sprite = e.get(Sprite);
  const anim = e.get(SpriteAnimation);
  const move = e.get(KeyboardMovement);
  return {
    id: e.id,
    name: e.name,
    tags: [...e.tags],
    transform: {
      x: t.x, y: t.y,
      scaleX: t.scaleX, scaleY: t.scaleY,
      rotation: t.rotation, zIndex: t.zIndex,
    },
    sprite: sprite ? { texture: sprite.texture, width: sprite.width, height: sprite.height, alphaTest: sprite.alphaTest, layer: sprite.layer } : null,
    animation: anim ? { currentFrame: anim.sheet.currentFrame, frameCount: anim.sheet.frameCount, fps: anim.sheet.fps, loop: anim.sheet.loop, playing: anim.sheet.playing } : null,
    movement: move ? { speed: move.speed } : null,
  };
}

export function buildSceneSnapshot(world?: World | null): SceneSnapshot {
  const w = world ?? worldAccessor();
  if (!w) return { entities: [], tilemaps: [], camera: { x: 0, y: 0 } };
  const entities = w.entities
    .filter((e) => !(e instanceof Tilemap))
    .map(entityToSnapshot);
  const tilemaps = w.entities
    .filter((e) => e instanceof Tilemap)
    .map((tm) => {
      const t = tm as unknown as Tilemap;
      return {
        id: t.id,
        cols: t.cols,
        rows: t.rows,
        tiles: [...t.rawTiles()],
      };
    });
  return {
    entities,
    tilemaps,
    camera: { x: w.camera.x, y: w.camera.y },
  };
}
