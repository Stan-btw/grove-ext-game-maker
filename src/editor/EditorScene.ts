/**
 * EditorScene — owns the engine `World`, a `THREE.Scene`, and a
 * `ThreeSceneGraph` that mirrors the world. Two modes:
 *
 *  - **edit**: the scene is the source of truth, the user mutates
 *    it via the inspector. No `world.start()` is called. The
 *    render hook still syncs three.js nodes from world transforms
 *    so the viewport reflects edits in real time. The visual
 *    binding pass creates `THREE.Sprite`s for entities with a
 *    `Sprite` component so the viewport shows the actual texture.
 *
 *  - **play**: the engine is started. Components tick, the game
 *    runs. The render hook syncs every fixed step. The editor
 *    UI (tree + inspector) goes read-only.
 *
 * Stopping play reverts the world to the snapshot taken at
 * `loadFromJson`, so edits made during play don't leak.
 */
import * as THREE from 'three';
import {
  World, Entity, ThreeSceneGraph, Sprite, type SceneJSON, Tilemap, entityToJson,
  sceneProjection,
} from '../engine';
import { loadScene } from '../engine';
import type { Asset } from './projectStore';

export type EditorMode = 'edit' | 'play';
export type EditorProjection = 'orthographic' | 'perspective';

export class EditorScene {
  readonly world: World;
  readonly scene: THREE.Scene;
  readonly orthoCamera: THREE.OrthographicCamera;
  readonly perspectiveCamera: THREE.PerspectiveCamera;
  /** The "current" camera — either orthoCamera or perspectiveCamera,
   *  swapped based on the active projection. Both have position,
   *  zoom (ortho), and updateProjectionMatrix; we type the union
   *  so callers can use any of those without narrowing. */
  camera: THREE.OrthographicCamera | THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly graph: ThreeSceneGraph;

  private _mode: EditorMode = 'edit';
  private _projection: EditorProjection = 'orthographic';
  private _clock = new THREE.Clock();
  private _canvas: HTMLCanvasElement;
  private _resizeObserver: ResizeObserver;
  private _animId = 0;
  private _baseline: SceneJSON | null = null;
  private _onSelect: (entity: Entity | null) => void;
  private _raycaster = new THREE.Raycaster();
  private _pointer = new THREE.Vector2();
  /** Asset library for the editor's visual binding (image lookup). */
  private _assets: Asset[] = [];
  /** Map from entity id → THREE.Sprite. Created/updated by the visual pass. */
  private _spriteVisuals = new Map<string, THREE.Sprite>();
  /** Map from asset id → THREE.Texture (loaded once, cached). */
  private _textureCache = new Map<string, THREE.Texture>();
  /** Ghost sprite for drag-from-AssetBrowser previews. */
  private _ghostSprite: THREE.Sprite | null = null;
  private _ghostAssetId: string | null = null;

  constructor(
    container: HTMLElement,
    onSelect: (entity: Entity | null) => void,
  ) {
    this._onSelect = onSelect;
    this._canvas = document.createElement('canvas');
    this._canvas.style.display = 'block';
    this._canvas.style.width = '100%';
    this._canvas.style.height = '100%';
    container.appendChild(this._canvas);

    this.renderer = new THREE.WebGLRenderer({ canvas: this._canvas, antialias: false });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x0f172a, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);

    this.orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
    this.orthoCamera.position.set(0, 0, 10);
    this.orthoCamera.lookAt(0, 0, 0);

    this.perspectiveCamera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
    this.perspectiveCamera.position.set(0, 5, 12);
    this.perspectiveCamera.lookAt(0, 0, 0);

    this.camera = this.orthoCamera;

