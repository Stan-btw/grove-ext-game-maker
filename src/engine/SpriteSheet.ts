/**
 * Sprite sheet — a grid of equal-sized frames sliced out of a single
 * image. The engine stores it as data; the renderer is responsible
 * for turning it into a `THREE.Texture` (or whatever the host uses).
 *
 * `setFrame(frame)` updates the current frame and the elapsed-time
 * counter. `update(dt)` advances the animation by `dt` seconds,
 * honoring `fps` and `loop`. The current frame is exposed as
 * `currentFrame` for renderers to read.
 */
export interface SpriteSheetFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpriteSheetDescriptor {
  /** Path to the source image (used by the asset cache to load). */
  image: string;
  /** Size of one frame in source pixels. */
  frameWidth: number;
  frameHeight: number;
  /** Number of frames in row-major order. */
  frameCount: number;
  /**
   * Width of the source image in pixels. Required to compute frame
   * source rects — the engine is pure data and can't read image
   * dimensions at construction time.
   */
  imageWidth: number;
  /** Optional frame timing; defaults to a uniform `fps`. */
  fps?: number;
  /** Whether the animation loops. Defaults to true. */
  loop?: boolean;
}

export class SpriteSheet {
  readonly image: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly frameCount: number;
  readonly imageWidth: number;
  /** Number of columns in the source-image grid. Derived from imageWidth. */
  readonly cols: number;
  readonly fps: number;
  readonly loop: boolean;

  /** Frame index currently selected. */
  currentFrame = 0;
  /** Elapsed time in seconds since the last frame advance. */
  elapsed = 0;
  /** True while the animation is advancing. */
  playing = true;

  constructor(desc: SpriteSheetDescriptor) {
    if (desc.frameWidth <= 0 || desc.frameHeight <= 0) {
      throw new Error('SpriteSheet: frameWidth and frameHeight must be > 0');
    }
    if (desc.frameCount <= 0) {
      throw new Error('SpriteSheet: frameCount must be > 0');
    }
    if (desc.imageWidth <= 0) {
      throw new Error('SpriteSheet: imageWidth must be > 0');
    }
    this.image = desc.image;
    this.frameWidth = desc.frameWidth;
    this.frameHeight = desc.frameHeight;
    this.frameCount = desc.frameCount;
    this.imageWidth = desc.imageWidth;
    this.cols = Math.max(1, Math.floor(desc.imageWidth / desc.frameWidth));
    this.fps = desc.fps ?? 8;
    this.loop = desc.loop ?? true;
  }

  frame(index: number): SpriteSheetFrame {
    const f = ((index % this.frameCount) + this.frameCount) % this.frameCount;
    return {
      x: (f % this.cols) * this.frameWidth,
      y: Math.floor(f / this.cols) * this.frameHeight,
      width: this.frameWidth,
      height: this.frameHeight,
    };
  }

  setFrame(index: number, resetElapsed = true): void {
    this.currentFrame = ((index % this.frameCount) + this.frameCount) % this.frameCount;
    if (resetElapsed) this.elapsed = 0;
  }

  update(dt: number): void {
    if (!this.playing || this.fps <= 0) return;
    this.elapsed += dt;
    const frameDuration = 1 / this.fps;
    let next = this.currentFrame;
    let elapsed = this.elapsed;
    while (elapsed >= frameDuration) {
      elapsed -= frameDuration;
      next += 1;
      if (next >= this.frameCount) {
        if (this.loop) {
          next = 0;
        } else {
          next = this.frameCount - 1;
          this.playing = false;
          break;
        }
      }
    }
    this.currentFrame = next;
    this.elapsed = elapsed;
  }
}
