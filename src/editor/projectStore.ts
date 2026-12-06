/**
 * Project store — saves the current project (and its scene + assets)
 * to localStorage (dev) or to the file system via Tauri (production).
 * A project is identified by name.
 *
 * The dev-page fallback uses localStorage + JSON import/export as a
 * portable stand-in. When running inside the Tauri shell the same API
 * routes to `editor_projects_*` Rust commands, which persist to
 * `~/Developer/grove-projects/<name>/` (manifest + scene + prefabs +
 * per-asset JSON files).
 */
import type { SceneJSON, EntityJSON } from '../engine';

export type AssetKind = 'image' | 'audio';

export interface Asset {
  id: string;
  name: string;
  kind: AssetKind;
  /** Data URL for the asset (e.g. `data:image/png;base64,...`). */
  dataUrl: string;
  /** Pixel width/height for image assets, populated after decode. */
  width?: number;
  height?: number;
}

export interface ProjectMeta {
  name: string;
  /** ISO timestamp of the last save. */
  updatedAt: string;
  /** Optional description shown in the project browser. */
  description?: string;
}

const PREFIX = 'grove:editor:';

// ── Tauri bridge detection ────────────────────────────────────────

/** True when the renderer is running inside the Tauri shell and the
 *  `editor_projects_*` Rust commands are available. Used as a
 *  runtime branch so the dev page (which has no Tauri) keeps using
 *  localStorage while the desktop build writes to disk. */
export function isProjectStoreTauri(): boolean {
  return typeof window !== 'undefined'
    && (window as unknown as Record<string, unknown>)['__TAURI_INTERNALS__'] !== undefined;
}

interface TauriInvoke {
  (cmd: string, args?: Record<string, unknown>): Promise<unknown>;
}

function tauriInvoke(): TauriInvoke | null {
  if (typeof window === 'undefined') return null;
  const t = (window as unknown as Record<string, unknown>)['__TAURI_INTERNALS__'] as
    | { invoke?: TauriInvoke }
    | undefined;
  return t?.invoke ?? null;
}

function metaKey(name: string): string { return `${PREFIX}${name}:meta`; }
function sceneKey(name: string): string { return `${PREFIX}${name}:scene`; }
function assetsKey(name: string): string { return `${PREFIX}${name}:assets`; }
function prefabsKey(name: string): string { return `${PREFIX}${name}:prefabs`; }

/** List all known projects. */
export async function listProjects(): Promise<ProjectMeta[]> {
  const invoke = tauriInvoke();
  if (invoke) {
    try {
      const summaries = await invoke('editor_projects_list') as Array<{
        name: string;
        description: string;
        updatedAt: string;
        projection: string;
      }>;
      return summaries.map((s) => ({
        name: s.name,
        description: s.description,
        updatedAt: s.updatedAt,
      }));
    } catch (e) {
      console.warn('[projectStore] editor_projects_list failed, falling back to localStorage:', e);
    }
  }
  return listProjectsLocal();
}

function listProjectsLocal(): ProjectMeta[] {
  const out: ProjectMeta[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith(PREFIX) || !k.endsWith(':meta')) continue;
    const raw = localStorage.getItem(k);
    if (!raw) continue;
    try {
      out.push(JSON.parse(raw) as ProjectMeta);
    } catch {
      // skip corrupted entries
    }
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export interface LoadedProject {
  meta: ProjectMeta;
  scene: SceneJSON;
  assets: Asset[];
  prefabs: Record<string, EntityJSON>;
}

export async function loadProject(name: string): Promise<LoadedProject | null> {
  const invoke = tauriInvoke();
  if (invoke) {
    try {
      const result = await invoke('editor_projects_open', { name }) as {
        meta: { name: string; description: string; updatedAt: string };
        scene: SceneJSON;
        prefabs: Record<string, EntityJSON>;
        assets: Asset[];
      };
      return {
        meta: {
          name: result.meta.name,
          description: result.meta.description,
          updatedAt: result.meta.updatedAt,
        },
        scene: result.scene,
        assets: result.assets,
        prefabs: result.prefabs,
      };
    } catch (e) {
      console.warn(`[projectStore] editor_projects_open("${name}") failed, falling back:`, e);
    }
  }
  return loadProjectLocal(name);
}

function loadProjectLocal(name: string): LoadedProject | null {
  const metaRaw = localStorage.getItem(metaKey(name));
  const sceneRaw = localStorage.getItem(sceneKey(name));
  if (!metaRaw || !sceneRaw) return null;
  try {
    const meta = JSON.parse(metaRaw) as ProjectMeta;
    const scene = JSON.parse(sceneRaw) as SceneJSON;
    const assets = loadAssets(name);
    const prefabs = loadPrefabs(name);
    return { meta, scene, assets, prefabs };
  } catch {
    return null;
  }
}

export async function saveProject(
  name: string, scene: SceneJSON, assets: Asset[], prefabs?: Record<string, EntityJSON>, description?: string,
): Promise<ProjectMeta> {
  const invoke = tauriInvoke();
  if (invoke) {
    try {
      const summary = await invoke('editor_projects_save', {
        payload: {
          name,
          description: description ?? '',
          projection: 'orthographic',
          scene,
          prefabs: prefabs ?? {},
          assets,
        },
      }) as { name: string; description: string; updatedAt: string };
      // Mirror to localStorage so the last-project name and a stale
      // read still work if the renderer falls back to the local
      // path mid-session.
      saveProjectLocal(name, scene, assets, prefabs, description);
      return {
        name: summary.name,
        description: summary.description,
        updatedAt: summary.updatedAt,
      };
    } catch (e) {
      console.warn(`[projectStore] editor_projects_save("${name}") failed, falling back:`, e);
    }
  }
  return saveProjectLocal(name, scene, assets, prefabs, description);
}

function saveProjectLocal(
  name: string, scene: SceneJSON, assets: Asset[], prefabs?: Record<string, EntityJSON>, description?: string,
): ProjectMeta {
  const meta: ProjectMeta = {
    name,
    updatedAt: new Date().toISOString(),
    description,
  };
  localStorage.setItem(metaKey(name), JSON.stringify(meta));
  localStorage.setItem(sceneKey(name), JSON.stringify(scene));
  localStorage.setItem(assetsKey(name), JSON.stringify(assets));
  if (prefabs) localStorage.setItem(prefabsKey(name), JSON.stringify(prefabs));
  return meta;
}

export function saveScene(name: string, scene: SceneJSON): void {
  localStorage.setItem(sceneKey(name), JSON.stringify(scene));
}

export async function deleteProject(name: string): Promise<void> {
  const invoke = tauriInvoke();
  if (invoke) {
    try {
      await invoke('editor_projects_delete', { name });
    } catch (e) {
      console.warn(`[projectStore] editor_projects_delete("${name}") failed:`, e);
    }
  }
  deleteProjectLocal(name);
}

function deleteProjectLocal(name: string): void {
  localStorage.removeItem(metaKey(name));
  localStorage.removeItem(sceneKey(name));
  localStorage.removeItem(assetsKey(name));
  localStorage.removeItem(prefabsKey(name));
}

// ── Prefab CRUD ────────────────────────────────────────────────────

export function loadPrefabs(projectName: string): Record<string, EntityJSON> {
  const raw = localStorage.getItem(prefabsKey(projectName));
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, EntityJSON>;
  } catch {
    return {};
  }
}

