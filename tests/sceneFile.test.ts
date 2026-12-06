/**
 * Tests for the data-driven scene file format.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  World,
  Entity,
  Component,
  loadScene,
  registerComponentFactory,
  Sprite,
  SpriteAnimation,
  KeyboardMovement,
  Tilemap,
  type SceneJSON,
} from '../../src/renderer/src/lib/engine';

describe('loadScene', () => {
  it('creates a root entity per top-level entity', () => {
    const w = new World();
    const scene: SceneJSON = {
      name: 'test',
      entities: [
        { name: 'a', transform: { x: 1 } },
        { name: 'b', transform: { y: 2 } },
      ],
    };
    const loaded = loadScene(w, scene);
    expect(loaded.roots.length).toBe(2);
    expect(loaded.byName.get('a')?.transform.x).toBe(1);
    expect(loaded.byName.get('b')?.transform.y).toBe(2);
    expect(w.entities.length).toBe(2);
  });

  it('builds Sprite components', () => {
    const w = new World();
    loadScene(w, {
      entities: [
        {
          name: 'sprite-entity',
          components: [{ type: 'Sprite', texture: 'p.png', width: 16, height: 16 }],
        },
      ],
    });
    const e = w.byId(w.entities[0].id)!;
    expect(e.get(Sprite)?.texture).toBe('p.png');
    expect(e.get(Sprite)?.width).toBe(16);
  });

  it('builds SpriteAnimation with embedded SpriteSheet', () => {
    const w = new World();
    loadScene(w, {
      entities: [
        {
          name: 'anim',
          components: [
            { type: 'Sprite', texture: 'p.png', width: 16, height: 16 },
            {
              type: 'SpriteAnimation',
              sheet: { image: 'p.png', imageWidth: 64, frameWidth: 16, frameHeight: 16, frameCount: 4, fps: 8 },
            },
          ],
        },
      ],
    });
    const e = w.entities[0];
    const anim = e.get(SpriteAnimation);
    expect(anim?.sheet.frameCount).toBe(4);
    expect(anim?.sheet.fps).toBe(8);
  });

  it('builds KeyboardMovement components', () => {
    const w = new World();
    loadScene(w, {
      entities: [
        {
          name: 'player',
          components: [
            { type: 'Sprite', texture: 'p.png', width: 16, height: 16 },
            { type: 'KeyboardMovement', speed: 200, bounds: { x: 0, y: 0, width: 100, height: 100 } },
          ],
        },
      ],
    });
    const move = w.entities[0].get(KeyboardMovement);
    expect(move?.speed).toBe(200);
  });

  it('builds Tilemap entities (the entity itself IS a Tilemap)', () => {
    const w = new World();
    loadScene(w, {
      entities: [
        {
          name: 'ground',
          components: [
            {
              type: 'Tilemap',
              cols: 4,
              rows: 2,
              tileWidth: 16,
              tileHeight: 16,
              tiles: ['grass', 'grass', 'water', 'water', 'grass', null, 'water', 'stone'],
            },
          ],
        },
      ],
    });
    const tm = w.entities[0];
    expect(tm).toBeInstanceOf(Tilemap);
    expect((tm as Tilemap).cols).toBe(4);
    expect((tm as Tilemap).rows).toBe(2);
    expect((tm as Tilemap).get(0, 0)).toBe('grass');
    expect((tm as Tilemap).get(3, 1)).toBe('stone');
  });

  it('nests children under their parent', () => {
    const w = new World();
    loadScene(w, {
      entities: [
        {
          name: 'parent',
          transform: { x: 5 },
          children: [
            { name: 'child-a', transform: { x: 1 } },
            {
              name: 'child-b',
              transform: { x: 2 },
              children: [{ name: 'grand', transform: { x: 0.5 } }],
            },
          ],
        },
      ],
    });
    const parent = w.entities[0];
    expect(parent.children.length).toBe(2);
    expect(parent.children[0].name).toBe('child-a');
    expect(parent.children[1].name).toBe('child-b');
    expect(parent.children[1].children[0].name).toBe('grand');
  });

  it('tags are applied to entities', () => {
    const w = new World();
    loadScene(w, {
      entities: [{ name: 'player', tags: ['player', 'controllable'] }],
    });
    expect(w.entities[0].hasTag('player')).toBe(true);
    expect(w.entities[0].hasTag('controllable')).toBe(true);
  });

  it('byId map is populated when id is set', () => {
    const w = new World();
    const loaded = loadScene(w, {
      entities: [
        { id: 'a', name: 'alpha' },
        { id: 'b', name: 'beta' },
      ],
    });
    expect(loaded.byId.get('a')?.name).toBe('alpha');
    expect(loaded.byId.get('b')?.name).toBe('beta');
  });

  it('refuses to load into a non-empty world', () => {
    const w = new World();
    w.addEntity(new Entity('pre'));
    expect(() =>
      loadScene(w, { entities: [{ name: 'late' }] })
    ).toThrow();
  });

  it('unknown component types are skipped with a warning', () => {
    const w = new World();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    loadScene(w, {
      entities: [
        {
          name: 'mystery',
          components: [
            { type: 'Sprite', texture: 'p.png', width: 1, height: 1 },
            { type: 'NonExistentComponent', foo: 'bar' },
          ],
        },
      ],
    });
    expect(warn).toHaveBeenCalled();
    // Sprite still attached.
    expect(w.entities[0].get(Sprite)).toBeDefined();
    warn.mockRestore();
  });

  it('user-registered factory takes precedence over built-in', () => {
    class CustomComponent extends Component {}
    const w = new World();
    const tag = 'my-custom';
    registerComponentFactory('MyCustom', () => {
      const c = new CustomComponent();
      (c as unknown as { tag: string }).tag = tag;
      return c;
    });
    loadScene(w, {
      entities: [
        {
          name: 'with-custom',
          components: [{ type: 'MyCustom' as string }],
        },
      ],
    });
    const c = w.entities[0].components[0] as unknown as { tag: string };
    expect(c.tag).toBe(tag);
  });
});
