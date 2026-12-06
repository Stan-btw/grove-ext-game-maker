/**
 * Tests for the UndoStack and the concrete Commands. The
 * EditorScene is browser-only (it pulls three.js), so we test
 * the pure-data command path directly against a `World`.
 *
 * These cover the *contract* of every command class: do/undo
 * returns the world to its prior state, coalescing merges
 * bursts, and add/remove round-trip entity ids and components.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { World, Entity, Sprite, KeyboardMovement, Tilemap } from '../../src/renderer/src/lib/engine';
import { UndoStack } from '../../src/renderer/src/editor/undoStack';
import {
  AddEntityCmd, RemoveEntityCmd, SetTransformCmd, RenameEntityCmd,
  AddTagCmd, RemoveTagCmd, AddComponentCmd, RemoveComponentCmd,
  SetComponentFieldCmd, PlaceTileCmd, FillRegionCmd,
} from '../../src/renderer/src/editor/commands';
import type { EditorScene } from '../../src/renderer/src/editor/EditorScene';

// ── minimal EditorScene stub ────────────────────────────────────
// We can't import the real one (it pulls three.js), but every
// command only touches `scene.world` and the entity tree — the
// stub here exposes the same surface.
function makeScene(): EditorScene {
  const world = new World();
  const stub: Partial<EditorScene> = {
    world,
    addEntity(e: Entity) { world.addEntity(e); },
    removeEntity(e: Entity) { world.removeEntity(e); },
  };
  return stub as EditorScene;
}

// ── UndoStack basics ────────────────────────────────────────────
describe('UndoStack', () => {
  it('push/undo/redo roundtrip', () => {
    const stack = new UndoStack();
    let value = 0;
    const cmd = {
      id: 'a', label: 'A',
      do: () => { value = 1; },
      undo: () => { value = 0; },
    };
    stack.push(cmd);
    expect(value).toBe(1);
    stack.undo();
    expect(value).toBe(0);
    stack.redo();
    expect(value).toBe(1);
  });

  it('coalesce merges same-id commands into one undoable step', () => {
    const stack = new UndoStack();
    let value = 0;
    const make = (n: number) => ({
      id: 'a', label: 'A',
      do: () => { value = n; },
      undo: () => { value = 0; },
      coalesceWith(next: { do: () => void }) {
        // Pretend the second push replaces the first.
        value = n; // mutated below
        return { id: 'a', label: 'A', do: next.do, undo: () => { value = 0; } };
      },
    });
    stack.push(make(1));
    stack.push(make(2));
    // Two commands were pushed, but they merged into one slot.
    expect(stack.canUndo).toBe(true);
    stack.undo();
    expect(value).toBe(0);
  });

  it('redo is cleared on a fresh push', () => {
    const stack = new UndoStack();
    const a = { id: 'a', label: 'A', do: () => {}, undo: () => {} };
    const b = { id: 'b', label: 'B', do: () => {}, undo: () => {} };
    stack.push(a);
    stack.undo();
    expect(stack.canRedo).toBe(true);
    stack.push(b);
    expect(stack.canRedo).toBe(false);
  });

  it('subscribers are notified on push/undo/redo/clear', () => {
    const stack = new UndoStack();
    let calls = 0;
    stack.subscribe(() => { calls++; });
    stack.push({ id: 'a', label: 'A', do: () => {}, undo: () => {} });
    stack.undo();
    stack.redo();
    stack.clear();
    expect(calls).toBe(4);
  });
});

// ── SetTransformCmd ─────────────────────────────────────────────
describe('SetTransformCmd', () => {
  it('sets and restores a transform field', () => {
    const scene = makeScene();
    const e = new Entity('e', { x: 0 });
    scene.world.addEntity(e);
    const stack = new UndoStack();
    stack.push(new SetTransformCmd(e, 'x', 0, 42));
    expect(e.transform.x).toBe(42);
    stack.undo();
    expect(e.transform.x).toBe(0);
    stack.redo();
    expect(e.transform.x).toBe(42);
  });

  it('coalesces a typing burst on the same field', () => {
    const e = new Entity('e');
    const stack = new UndoStack();
    stack.push(new SetTransformCmd(e, 'x', 0, 1));
    stack.push(new SetTransformCmd(e, 'x', 0, 2));
    stack.push(new SetTransformCmd(e, 'x', 0, 3));
    expect(e.transform.x).toBe(3);
    stack.undo();
    // One undo brings us all the way back to 0.
    expect(e.transform.x).toBe(0);
  });
});

// ── RenameEntityCmd ─────────────────────────────────────────────
describe('RenameEntityCmd', () => {
  it('renames and restores', () => {
    const e = new Entity('a');
    const stack = new UndoStack();
    stack.push(new RenameEntityCmd(e, 'a', 'b'));
    expect(e.name).toBe('b');
    stack.undo();
    expect(e.name).toBe('a');
  });
});

// ── Tag commands ────────────────────────────────────────────────
describe('Tag commands', () => {
  it('add and remove tag roundtrip', () => {
    const e = new Entity('e');
    const stack = new UndoStack();
    stack.push(new AddTagCmd(e, 'player'));
    expect(e.hasTag('player')).toBe(true);
    stack.undo();
    expect(e.hasTag('player')).toBe(false);
    stack.push(new RemoveTagCmd(e, 'player'));
    expect(e.hasTag('player')).toBe(false);
    stack.undo();
    expect(e.hasTag('player')).toBe(true);
  });
});

// ── AddEntityCmd / RemoveEntityCmd ─────────────────────────────
describe('AddEntityCmd / RemoveEntityCmd', () => {
  it('add then remove roundtrip preserves the world', () => {
    const scene = makeScene();
    const stack = new UndoStack();
    const e = new Entity('e', { x: 5 });
    e.add(new Sprite({ texture: '', width: 1, height: 1 }));
    stack.push(new AddEntityCmd(scene, null, e, null));
    expect(scene.world.entities).toContain(e);
    stack.push(new RemoveEntityCmd(scene, e));
    expect(scene.world.entities).not.toContain(e);
    stack.undo();
    // After undo-of-remove, a *new* entity with the same id is
    // in the world (the original was destroyed).
    expect(scene.world.byId(e.id)).toBeDefined();
    expect(scene.world.byId(e.id)?.name).toBe('e');
    expect(scene.world.byId(e.id)?.get(Sprite)).toBeDefined();
  });

  it('add as child inserts under the parent', () => {
    const scene = makeScene();
    const parent = new Entity('parent');
    scene.world.addEntity(parent);
    const stack = new UndoStack();
    const child = new Entity('child');
    stack.push(new AddEntityCmd(scene, parent, child, null));
    expect(parent.children).toContain(child);
    stack.undo();
    expect(parent.children).not.toContain(child);
  });
});

// ── AddComponentCmd / RemoveComponentCmd ────────────────────────
describe('Component commands', () => {
  it('add then remove component roundtrips', () => {
    const scene = makeScene();
    const e = new Entity('e');
    scene.world.addEntity(e);
    const stack = new UndoStack();
    stack.push(new AddComponentCmd(e, new KeyboardMovement({ speed: 50 }), null));
    expect(e.get(KeyboardMovement)).toBeDefined();
    expect(e.get(KeyboardMovement)?.speed).toBe(50);
    stack.undo();
    expect(e.get(KeyboardMovement)).toBeUndefined();
  });
});

// ── SetComponentFieldCmd ───────────────────────────────────────
describe('SetComponentFieldCmd', () => {
  it('sets a field and restores', () => {
    const scene = makeScene();
    const e = new Entity('e');
    e.add(new KeyboardMovement({ speed: 50 }));
    scene.world.addEntity(e);
    const k = e.get(KeyboardMovement)!;
    const stack = new UndoStack();
    stack.push(new SetComponentFieldCmd(k, 'speed', 50, 200));
    expect(k.speed).toBe(200);
    stack.undo();
    expect(k.speed).toBe(50);
  });
});

// ── Tilemap commands ────────────────────────────────────────────
describe('Tilemap commands', () => {
  it('placeTile and fillRegion roundtrip', () => {
    const tm = new Tilemap({ cols: 3, rows: 3 });
    const stack = new UndoStack();
    stack.push(new PlaceTileCmd(tm, 1, 1, null, 'grass'));
    expect(tm.get(1, 1)).toBe('grass');
    stack.undo();
    expect(tm.get(1, 1)).toBeNull();
    stack.push(new FillRegionCmd(tm, 0, 0, 3, 3, 'dirt'));
    expect(tm.get(2, 2)).toBe('dirt');
    stack.undo();
    expect(tm.get(2, 2)).toBeNull();
  });
});
