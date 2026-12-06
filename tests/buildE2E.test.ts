/**
 * End-to-end smoke test: build the runtime, then build a
 * project, then verify the exported HTML has all the pieces.
 *
 * This is a "build works" check, not a full runtime test (the
 * full test would require a browser).
 */
import { describe, expect, it, beforeAll } from 'vitest';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { execSync } from 'node:child_process';
import { buildWeb } from '../../src/renderer/src/editor/buildWeb';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const BUNDLE_PATH = resolve(ROOT, 'src', 'renderer', 'src', 'runtime', 'runtime.bundle.js');

beforeAll(() => {
  // Rebuild the runtime fresh. No rmSync first: parallel suites read this
  // bundle, and a delete window turns into spurious ENOENTs under vitest's
  // concurrent file execution. esbuild overwrites in place.
  execSync('node scripts/build/build-runtime.mjs', { cwd: ROOT, stdio: 'pipe' });
}, 30_000);

describe('end-to-end build', () => {
  it('produces a bundle and an HTML that contains it', () => {
    expect(existsSync(BUNDLE_PATH)).toBe(true);
    const bundle = readFileSync(BUNDLE_PATH, 'utf-8');
    const { html, filename } = buildWeb('e2e-test', {
      entities: [{ name: 'Player', transform: { x: 1 } }],
    }, [], bundle);
    expect(filename).toBe('e2e-test.html');
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('e2e-test · Grove Engine');
    expect(html).toContain(bundle.slice(0, 200));
    // The data block has the project data.
    expect(html).toMatch(/window\.__GAME_DATA__\s*=\s*\{/);
  });

  it('exported HTML is well-formed (parseable structure)', () => {
    const bundle = readFileSync(BUNDLE_PATH, 'utf-8');
    const { html } = buildWeb('parse-test', { entities: [] }, [], bundle);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html.trimEnd().endsWith('</html>')).toBe(true);
    // Has the canvas container, badge, and two script blocks
    // (one for data, one for runtime).
    expect(html).toContain('id="canvas-container"');
    expect(html.match(/<script>/g)?.length).toBe(2);
  });

  it('round-trips a real-ish project (player + tilemap + asset)', () => {
    const bundle = readFileSync(BUNDLE_PATH, 'utf-8');
    const scene = {
      entities: [
        {
          name: 'World',
          transform: { x: 0, y: 0 },
          children: [
            {
              name: 'Player',
              transform: { x: 0, y: 1 },
              tags: ['player'],
              components: [
                { type: 'Sprite', texture: 'asset:hero', width: 1, height: 1 },
                { type: 'KeyboardMovement', speed: 5 },
              ],
            },
            {
              name: 'Ground',
              transform: { x: 0, y: 0 },
              components: [
                { type: 'Tilemap', cols: 4, rows: 4, tileWidth: 1, tileHeight: 1, tiles: new Array(16).fill('grass') },
              ],
            },
          ],
        },
      ],
    };
    const assets = [
      { id: 'asset:hero', name: 'hero.png', kind: 'image' as const, dataUrl: 'data:image/png;base64,AAAA' },
    ];
    const { html } = buildWeb('rpg', scene, assets, bundle);
    const dataMatch = html.match(/window\.__GAME_DATA__\s*=\s*(\{[\s\S]*?\});/);
    expect(dataMatch).not.toBeNull();
    const parsed = JSON.parse(dataMatch![1].replace(/\\u003c/g, '<')) as {
      scene: { entities: { name: string; children?: unknown[] }[] };
      assets: { id: string }[];
    };
    expect(parsed.scene.entities[0].children).toHaveLength(2);
    expect(parsed.assets[0].id).toBe('asset:hero');
  });
});
