/**
 * GameRuntime — runs a project (scene + assets) in a `<canvas>`.
 *
 * Used by:
 *  - `game.html?project=<name>` in the dev server (open in a new tab)
 *  - the editor's "Play in new tab" button
 *  - the build target's self-contained HTML export
 *
 * Architecture: a thin three.js shell around the engine. The
 * engine is pure data; the runtime owns the three.js context,
 * the ThreeSceneGraph mirror, the input, and the render loop.
 */
import * as THREE from 'three';
import {
  World, Entity, ThreeSceneGraph, Sprite, SpriteAnimation,
  SpriteSheet, Tilemap, KeyboardMovement, loadScene,
  type SceneJSON,
} from '../engine';
// The regicide components are registered with the engine's
// component factory in `bundle.ts`. We import them here so the
// runtime knows about their types and can wire up their state
// at runtime.
import { PlayerRender } from '../regicide/PlayerRender';
import { PlayerPhysics } from '../regicide/PlayerPhysics';
import { PlayerFsmComponent } from '../regicide/PlayerFsmComponent';
import type { Asset } from '../editor/projectStore';

export interface RuntimeConfig {
  scene: SceneJSON;
  assets: Asset[];
  /** Optional project name shown as an overlay. */
  projectName?: string;
  /** Container element that holds the canvas. */
  container: HTMLElement;
  /** Optional: receive the runtime so the host can drive it (pause, etc.). */
  onReady?: (runtime: GameRuntime) => void;
}

export class GameRuntime {
  readonly world: World;
  readonly canvas: HTMLCanvasElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly graph: ThreeSceneGraph;
  readonly config: RuntimeConfig;

  private _clock = new THREE.Clock();
  private _animId = 0;
  private _resizeObserver: ResizeObserver;
  private _keyDown = (e: KeyboardEvent) => this.world.input.keyDown(e.key);
  private _keyUp = (e: KeyboardEvent) => this.world.input.keyUp(e.key);
  private _running = false;
  /** Map from entity id → THREE.Sprite for entities with a Sprite component. */
  private _spriteVisuals = new Map<string, THREE.Sprite>();
  /** Map from asset id → THREE.Texture (loaded once, cached). */
  private _textureCache = new Map<string, THREE.Texture>();

  constructor(config: RuntimeConfig) {
    this.config = config;
    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.imageRendering = 'pixelated';
    config.container.appendChild(this.canvas);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x0f172a, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
    this.camera.position.set(0, 0, 10);
    this.camera.lookAt(0, 0, 0);

    this.world = new World();
    this.graph = new ThreeSceneGraph(this.scene);
    this.world.setRenderHook(this.graph);

    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(config.container);
    this._resize();
  }

  /** Build the world from the configured scene + assets. */
  load(): void {
    loadScene(this.world, this.config.scene);

    // Auto-camera: if there's an entity tagged "player", follow it.
    const player = this.world.byTag('player')[0];
    if (player) {
      this.world.camera.follow(player as unknown as { x: number; y: number; z?: number }, { lerp: 0.1 });
    }

    // Wire up regicide components: PlayerFsmComponent owns the
    // state; PlayerRender and PlayerPhysics read it. If a project
    // declares all three, hook them together so the FSM drives
    // the render and physics.
    for (const e of this.world.entities) {
      const fsm = e.get(PlayerFsmComponent);
      if (fsm) {
        const render = e.get(PlayerRender);
        if (render) render.state = fsm.state;
        const phys = e.get(PlayerPhysics);
        if (phys) phys.state = fsm.state;
      }
      // PlayerRender also needs a sprite to write to; the editor
      // creates a Sprite component on the same entity for that.
      const render = e.get(PlayerRender);
      if (render && !render.sprite) {
        // The host layer creates a THREE.Sprite and attaches it
        // to the entity's three.js node. For the runtime, the
        // Sprite component's three.js sprite is the target.
        // GameRuntime's _reconcileVisuals creates the visual.
        // We hook it up by patching the Sprite's visual later.
      }
    }

    // Reconcile any initial Sprite visuals so the very first frame
    // is correct.
    this._reconcileVisuals();

    // After visuals exist, hand each PlayerRender a sprite to write to.
    for (const e of this.world.entities) {
      const render = e.get(PlayerRender);
      if (!render) continue;
      // Pick the first sprite-backed entity (the player itself).
      const sprite = this._spriteVisuals.get(e.id);
      if (sprite) {
        render.sprite = sprite;
        // For runtime we don't have sprite sheets baked in, so
        // PlayerRender just leaves the sprite's material alone.
        // The placeholder texture is already in place.
      }
    }
  }

