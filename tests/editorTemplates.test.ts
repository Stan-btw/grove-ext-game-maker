/**
 * Tests for the project template system — Blank, Platformer,
 * Regicide, Isometric Scene. Each template produces a
 * `NewProjectResult` with a scene + asset list.
 */
import { describe, expect, it } from 'vitest';
import { TEMPLATES, getTemplate, type NewProjectResult } from '../../src/renderer/src/editor/templates';

describe('templates', () => {
  it('exposes the four built-in templates', () => {
    const ids = TEMPLATES.map((t) => t.id);
    expect(ids).toContain('blank');
    expect(ids).toContain('platformer');
    expect(ids).toContain('regicide');
    expect(ids).toContain('isopixel');
  });

  it('getTemplate returns the matching descriptor or blank', () => {
    expect(getTemplate('regicide').id).toBe('regicide');
    expect(getTemplate('does-not-exist').id).toBe('blank');
  });

  it('Blank template produces an empty world', () => {
    const t = getTemplate('blank');
    const r = t.create('test');
    expect(r.meta.name).toBe('test');
    expect(r.scene.entities).toHaveLength(1);
    expect(r.scene.entities[0].name).toBe('World');
    expect(r.scene.entities[0].children).toHaveLength(0);
    expect(r.assets).toHaveLength(0);
  });

  it('Platformer template has a player + tilemap ground', () => {
    const t = getTemplate('platformer');
    const r = t.create('platformer-test');
    expect(r.meta.name).toBe('platformer-test');
    const world = r.scene.entities[0];
    expect(world.children).toHaveLength(2);
    const ground = world.children!.find((c) => c.name === 'Ground');
    const player = world.children!.find((c) => c.name === 'Player');
    expect(ground).toBeDefined();
    expect(player).toBeDefined();
    // Ground has a Tilemap with 6×4 = 24 tiles.
    const tilemap = ground!.components!.find((c) => c.type === 'Tilemap');
    expect(tilemap).toBeDefined();
    expect((tilemap as { tiles: unknown[] }).tiles).toHaveLength(24);
    // Player has Sprite + KeyboardMovement.
    expect(player!.components!.find((c) => c.type === 'Sprite')).toBeDefined();
    expect(player!.components!.find((c) => c.type === 'KeyboardMovement')).toBeDefined();
    expect(player!.tags).toContain('player');
  });

  it('Regicide template wires the regicide-specific components', () => {
    const t = getTemplate('regicide');
    const r = t.create('regicide-test');
    const world = r.scene.entities[0];
    const player = world.children!.find((c) => c.name === 'Player');
    expect(player).toBeDefined();
    const componentTypes = player!.components!.map((c) => c.type);
    expect(componentTypes).toContain('Sprite');
    expect(componentTypes).toContain('KeyboardMovement');
    expect(componentTypes).toContain('PlayerRender');
    expect(componentTypes).toContain('PlayerPhysics');
    // The Regicide template pre-loads assets (URLs).
    expect(r.assets.length).toBeGreaterThan(0);
    for (const a of r.assets) {
      expect(a.url).toMatch(/^(\/|https?:)/);
      expect(a.name).toBeTruthy();
    }
  });

  it('Isometric template has a tilemap with a center tile variant', () => {
    const t = getTemplate('isopixel');
    const r = t.create('iso-test');
    const world = r.scene.entities[0];
    expect(world.children).toHaveLength(2);
    const ground = world.children!.find((c) => c.name === 'Ground');
    expect(ground).toBeDefined();
    const tilemap = ground!.components!.find((c) => c.type === 'Tilemap') as {
      tiles: (string | null)[]; cols: number; rows: number;
    };
    expect(tilemap.cols * tilemap.rows).toBe(tilemap.tiles.length);
    // The center tile (2, 2) is "water" (the pond).
    expect(tilemap.tiles[tilemap.cols * 2 + 2]).toBe('water');
  });

  it('every template creates a valid NewProjectResult shape', () => {
    for (const t of TEMPLATES) {
      const r: NewProjectResult = t.create('shape-test');
      expect(r.meta.name).toBe('shape-test');
      expect(r.scene.entities.length).toBeGreaterThan(0);
      for (const e of r.scene.entities) {
        expect(e.name).toBeTruthy();
        // Children, if present, must have a name.
        for (const c of e.children ?? []) {
          expect(c.name).toBeTruthy();
        }
      }
    }
  });
});
