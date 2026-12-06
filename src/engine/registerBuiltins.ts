/**
 * Self-registration of the engine's built-in components with the
 * component descriptor registry. Importing this module (or calling
 * `registerBuiltInComponentDescriptors()` directly) wires the
 * Inspector's "Add component" dropdown and per-field rendering
 * without the Inspector needing to know about specific classes.
 *
 * New components register their own descriptor; this file only
 * ships the engine-shipped ones.
 */

import { Sprite, SpriteAnimation } from './Sprite';
import { KeyboardMovement } from './KeyboardMovement';
import { Tilemap } from './Tilemap';
import { Mesh } from './Mesh';
import { AmbientLight, DirectionalLight, PointLight, SpotLight } from './Lights';
import { BoxCollider, SphereCollider, OBBCollider } from './Colliders';
import { CharacterController } from './CharacterController';
import { registerComponentDescriptor, type ComponentDescriptor } from './componentDescriptor';

const BUILTIN: ComponentDescriptor[] = [
  {
    type: 'Sprite',
    label: 'Sprite',
    unique: true,
    fields: [
      { kind: 'asset-picker', path: 'texture', label: 'texture' },
      { kind: 'number', path: 'width', label: 'width', step: 1 },
      { kind: 'number', path: 'height', label: 'height', step: 1 },
      { kind: 'number', path: 'alphaTest', label: 'alpha test', step: 0.05, min: 0, max: 1 },
      { kind: 'checkbox', path: 'centered', label: 'centered' },
      { kind: 'number', path: 'layer', label: 'layer', step: 1 },
    ],
  },
  {
    type: 'SpriteAnimation',
    label: 'SpriteAnimation',
    unique: true,
    fields: [
      { kind: 'asset-picker', path: 'sheet.image', label: 'sheet image' },
      { kind: 'number', path: 'sheet.imageWidth', label: 'image w', step: 1 },
      { kind: 'number', path: 'sheet.frameWidth', label: 'frame w', step: 1 },
      { kind: 'number', path: 'sheet.frameHeight', label: 'frame h', step: 1 },
      { kind: 'number', path: 'sheet.frameCount', label: 'frames', step: 1, min: 1 },
      { kind: 'number', path: 'sheet.fps', label: 'fps', step: 1, min: 0 },
      { kind: 'checkbox', path: 'sheet.loop', label: 'loop' },
    ],
  },
  {
    type: 'KeyboardMovement',
    label: 'KeyboardMovement',
    unique: true,
    fields: [
      { kind: 'number', path: 'speed', label: 'speed', step: 1 },
      { kind: 'number', path: 'bounds.x', label: 'bounds x', step: 1 },
      { kind: 'number', path: 'bounds.y', label: 'bounds y', step: 1 },
      { kind: 'number', path: 'bounds.width', label: 'bounds w', step: 1 },
      { kind: 'number', path: 'bounds.height', label: 'bounds h', step: 1 },
    ],
  },
  {
    type: 'Tilemap',
    label: 'Tilemap',
    unique: true,
    fields: [
      { kind: 'number', path: 'cols', label: 'cols', step: 1, min: 1 },
      { kind: 'number', path: 'rows', label: 'rows', step: 1, min: 1 },
      { kind: 'number', path: 'tileWidth', label: 'tile w', step: 0.1 },
      { kind: 'number', path: 'tileHeight', label: 'tile h', step: 0.1 },
    ],
  },
  {
    type: 'Mesh',
    label: 'Mesh',
    unique: true,
    fields: [
      { kind: 'text', path: 'asset', label: 'asset path' },
      { kind: 'text', path: 'primitive', label: 'primitive' },
      { kind: 'color', path: 'color', label: 'tint' },
      { kind: 'checkbox', path: 'flatShading', label: 'flat shading' },
      { kind: 'checkbox', path: 'doubleSided', label: 'double sided' },
    ],
  },
  {
    type: 'AmbientLight',
    label: 'AmbientLight',
    unique: true,
    fields: [
      { kind: 'color', path: 'color', label: 'color' },
      { kind: 'number', path: 'intensity', label: 'intensity', step: 0.1, min: 0 },
    ],
  },
  {
    type: 'DirectionalLight',
    label: 'DirectionalLight',
    unique: true,
    fields: [
      { kind: 'color', path: 'color', label: 'color' },
      { kind: 'number', path: 'intensity', label: 'intensity', step: 0.1, min: 0 },
      { kind: 'number', path: 'position.x', label: 'pos x', step: 1 },
      { kind: 'number', path: 'position.y', label: 'pos y', step: 1 },
      { kind: 'number', path: 'position.z', label: 'pos z', step: 1 },
    ],
  },
  {
    type: 'PointLight',
    label: 'PointLight',
    unique: true,
    fields: [
      { kind: 'color', path: 'color', label: 'color' },
      { kind: 'number', path: 'intensity', label: 'intensity', step: 0.1, min: 0 },
      { kind: 'number', path: 'distance', label: 'distance', step: 1, min: 0 },
      { kind: 'number', path: 'decay', label: 'decay', step: 0.1, min: 0 },
    ],
  },
  {
    type: 'SpotLight',
    label: 'SpotLight',
    unique: true,
    fields: [
      { kind: 'color', path: 'color', label: 'color' },
      { kind: 'number', path: 'intensity', label: 'intensity', step: 0.1, min: 0 },
      { kind: 'number', path: 'angle', label: 'angle (rad)', step: 0.05, min: 0 },
      { kind: 'number', path: 'penumbra', label: 'penumbra', step: 0.05, min: 0, max: 1 },
      { kind: 'number', path: 'distance', label: 'distance', step: 1, min: 0 },
      { kind: 'number', path: 'decay', label: 'decay', step: 0.1, min: 0 },
    ],
  },
  {
    type: 'BoxCollider',
    label: 'BoxCollider',
    fields: [
      { kind: 'number', path: 'width', label: 'width', step: 0.1, min: 0.01 },
      { kind: 'number', path: 'height', label: 'height', step: 0.1, min: 0.01 },
      { kind: 'number', path: 'offset.x', label: 'offset x', step: 0.1 },
      { kind: 'number', path: 'offset.y', label: 'offset y', step: 0.1 },
      { kind: 'number', path: 'offset.z', label: 'offset z', step: 0.1 },
      { kind: 'checkbox', path: 'isStatic', label: 'static' },
    ],
  },
  {
    type: 'SphereCollider',
    label: 'SphereCollider',
    fields: [
      { kind: 'number', path: 'radius', label: 'radius', step: 0.1, min: 0.01 },
      { kind: 'number', path: 'offset.x', label: 'offset x', step: 0.1 },
      { kind: 'number', path: 'offset.y', label: 'offset y', step: 0.1 },
      { kind: 'number', path: 'offset.z', label: 'offset z', step: 0.1 },
      { kind: 'checkbox', path: 'isStatic', label: 'static' },
    ],
  },
  {
    type: 'OBBCollider',
    label: 'OBBCollider',
    fields: [
      { kind: 'number', path: 'halfWidth', label: 'half w', step: 0.1, min: 0.01 },
      { kind: 'number', path: 'halfHeight', label: 'half h', step: 0.1, min: 0.01 },
      { kind: 'number', path: 'rotation', label: 'rotation', step: 0.05 },
      { kind: 'number', path: 'offset.x', label: 'offset x', step: 0.1 },
      { kind: 'number', path: 'offset.y', label: 'offset y', step: 0.1 },
      { kind: 'number', path: 'offset.z', label: 'offset z', step: 0.1 },
      { kind: 'checkbox', path: 'isStatic', label: 'static' },
    ],
  },
  {
    type: 'CharacterController',
    label: 'CharacterController',
    unique: true,
    fields: [
      { kind: 'number', path: 'speed', label: 'speed', step: 0.5 },
      { kind: 'number', path: 'jumpSpeed', label: 'jump', step: 0.5 },
      { kind: 'number', path: 'gravity', label: 'gravity', step: 1 },
      { kind: 'number', path: 'radius', label: 'radius', step: 0.05, min: 0.05 },
      { kind: 'checkbox', path: 'look', label: 'mouse-look' },
      { kind: 'checkbox', path: 'cameraFollow', label: 'camera follow' },
    ],
  },
];

/** Register every built-in component descriptor. Idempotent. */
export function registerBuiltInComponentDescriptors(): void {
  for (const d of BUILTIN) registerComponentDescriptor(d);
  // Reference the classes so a future bundler that tree-shakes on
  // import statements doesn't drop the component module.
  void Sprite; void SpriteAnimation; void KeyboardMovement; void Tilemap;
  void Mesh; void AmbientLight; void DirectionalLight; void PointLight; void SpotLight;
  void BoxCollider; void SphereCollider; void OBBCollider; void CharacterController;
}
