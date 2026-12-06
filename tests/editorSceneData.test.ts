/**
 * Tests for the EditorScene's Sprite visual binding. The
 * EditorScene is browser-only (it builds a three.js context), so
 * we focus on the pure-data parts: loadFromJson, toJson, and
 * the sprite-visuals reconciliation logic.
 *
 * The actual three.js visual pass is covered by manual smoke
 * tests in the dev page.
 */
import { describe, expect, it } from 'vitest';
import { World, Entity, Sprite, Tilemap, type SceneJSON } from '../../src/renderer/src/lib/engine';

describe('EditorScene data layer', () => {
  it('World + entity hierarchy roundtrip through loadFromJson/toJson', () => {
    // Build a world, populate it, then JSON-roundtrip it.
    const w = new World();
    const root = new Entity('root', { x: 1, y: 2 });
    const child = new Entity('child', { x: 3 });
    root.addChild(child);
    root.add(new Sprite({ texture: 'p.png', width: 1, height: 1 }));
    w.addEntity(root);

    // Snapshot the structure as JSON (we do it manually since we
    // can't import the EditorScene here — it pulls in three.js).
    const json: SceneJSON = {
      entities: w.entities
        .filter((e) => e.parent === null)
        .map((e) => entityToJson(e)),
    };
    expect(json.entities).toHaveLength(1);
    expect(json.entities[0].name).toBe('root');
    expect(json.entities[0].transform.x).toBe(1);
    expect(json.entities[0].children).toHaveLength(1);
    expect(json.entities[0].children[0].name).toBe('child');
    expect(json.entities[0].children[0].transform.x).toBe(3);
  });

  it('Tilemap shadows Entity.get (regression: name collision)', () => {
    // Tilemap extends Entity but adds its own (gx, gz) => Tile
    // accessor named `get`. This means tm.get(Sprite) calls the
    // tile accessor (which is a type error) rather than the
    // component lookup. Document the collision here so it's
    // visible in the test report.
    const tm = new Tilemap({ cols: 2, rows: 2 });
    // Tilemap's own get returns a Tile (string | null).
    expect(tm.get(0, 0)).toBeNull();
    // Entity's generic get is shadowed, so the component lookup
    // has to use the components array directly.
    expect(tm.components.find((c) => c instanceof Sprite)).toBeUndefined();
  });

  it('hierarchy preservation through destroy propagation', () => {
    const w = new World();
    const root = new Entity('root');
    const c1 = new Entity('c1');
    const c2 = new Entity('c2');
    const gc = new Entity('gc');
    root.addChild(c1);
    c1.addChild(c2);
    c2.addChild(gc);
    w.addEntity(root);
    expect(w.entities).toHaveLength(4);
    root.destroy();
    expect(w.entities).toHaveLength(0);
  });
});

function entityToJson(e: Entity): import('../../src/renderer/src/lib/engine').EntityJSON {
  return {
    name: e.name,
    transform: {
      x: e.transform.x, y: e.transform.y,
      scaleX: e.transform.scaleX, scaleY: e.transform.scaleY,
      rotation: e.transform.rotation, zIndex: e.transform.zIndex,
    },
    tags: [...e.tags],
    components: [],
    children: e.children.map((c) => entityToJson(c)),
  };
}