export function savePrefabs(projectName: string, prefabs: Record<string, EntityJSON>): void {
  localStorage.setItem(prefabsKey(projectName), JSON.stringify(prefabs));
}

const LAST_PROJECT_KEY = `${PREFIX}last-project`;

/** The name of the most-recently-opened project, or null. */
export function getLastProjectName(): string | null {
  return localStorage.getItem(LAST_PROJECT_KEY);
}
export function setLastProjectName(name: string | null): void {
  if (name === null) localStorage.removeItem(LAST_PROJECT_KEY);
  else localStorage.setItem(LAST_PROJECT_KEY, name);
}

// ── Asset CRUD ───────────────────────────────────────────────────────

export function loadAssets(projectName: string): Asset[] {
  const raw = localStorage.getItem(assetsKey(projectName));
  if (!raw) return [];
  try {
    return JSON.parse(raw) as Asset[];
  } catch {
    return [];
  }
}

export function saveAssets(projectName: string, assets: Asset[]): void {
  localStorage.setItem(assetsKey(projectName), JSON.stringify(assets));
}

export function addAsset(projectName: string, asset: Asset): void {
  const assets = loadAssets(projectName);
  assets.push(asset);
  saveAssets(projectName, assets);
}

export function removeAsset(projectName: string, id: string): void {
  const assets = loadAssets(projectName).filter((a) => a.id !== id);
  saveAssets(projectName, assets);
}

// ── Defaults ────────────────────────────────────────────────────────

export interface NewProjectResult {
  meta: ProjectMeta;
  scene: SceneJSON;
  assets: Asset[];
}

/**
 * A minimal starter project the user sees when they click New:
 *  - a "World" root
 *  - a player entity with a Sprite + KeyboardMovement (tagged "player")
 *  - a 6×4 ground Tilemap with grass tiles
 *
 * Without an image asset, the sprite shows as a colored quad —
 * it's enough to play-test movement and prove the loop works.
 * The user can then import assets to dress it up.
 */
export function defaultProject(name: string): NewProjectResult {
  const groundTiles: (string | null)[] = [];
  for (let gz = 0; gz < 4; gz++) {
    for (let gx = 0; gx < 6; gx++) {
      groundTiles.push('grass');
    }
  }
  return {
    meta: { name, updatedAt: new Date().toISOString(), description: 'New project' },
    scene: {
      name,
      entities: [
        {
          name: 'World',
          transform: { x: 0, y: 0, zIndex: 0 },
          tags: [],
          components: [],
          children: [
            {
              name: 'Ground',
              transform: { x: -3, y: 0, zIndex: 0 },
              tags: ['ground'],
              components: [
                {
                  type: 'Tilemap',
                  cols: 6,
                  rows: 4,
                  tileWidth: 1,
                  tileHeight: 1,
                  tiles: groundTiles,
                },
              ],
              children: [],
            },
            {
              name: 'Player',
              transform: { x: 0, y: 0, zIndex: 10 },
              tags: ['player'],
              components: [
                { type: 'Sprite', texture: '', width: 1, height: 1, alphaTest: 0 },
                { type: 'KeyboardMovement', speed: 5, bounds: { x: -6, y: -2, width: 12, height: 6 } },
              ],
              children: [],
            },
          ],
        },
      ],
    },
    assets: [],
  };
}

// ── File I/O ────────────────────────────────────────────────────────

/** Trigger a browser download of the scene as a .scene.json file. */
export function exportSceneAsFile(name: string, scene: SceneJSON): void {
  const blob = new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.scene.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Read a scene from a File the user picked. */
export function importSceneFromFile(file: File): Promise<SceneJSON> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(String(reader.result)) as SceneJSON;
        resolve(json);
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/** Read a file and resolve to a data URL. */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Decode a data-URL image and return its dimensions. */
export function probeImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });
}
