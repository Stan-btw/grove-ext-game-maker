/**
 * Mesh — glTF / GLB mesh attached to an entity. The engine stores
 * the descriptor (path + tint + double-sided flag) and the
 * renderer resolves the actual three.js mesh at attach time.
 *
 * For pure 2.5D, you can also use a `Box` or `Plane` primitive
 * without any asset: set `primitive: 'box' | 'plane' | 'sphere'`.
 *
 * Animations are played by a sibling `MeshAnimation` component.
 */

import { Component } from './Entity';

export type MeshPrimitive = 'box' | 'plane' | 'sphere' | 'cylinder';

export interface MeshInit {
  /** Path to a glTF or GLB asset, or an asset id (`asset:abc`). */
  asset?: string;
  /** When `asset` is unset, render this primitive instead. */
  primitive?: MeshPrimitive;
  /** Tint applied via material.color. White (0xffffff) = no tint. */
  color?: number;
  /** Use a flat-shaded material. Default true (matches the pixel-2.5D aesthetic). */
  flatShading?: boolean;
  /** Whether back faces are rendered. Default false. */
  doubleSided?: boolean;
}

export class Mesh extends Component {
  asset: string;
  primitive: MeshPrimitive;
  color: number;
  flatShading: boolean;
  doubleSided: boolean;
  /** When set to true, the renderer has loaded the mesh successfully. */
  loaded = false;

  constructor(init: MeshInit) {
    super();
    this.asset = init.asset ?? '';
    this.primitive = init.primitive ?? 'box';
    this.color = init.color ?? 0xffffff;
    this.flatShading = init.flatShading ?? true;
    this.doubleSided = init.doubleSided ?? false;
  }
}
