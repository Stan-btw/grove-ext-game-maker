/**
 * Tests for the build target after the runtime is now bundled.
 * Verifies that the engine + runtime code is correctly inlined
 * into the exported HTML along with the project data.
 */
import { describe, expect, it } from 'vitest';
import { buildWeb } from '../../src/renderer/src/editor/buildWeb';
import type { Asset } from '../../src/renderer/src/editor/projectStore';
import type { SceneJSON } from '../../src/renderer/src/lib/engine';

// A tiny but representative runtime stub. In production this is
// replaced by the IIFE produced by `npm run build:runtime`.
const STUB_RUNTIME = `(function(){var d=window.__GAME_DATA__;if(!d)return;var r=document.getElementById('canvas-container');r.textContent=d.projectName;})();`;

describe('buildWeb (with runtime)', () => {
  it('embeds the runtime inside the HTML', () => {
    const { html } = buildWeb('game', { entities: [] }, [], STUB_RUNTIME);
    expect(html).toContain(STUB_RUNTIME);
    // The runtime is in a separate <script> block from the data.
    expect(html.match(/<script>/g)?.length).toBe(2);
  });

  it('runtime block is loaded after __GAME_DATA__ is set', () => {
    const { html } = buildWeb('game', { entities: [] }, [], STUB_RUNTIME);
    const dataIdx = html.indexOf('__GAME_DATA__ = ');
    const runtimeIdx = html.indexOf(STUB_RUNTIME);
    expect(dataIdx).toBeGreaterThan(-1);
    expect(runtimeIdx).toBeGreaterThan(-1);
    // The data is set before the runtime runs so the runtime can
    // read it. Both checks together: the runtime block comes
    // after the data block in document order.
    expect(runtimeIdx).toBeGreaterThan(dataIdx);
  });

  it('escapes `<` in the inlined JSON so it can sit inside a <script>', () => {
    const scene: SceneJSON = {
      entities: [{ name: 'a<b' }],
    };
    const { html } = buildWeb('escape-test', scene, [], STUB_RUNTIME);
    const dataMatch = html.match(/window\.__GAME_DATA__\s*=\s*(\{[\s\S]*?\});/);
    expect(dataMatch).not.toBeNull();
    expect(dataMatch![1]).toContain('\\u003c');
  });

  it('passes through large runtime strings without truncation', () => {
    // Simulate a large bundle (the real bundle is ~530KB).
    const big = '/* ' + 'x'.repeat(600_000) + ' */ var __engine__ = {};';
    const { html } = buildWeb('big', { entities: [] }, [], big);
    expect(html).toContain(big.slice(-50));
  });

  it('project name is substituted in the title and badge', () => {
    const { html } = buildWeb('my-cool-game', { entities: [] }, [], STUB_RUNTIME);
    expect(html).toContain('<title>my-cool-game</title>');
    expect(html).toContain('my-cool-game · Grove Engine');
  });

  it('round-trips a project with assets, sprites, and tilemap', () => {
    const scene: SceneJSON = {
      entities: [
        {
          name: 'World',
          transform: { x: 0, y: 0 },
          components: [],
          children: [
            {
              name: 'Player',
              transform: { x: 0, y: 1 },
              tags: ['player'],
              components: [
                { type: 'Sprite', texture: 'asset:hero', width: 1, height: 1 },
                { type: 'KeyboardMovement', speed: 5 },
              ],
              children: [],
            },
            {
              name: 'Ground',
              transform: { x: -3, y: 0 },
              components: [
                {
                  type: 'Tilemap',
                  cols: 6,
                  rows: 4,
                  tileWidth: 1,
                  tileHeight: 1,
                  tiles: new Array(24).fill('grass'),
                },
              ],
              children: [],
            },
          ],
        },
      ],
    };
    const assets: Asset[] = [
      { id: 'asset:hero', name: 'hero.png', kind: 'image', dataUrl: 'data:image/png;base64,AAAA' },
    ];
    const { html, filename } = buildWeb('rpg', scene, assets, STUB_RUNTIME);
    expect(filename).toBe('rpg.html');
    const dataMatch = html.match(/window\.__GAME_DATA__\s*=\s*(\{[\s\S]*?\});/);
    expect(dataMatch).not.toBeNull();
    const parsed = JSON.parse(dataMatch![1].replace(/\\u003c/g, '<')) as {
      projectName: string;
      scene: SceneJSON;
      assets: Asset[];
    };
    expect(parsed.projectName).toBe('rpg');
    expect(parsed.scene.entities[0].children).toHaveLength(2);
    expect(parsed.assets[0].dataUrl).toContain('data:image/png');
  });
});
