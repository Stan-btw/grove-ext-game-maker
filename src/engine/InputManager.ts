/**
 * Input manager — keyboard + pointer. Pure data; the renderer (or
 * any host) pushes events into it via `keyDown` / `keyUp` /
 * `pointerDown` / `pointerUp` / `pointerMove`, and game code reads
 * the current state with `isDown`, `axis`, `pointer`, etc.
 *
 * The input map is data-driven: by default `w/a/s/d` and arrow keys
 * map to `up/left/down/right`, but a game can remap via `bind()`.
 *
 * Edge detection: `wasPressed` / `wasReleased` reflect the transition
 * between the previous fixed step and the current one. The host
 * (`World.stepFixed`) calls `endFrame()` at the end of every fixed
 * step to snapshot the current key set as the "previous" set for
 * the next tick.
 */
export interface InputBindings {
  up: string[];
  down: string[];
  left: string[];
  right: string[];
  jump: string[];
  action: string[];
}

const DEFAULT_BINDINGS: InputBindings = {
  up: ['w', 'arrowup'],
  down: ['s', 'arrowdown'],
  left: ['a', 'arrowleft'],
  right: ['d', 'arrowright'],
  jump: [' ', 'space'],
  action: ['e', 'enter'],
};

export class InputManager {
  private readonly keys = new Set<string>();
  private prevKeys = new Set<string>();
  private readonly bindings: InputBindings;
  pointer = { x: 0, y: 0, down: false };

  constructor(bindings: Partial<InputBindings> = {}) {
    this.bindings = { ...DEFAULT_BINDINGS, ...bindings };
  }

  bind(action: keyof InputBindings, keys: string[]): void {
    this.bindings[action] = keys.map((k) => k.toLowerCase());
  }

  keyDown(code: string): void {
    this.keys.add(code.toLowerCase());
  }

  keyUp(code: string): void {
    this.keys.delete(code.toLowerCase());
  }

  pointerDown(x: number, y: number): void {
    this.pointer = { x, y, down: true };
  }

  pointerUp(): void {
    this.pointer = { ...this.pointer, down: false };
  }

  pointerMove(x: number, y: number): void {
    this.pointer = { x, y, down: this.pointer.down };
  }

  private isDownFor(set: Set<string>, action: keyof InputBindings): boolean {
    const codes = this.bindings[action];
    for (const c of codes) {
      if (set.has(c.toLowerCase())) return true;
    }
    return false;
  }

  isDown(action: keyof InputBindings): boolean {
    return this.isDownFor(this.keys, action);
  }

  /** True only on the tick the action transitioned from up to down. */
  wasPressed(action: keyof InputBindings): boolean {
    return this.isDownFor(this.keys, action) && !this.isDownFor(this.prevKeys, action);
  }

  /** True only on the tick the action transitioned from down to up. */
  wasReleased(action: keyof InputBindings): boolean {
    return !this.isDownFor(this.keys, action) && this.isDownFor(this.prevKeys, action);
  }

  /** Returns a unit vector for the 4-way axis. (dx, dy) is in {-1, 0, 1}. */
  axis(): { dx: number; dy: number } {
    const dx = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
    const dy = (this.isDown('down') ? 1 : 0) - (this.isDown('up') ? 1 : 0);
    return { dx, dy };
  }

  reset(): void {
    this.keys.clear();
    this.prevKeys.clear();
    this.pointer = { x: 0, y: 0, down: false };
  }

  /**
   * Snapshot the current key set as the "previous" set for the next
   * tick. Called by `World.stepFixed` at the end of every fixed
   * step. After this call, `wasPressed` / `wasReleased` for the next
   * tick will reflect the transition from this tick's state.
   */
  endFrame(): void {
    this.prevKeys = new Set(this.keys);
  }
}
