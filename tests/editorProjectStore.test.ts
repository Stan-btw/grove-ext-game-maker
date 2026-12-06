/**
 * Tests for the editor's project store (localStorage CRUD) and
 * JSON export/import. The store is the only piece of the editor
 * with non-trivial pure logic; the rest is React UI covered by
 * manual smoke tests in the dev page.
 *
 * The Tauri command path is skipped automatically because
 * `__TAURI_INTERNALS__` is undefined in vitest, so the store
 * transparently falls back to localStorage.
 */
import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  listProjects, loadProject, saveProject, deleteProject,
  defaultProject, getLastProjectName, setLastProjectName,
  addAsset, removeAsset, loadAssets,
} from '../../src/renderer/src/editor/projectStore';
import type { SceneJSON } from '../../src/renderer/src/lib/engine';

beforeEach(() => {
  localStorage.clear();
});

describe('projectStore', () => {
  it('saves and loads a project roundtrip with assets', async () => {
    const scene: SceneJSON = {
      name: 'test',
      entities: [
        { name: 'a', transform: { x: 1, y: 2 }, tags: ['player'] },
        { name: 'b', transform: { x: 3 }, children: [{ name: 'c' }] },
      ],
    };
    const assets = [{ id: 'asset:1', name: 'p.png', kind: 'image' as const, dataUrl: 'data:,x' }];
    await saveProject('my-game', scene, assets, undefined, 'A test');
    const loaded = await loadProject('my-game');
    expect(loaded).not.toBeNull();
    expect(loaded!.meta.name).toBe('my-game');
    expect(loaded!.meta.description).toBe('A test');
    expect(loaded!.scene).toEqual(scene);
    expect(loaded!.assets).toEqual(assets);
  });

  it('lists projects sorted by updatedAt desc', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    await saveProject('a', { entities: [] }, []);
    vi.setSystemTime(new Date('2026-02-01T00:00:00Z'));
    await saveProject('b', { entities: [] }, []);
    vi.useRealTimers();
    const list = await listProjects();
    expect(list.map((p) => p.name)).toEqual(['b', 'a']);
  });

  it('returns null for an unknown project', async () => {
    expect(await loadProject('nope')).toBeNull();
  });

  it('returns null for a corrupted entry', async () => {
    localStorage.setItem('grove:editor:bad:meta', '{not json');
    expect(await loadProject('bad')).toBeNull();
  });

  it('deletes a project', async () => {
    await saveProject('temp', { entities: [] }, []);
    expect(await loadProject('temp')).not.toBeNull();
    await deleteProject('temp');
    expect(await loadProject('temp')).toBeNull();
  });

  it('remembers the last opened project', () => {
    expect(getLastProjectName()).toBeNull();
    setLastProjectName('alpha');
    expect(getLastProjectName()).toBe('alpha');
    setLastProjectName(null);
    expect(getLastProjectName()).toBeNull();
  });

  it('defaultProject returns a usable starting scene', () => {
    const p = defaultProject('starter');
    expect(p.meta.name).toBe('starter');
    expect(p.scene.entities).toHaveLength(1);
    expect(p.scene.entities[0].name).toBe('World');
    expect(p.assets).toEqual([]);
  });

  it('a saved project survives a re-read of the same name', async () => {
    await saveProject('p', { entities: [{ name: 'a' }] }, []);
    await saveProject('p', { entities: [{ name: 'b' }, { name: 'c' }] }, []);
    const loaded = await loadProject('p');
    expect(loaded!.scene.entities).toHaveLength(2);
  });

  it('addAsset / removeAsset manipulate the asset list', async () => {
    await saveProject('p', { entities: [] }, []);
    const a = { id: 'asset:1', name: 'a.png', kind: 'image' as const, dataUrl: 'data:,a' };
    const b = { id: 'asset:2', name: 'b.png', kind: 'image' as const, dataUrl: 'data:,b' };
    addAsset('p', a);
    addAsset('p', b);
    expect(loadAssets('p').map((x) => x.id)).toEqual(['asset:1', 'asset:2']);
    removeAsset('p', 'asset:1');
    expect(loadAssets('p').map((x) => x.id)).toEqual(['asset:2']);
  });
});