  /** Start the game loop. */
  start(): void {
    if (this._running) return;
    this._running = true;
    this.world.start();
    this._clock.start();
    window.addEventListener('keydown', this._keyDown);
    window.addEventListener('keyup', this._keyUp);
    this._loop();
    this.config.onReady?.(this);
  }

  /** Stop the game loop. */
  stop(): void {
    if (!this._running) return;
    this._running = false;
    this.world.stop();
    cancelAnimationFrame(this._animId);
    this._animId = 0;
    window.removeEventListener('keydown', this._keyDown);
    window.removeEventListener('keyup', this._keyUp);
  }

  /** Tear down the runtime. */
  dispose(): void {
    this.stop();
    this._resizeObserver.disconnect();
    for (const visual of this._spriteVisuals.values()) {
      (visual.material as THREE.Material).dispose();
    }
    this._spriteVisuals.clear();
    for (const tex of this._textureCache.values()) tex.dispose();
    this._textureCache.clear();
    this.renderer.dispose();
    this.canvas.remove();
  }

  // ── internal ─────────────────────────────────────────────────────
  private _resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = rect?.width ?? this.canvas.clientWidth ?? 640;
    const h = rect?.height ?? this.canvas.clientHeight ?? 360;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    const viewH = 10;
    const viewW = viewH * aspect;
    this.camera.left = -viewW / 2;
    this.camera.right = viewW / 2;
    this.camera.top = viewH / 2;
    this.camera.bottom = -viewH / 2;
    this.camera.updateProjectionMatrix();
  }

  private _loop = (): void => {
    this._animId = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, this._clock.getDelta());
    this.world.tick(dt);
    this._reconcileVisuals();
    this.camera.position.set(this.world.camera.x, this.world.camera.y, 10);
    this.renderer.render(this.scene, this.camera);
  };

  private _reconcileVisuals(): void {
    const wanted = new Set<string>();
    for (const e of this.world.entities) {
      if (e instanceof Tilemap) continue;
      const sprite = e.get(Sprite);
      if (!sprite) continue;
      wanted.add(e.id);
      const node = this.graph.nodes.get(e.id);
      if (!node) continue;
      const tex = this._textureFor(sprite.texture);
      let visual = this._spriteVisuals.get(e.id);
      if (!visual) {
        const mat = new THREE.SpriteMaterial({ transparent: true });
        visual = new THREE.Sprite(mat);
        node.add(visual);
        this._spriteVisuals.set(e.id, visual);
      }
      const mat = visual.material as THREE.SpriteMaterial;
      if (mat.map !== tex) mat.map = tex;
      mat.alphaTest = sprite.alphaTest;
      visual.scale.set(sprite.width, sprite.height, 1);
    }
    for (const [id, visual] of this._spriteVisuals.entries()) {
      if (!wanted.has(id)) {
        visual.removeFromParent();
        (visual.material as THREE.Material).dispose();
        this._spriteVisuals.delete(id);
      }
    }
  }

  private _textureFor(path: string): THREE.Texture | null {
    if (!path) return null;
    if (path.startsWith('asset:')) {
      const id = path.slice('asset:'.length);
      const cached = this._textureCache.get(id);
      if (cached) return cached;
      const asset = this.config.assets.find((a) => a.id === id);
      if (!asset) return null;
      const tex = new THREE.TextureLoader().load(asset.dataUrl);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      this._textureCache.set(id, tex);
      return tex;
    }
    return new THREE.TextureLoader().load(path);
  }
}
