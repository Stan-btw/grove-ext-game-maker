/**
 * Public engine API. Game code imports from here and never from
 * three.js directly.
 *
 *   import { World, Entity, Sprite, SpriteAnimation, Tilemap, … } from '…/engine';
 */

export { Transform } from './Transform';
export type { TransformInit } from './Transform';
export { Component, Entity } from './Entity';
export { Camera } from './Camera';
export type { CameraProjection } from './Camera';
export { InputManager } from './InputManager';
export type { InputBindings } from './InputManager';
export { AssetCache } from './AssetCache';
export { AssetStore } from './AssetStore';
export type { LoadedImage } from './AssetStore';
export { SpriteSheet } from './SpriteSheet';
export type { SpriteSheetDescriptor, SpriteSheetFrame } from './SpriteSheet';
export { Sprite, SpriteAnimation } from './Sprite';
export type { SpriteInit, SpriteAnimationInit } from './Sprite';
export { KeyboardMovement } from './KeyboardMovement';
export type { KeyboardMovementInit } from './KeyboardMovement';
export { Tilemap } from './Tilemap';
export type { Tile, TilemapInit } from './Tilemap';
export { World, EventBus } from './World';
export type { EventHandler, EventName, RenderHook } from './World';
export { ThreeSceneGraph } from './ThreeSceneGraph';
export { loadScene, registerComponentFactory, buildEntity, entityToJson, sceneProjection } from './SceneFile';
export type {
  SceneJSON,
  EntityJSON,
  ComponentJSON,
  SpriteAnimationJSON,
  TilemapJSON,
  LoadedScene,
  ComponentFactory,
} from './SceneFile';
export { Mesh } from './Mesh';
export type { MeshInit, MeshPrimitive } from './Mesh';
export {
  AmbientLight, DirectionalLight, PointLight, SpotLight,
} from './Lights';
export type {
  BaseLightInit, DirectionalLightInit, PointLightInit, SpotLightInit,
} from './Lights';
export { BoxCollider, SphereCollider, OBBCollider } from './Colliders';
export type {
  BoxColliderInit, SphereColliderInit, OBBColliderInit, ColliderKind,
} from './Colliders';
export { CharacterController } from './CharacterController';
export type { CharacterControllerInit } from './CharacterController';
export {
  registerComponentDescriptor, getComponentDescriptor,
  listComponentDescriptors, readField, writeField, typeOfComponent,
} from './componentDescriptor';
export type { ComponentDescriptor, FieldDescriptor } from './componentDescriptor';
export { registerBuiltInComponentDescriptors } from './registerBuiltins';
export {
  emitSceneTool, registerWorld, unregisterWorld, getRegisteredWorld,
  buildSceneSnapshot,
} from './toolSurface';
export type {
  SceneToolEvent, SceneToolEventType, SceneSnapshot,
  SceneEntitySnapshot, TilemapSnapshot,
} from './toolSurface';
