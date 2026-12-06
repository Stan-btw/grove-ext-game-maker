/**
 * Tests for the actual runtime bundle produced by esbuild. This
 * reads `src/runtime/runtime.bundle.js` (produced by
 * `npm run build:runtime`) and verifies it can be inlined into
 * the build target's output.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { buildWeb } from '../../src/renderer/src/editor/buildWeb';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BUNDLE_PATH = resolve(__dirname, '../..', 'src', 'renderer', 'src', 'runtime', 'runtime.bundle.js');

describe('runtime bundle (production-built)', () => {
  it('exists at the expected path', () => {
    expect(existsSync(BUNDLE_PATH)).toBe(true);
  });

  it('is a single self-contained IIFE (no top-level require/import)', () => {
    const bundle = readFileSync(BUNDLE_PATH, 'utf-8');
    // No top-level `require(` (we use IIFE format, no external deps).
    expect(bundle).not.toMatch(/^import\s/m);
    expect(bundle).not.toMatch(/^export\s/m);
    // Should start with 'use strict' (esbuild's default).
    expect(bundle.startsWith('"use strict"')).toBe(true);
  });

  it('contains the engine code (heuristic: walks entities and updates components)', () => {
    const bundle = readFileSync(BUNDLE_PATH, 'utf-8');
    // The engine's tick iterates entities and calls onUpdate. The
    // minified names survive inside string property names (entity
    // names like 'worldX' are NOT mangled). We test a less-fragile
    // pattern: the engine's event-bus flush method is present.
    expect(bundle).toContain('flush');
  });

  it('contains three.js code (the host layer pulls it in)', () => {
    const bundle = readFileSync(BUNDLE_PATH, 'utf-8');
    // The three.js classes are minified but appear as constructor
    // names. Spot-check a few that survive minification.
    expect(bundle).toContain('WebGLRenderer');
    expect(bundle).toContain('OrthographicCamera');
  });

  it('exposes __GAME_DATA__ and a boot path', () => {
    const bundle = readFileSync(BUNDLE_PATH, 'utf-8');
    // The runtime reads the data and starts.
    expect(bundle).toContain('__GAME_DATA__');
    expect(bundle).toContain('canvas-container');
  });

  it('inlines cleanly into the build target output', () => {
    const bundle = readFileSync(BUNDLE_PATH, 'utf-8');
    const scene = { entities: [{ name: 'Player', tags: ['player'] }] };
    const { html } = buildWeb('test', scene, [], bundle);
    // The bundle text appears verbatim in the HTML.
    expect(html).toContain(bundle.slice(0, 100));
    expect(html).toContain(bundle.slice(-50));
    // The HTML has both the data block and the runtime block.
    expect(html.match(/<script>/g)?.length).toBe(2);
  });

  it('exports a reasonable file size (under 1MB)', () => {
    const bundle = readFileSync(BUNDLE_PATH, 'utf-8');
    expect(bundle.length).toBeLessThan(1_000_000);
  });
});