    this.world = new World();
    this.graph = new ThreeSceneGraph(this.scene);
    this.world.setRenderHook(this.graph);

    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(container);
    this._resize();
  }

  /** Load a scene from JSON. Replaces any existing entities. */
  loadFromJson(json: SceneJSON): void {
    if (this._mode === 'play') this.stopPlay();
    for (const e of [...this.world.entities]) e.destroy();
    this._baseline = structuredClone(json);
    this.setProjection(sceneProjection(json));
    loadScene(this.world, json);
  }

  /** Get a fresh JSON snapshot of the current scene. */
  toJson(): SceneJSON {
    const entities = this.world.entities
      .filter((e) => e.parent === null)
      .map((e) => entityToJson(e));
    return this._projection === 'perspective'
      ? { projection: 'perspective', entities }
      : { entities };
  }

  /** Unproject a screen-space point to world coordinates on the
   *  z=0 plane. Returns null if the ray doesn't hit the plane.
   *
   *  In 2.5D mode the ortho camera looks down -z so the
   *  z=0 plane is what the user sees. In 3D mode the
   *  perspective camera looks at the origin and we intersect
   *  the same plane (the "ground"). */
  unproject(clientX: number, clientY: number): { x: number; y: number; z: number } | null {
    const rect = this._canvas.getBoundingClientRect();
    this._pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, this.camera);
    const dir = this._raycaster.ray.direction;
    const orig = this._raycaster.ray.origin;
    if (Math.abs(dir.z) < 1e-6) return null;
    const t = -orig.z / dir.z;
    if (t < 0) return null;
    return { x: orig.x + dir.x * t, y: orig.y + dir.y * t, z: 0 };
  }

  /** Switch between orthographic (2.5D) and perspective (3D) projection. */
  setProjection(p: EditorProjection): void {
    this._projection = p;
    this.camera = p === 'orthographic' ? this.orthoCamera : this.perspectiveCamera;
  }

  get projection(): EditorProjection {
    return this._projection;
  }

  /** Snap a world point to the editor's tile grid. Default tile
   *  size is 1 world unit; the gizmo's `tileSize` overrides. */
  snapToGrid(x: number, y: number, z = 0, tileSize: number = this._grid.tileSize): { x: number; y: number; z: number } {
    if (!this._grid.enabled || tileSize <= 0) return { x, y, z };
    return {
      x: Math.round(x / tileSize) * tileSize,
      y: Math.round(y / tileSize) * tileSize,
      z: Math.round(z / tileSize) * tileSize,
    };
  }

  /** Grid gizmo state. The Toolbar reads/writes this. */
  get grid(): { enabled: boolean; tileSize: number } {
    return { ...this._grid };
  }
  setGrid(next: { enabled?: boolean; tileSize?: number }): void {
    if (next.enabled !== undefined) this._grid.enabled = next.enabled;
    if (next.tileSize !== undefined) this._grid.tileSize = next.tileSize;
  }
  private _grid = { enabled: true, tileSize: 1 };

  get mode(): EditorMode { return this._mode; }

  /** Set the asset library. Triggers a visual reconciliation. */
  setAssets(assets: Asset[]): void {
    this._assets = assets;
    // Drop cached textures that no longer exist.
    const ids = new Set(assets.map((a) => a.id));
    for (const [id, tex] of this._textureCache.entries()) {
      if (!ids.has(id)) {
        tex.dispose();
        this._textureCache.delete(id);
      }
    }
    this._reconcileVisuals();
  }

  startPlay(): void {
    if (this._mode === 'play') return;
    this._mode = 'play';
    this.world.start();
    this._clock.start();
    this._loop();
  }

  stopPlay(): void {
    if (this._mode !== 'play') return;
    this._mode = 'edit';
    this.world.stop();
    cancelAnimationFrame(this._animId);
    this._animId = 0;
    if (this._baseline) {
      for (const e of [...this.world.entities]) e.destroy();
      loadScene(this.world, this._baseline);
    }
  }

  /** Convert the world back to its last-loaded state. */
  revert(): void {
    if (this._baseline) this.loadFromJson(this._baseline);
  }

  /** Pick an entity at the given screen coords. */
  pick(clientX: number, clientY: number): Entity | null {
    const rect = this._canvas.getBoundingClientRect();
    this._pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, this.camera);
    const hits = this._raycaster.intersectObjects(this.scene.children, true);
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        const id = obj.userData['entityId'] as string | undefined;
        if (id) {
          const e = this.world.byId(id);
          if (e) return e;
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  // ── internal ─────────────────────────────────────────────────────
  private _resize(): void {
    const rect = this._canvas.parentElement?.getBoundingClientRect();
    const w = rect?.width ?? this._canvas.clientWidth ?? 640;
    const h = rect?.height ?? this._canvas.clientHeight ?? 360;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    const viewH = 10;
    const viewW = viewH * aspect;
    this.orthoCamera.left = -viewW / 2;
    this.orthoCamera.right = viewW / 2;
    this.orthoCamera.top = viewH / 2;
    this.orthoCamera.bottom = -viewH / 2;
    this.orthoCamera.updateProjectionMatrix();
    this.perspectiveCamera.aspect = aspect;
    this.perspectiveCamera.updateProjectionMatrix();
  }

  private _loop = (): void => {
    this._animId = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, this._clock.getDelta());

    if (this._mode === 'play') {
      this.world.tick(dt);
    } else {
      this.world.updateWorldTransforms();
    }

    this._reconcileVisuals();
    this.renderer.render(this.scene, this.camera);
  };

  /** Walk every entity with a Sprite component; create/update the
   *  matching THREE.Sprite so the editor viewport shows the actual
   *  texture. Idempotent — safe to call every frame. */
  private _reconcileVisuals(): void {
    const wanted = new Set<string>();
    for (const e of this.world.entities) {
      if (e instanceof Tilemap) {
        const node = this.graph.nodes.get(e.id);
        if (node) this._renderTilemap(e, node);
        continue;
      }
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
        visual.userData['__editorVisual'] = true;
        node.add(visual);
        this._spriteVisuals.set(e.id, visual);
      }
      const mat = visual.material as THREE.SpriteMaterial;
      if (mat.map !== tex) mat.map = tex;
      mat.alphaTest = sprite.alphaTest;
      if (mat.needsUpdate) mat.needsUpdate = true;
      visual.scale.set(sprite.width, sprite.height, 1);
    }
    // Drop visuals for entities that no longer have a Sprite.
    for (const [id, visual] of this._spriteVisuals.entries()) {
      if (!wanted.has(id)) {
        visual.removeFromParent();
        (visual.material as THREE.Material).dispose();
        this._spriteVisuals.delete(id);
      }
    }
    // Drop tilemap visuals for destroyed tilemaps.
    for (const [id, visual] of this._tilemapVisuals.entries()) {
      if (!this.world.byId(id)) {
        for (const s of visual.sprites) if (s) s.removeFromParent();
        this._tilemapVisuals.delete(id);
      }
    }
  }

  // ── drag preview ghost ────────────────────────────────────────────
  /**
   * Show a ghost sprite at the given world coords, using the
   * asset's texture (or its dataUrl as a fallback). Pass null to
   * hide. The ghost is rendered with reduced opacity and a higher
   * render order so it sits above scene sprites.
   */
  showAssetGhost(assetId: string | null, x: number, y: number, width = 1, height = 1): void {
    if (!assetId) {
      this.hideAssetGhost();
      return;
    }
    if (this._ghostAssetId !== assetId) {
      if (this._ghostSprite) {
        (this._ghostSprite.material as THREE.Material).dispose();
        this._ghostSprite.removeFromParent();
        this._ghostSprite = null;
      }
      const tex = this._assetTexture(assetId);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.6,
        depthTest: false,
      });
      this._ghostSprite = new THREE.Sprite(mat);
      this._ghostSprite.userData['__editorGhost'] = true;
      this._ghostSprite.renderOrder = 998;
      this._ghostAssetId = assetId;
      this.scene.add(this._ghostSprite);
    }
    if (this._ghostSprite) {
      this._ghostSprite.position.set(x, y, 0);
      this._ghostSprite.scale.set(width, height, 1);
      this._ghostSprite.visible = true;
    }
  }

  hideAssetGhost(): void {
    if (this._ghostSprite) {
      this._ghostSprite.visible = false;
    }
  }

  /** Dispose the ghost entirely. */
  disposeAssetGhost(): void {
    if (this._ghostSprite) {
      (this._ghostSprite.material as THREE.Material).dispose();
      this._ghostSprite.removeFromParent();
      this._ghostSprite = null;
      this._ghostAssetId = null;
    }
  }

  /** Look up the texture for an asset id (data-URL). Used by the
   *  drag preview. Falls back to a 1x1 white texture if the asset
   *  isn't found. */
  private _assetTexture(assetId: string): THREE.Texture {
    if (this._textureCache.has(assetId)) {
      return this._textureCache.get(assetId)!;
    }
    const asset = this._assets.find((a) => a.id === assetId);
    const tex = asset
      ? new THREE.TextureLoader().load(asset.dataUrl)
      : new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    if (asset) {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    this._textureCache.set(assetId, tex);
    return tex;
  }

  /** Look up the texture for a Sprite's texture path. The path can
   *  be either an asset id (preferred) or a data URL. */
  private _textureFor(path: string): THREE.Texture | null {
    if (!path) return null;
    // Asset id: the path is the asset's id, e.g. `asset:abc123`.
    if (path.startsWith('asset:')) {
      const id = path.slice('asset:'.length);
      const cached = this._textureCache.get(id);
      if (cached) return cached;
      const asset = this._assets.find((a) => a.id === id);
      if (!asset) return null;
      const tex = new THREE.TextureLoader().load(asset.dataUrl);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      this._textureCache.set(id, tex);
      return tex;
    }
    // Direct URL or data URL.
    return new THREE.TextureLoader().load(path);
  }

  // ── tilemap visual layer ──────────────────────────────────────────
  /**
   * Map from `tilemapId` → { group: THREE.Group, sprites: (sprite|null)[] }.
   * The sprites array is dense (cols * rows) so we can update a
   * single cell by index. null entries are hidden.
   */
  private _tilemapVisuals = new Map<string, {
    group: THREE.Group;
    sprites: (THREE.Sprite | null)[];
    signature: string;
  }>();

  /** Render a single tilemap entity as a grid of tile sprites. */
  private _renderTilemap(tm: Tilemap, node: THREE.Object3D): void {
    const signature = `${tm.cols}x${tm.rows}/${tm.tileWidth}/${tm.tileHeight}/${tm.rawTiles().join('|')}`;
    const existing = this._tilemapVisuals.get(tm.id);
    if (existing && existing.signature === signature) {
      node.add(existing.group);
      return;
    }
    // Tear down old visuals.
    if (existing) {
      for (const s of existing.sprites) {
        if (s) s.removeFromParent();
      }
    }
    // Build a single placeholder material; tiles are blank when
    // the user hasn't supplied textures yet. Each non-null cell
    // gets a sprite.
    const total = tm.cols * tm.rows;
    const sprites: (THREE.Sprite | null)[] = new Array(total).fill(null);
    const group = new THREE.Group();
    const tileMat = new THREE.SpriteMaterial({
      color: 0x4ade80,
      transparent: false,
    });
    for (let gz = 0; gz < tm.rows; gz++) {
      for (let gx = 0; gx < tm.cols; gx++) {
        const cell = tm.get(gx, gz);
        if (cell === null) continue;
        const s = new THREE.Sprite(tileMat);
        s.scale.set(tm.tileWidth, tm.tileHeight, 1);
        s.position.set(gx * tm.tileWidth + tm.tileWidth / 2, gz * tm.tileHeight + tm.tileHeight / 2, 0);
        group.add(s);
        sprites[gz * tm.cols + gx] = s;
      }
    }
    this._tilemapVisuals.set(tm.id, { group, sprites, signature });
    node.add(group);
  }

  start(): void {
    this._loop();
  }

  dispose(): void {
    this.stopPlay();
    cancelAnimationFrame(this._animId);
    this._resizeObserver.disconnect();
    this.disposeAssetGhost();
    for (const visual of this._spriteVisuals.values()) {
      (visual.material as THREE.Material).dispose();
    }
    this._spriteVisuals.clear();
    for (const tex of this._textureCache.values()) tex.dispose();
    this._textureCache.clear();
    this.renderer.dispose();
    this._canvas.remove();
  }
}
