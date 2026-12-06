import { Component } from './Entity';
import { SpriteSheet } from './SpriteSheet';

/**
 * Sprite — a single billboarded image attached to an entity. The
 * engine stores the descriptor (texture path, width, height); the
 * render hook turns it into a real `THREE.Sprite` (or whatever the
 * host uses). The pure-data interface is what game code touches.
 */
export interface SpriteInit {
  texture: string;
  width: number;
  height: number;
  /** alphaTest hard-cuts the sprite's transparent padding. 0 disables. */
  alphaTest?: number;
  /** Whether the sprite renders centered (default true). */
  centered?: boolean;
  /** Render order offset within the entity's zIndex. Default 0. */
  layer?: number;
}

export class Sprite extends Component {
  texture: string;
  width: number;
  height: number;
  alphaTest: number;
  centered: boolean;
  layer: number;
  visible = true;

  constructor(init: SpriteInit) {
    super();
    this.texture = init.texture;
    this.width = init.width;
    this.height = init.height;
    this.alphaTest = init.alphaTest ?? 0.5;
    this.centered = init.centered ?? true;
    this.layer = init.layer ?? 0;
  }
}

/**
 * SpriteAnimation — drives a SpriteSheet forward in time. Game code
 * attaches one alongside a `Sprite`; the renderer is responsible
 * for using the sheet's current frame to update the sprite's
 * source rect (or equivalent).
 */
export interface SpriteAnimationInit {
  sheet: SpriteSheet;
  /** Override the sheet's fps. Optional. */
  fps?: number;
  /** Override the sheet's loop. Optional. */
  loop?: boolean;
  /** Optional starting frame. */
  startFrame?: number;
}

export class SpriteAnimation extends Component {
  sheet: SpriteSheet;
  /** If true, when the animation reaches the end (and is non-looping), emit a 'spriteAnimationDone' event. */
  emitDone = true;

  constructor(init: SpriteAnimationInit) {
    super();
    this.sheet = init.sheet;
    if (init.fps !== undefined) (this.sheet as { fps: number }).fps = init.fps;
    if (init.loop !== undefined) (this.sheet as { loop: boolean }).loop = init.loop;
    if (init.startFrame !== undefined) this.sheet.setFrame(init.startFrame);
  }

  onDetach(): void {
    // The sheet's playing state is per-instance; we don't share it
    // with other components.
  }

  onUpdate(dt: number): void {
    const wasPlaying = this.sheet.playing;
    this.sheet.update(dt);
    if (this.emitDone && wasPlaying && !this.sheet.playing) {
      this.world?.emit('spriteAnimationDone', this.entity);
    }
  }

  play(): void {
    this.sheet.playing = true;
  }

  pause(): void {
    this.sheet.playing = false;
  }

  gotoFrame(frame: number): void {
    this.sheet.setFrame(frame);
  }
}
