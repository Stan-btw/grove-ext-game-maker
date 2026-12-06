/**
 * Light components — AmbientLight, DirectionalLight, PointLight,
 * SpotLight. Each one is a thin wrapper around a three.js light;
 * the engine stores the descriptor and the renderer creates the
 * real light on attach.
 *
 * Lights are pure data, like every other component — no three.js
 * imports in this file. The renderer hooks the entity's three.js
 * node to a real light of the matching kind.
 */

import { Component } from './Entity';

export interface BaseLightInit {
  /** CSS-style hex color, e.g. `#ffaa00`. Defaults to white. */
  color?: number;
  /** Light intensity, 0..N. Defaults to 1. */
  intensity?: number;
}

abstract class BaseLight extends Component {
  color: number;
  intensity: number;
  constructor(init: BaseLightInit = {}) {
    super();
    this.color = init.color ?? 0xffffff;
    this.intensity = init.intensity ?? 1;
  }
}

/** AmbientLight — uniform color applied to every face. */
export class AmbientLight extends BaseLight {}

/** DirectionalLight — parallel rays from infinity (sun, moon). */
export interface DirectionalLightInit extends BaseLightInit {
  /** Position offset for the light (used to derive the light's
   *  direction; the actual position is irrelevant for an
   *  infinite-distance directional light, but we still set it
   *  in three.js so debug visualizations make sense). */
  position?: { x: number; y: number; z: number };
}
export class DirectionalLight extends BaseLight {
  position: { x: number; y: number; z: number };
  constructor(init: DirectionalLightInit = {}) {
    super(init);
    this.position = init.position ?? { x: 5, y: 10, z: 7 };
  }
}

/** PointLight — omnidirectional light at a point. */
export interface PointLightInit extends BaseLightInit {
  /** Maximum distance the light reaches. */
  distance?: number;
  /** How quickly the light falls off (0 = no falloff, 2 = realistic). */
  decay?: number;
}
export class PointLight extends BaseLight {
  distance: number;
  decay: number;
  constructor(init: PointLightInit = {}) {
    super(init);
    this.distance = init.distance ?? 0;
    this.decay = init.decay ?? 2;
  }
}

/** SpotLight — cone of light from a point. */
export interface SpotLightInit extends BaseLightInit {
  /** Maximum cone angle in radians. Default ≈ 30°. */
  angle?: number;
  /** Softness of the cone edge (0..1). */
  penumbra?: number;
  /** Maximum distance the light reaches. */
  distance?: number;
  decay?: number;
}
export class SpotLight extends BaseLight {
  angle: number;
  penumbra: number;
  distance: number;
  decay: number;
  constructor(init: SpotLightInit = {}) {
    super(init);
    this.angle = init.angle ?? Math.PI / 6;
    this.penumbra = init.penumbra ?? 0.1;
    this.distance = init.distance ?? 0;
    this.decay = init.decay ?? 2;
  }
}
