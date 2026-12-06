/**
 * Build target — produces a self-contained HTML file that runs
 * the current project without any external dependencies.
 *
 * Pipeline:
 *  1. `npm run build:runtime` runs `scripts/build/build-runtime.mjs`,
 *     which uses esbuild to bundle the engine + GameRuntime
 *     into `src/runtime/runtime.bundle.js` (an IIFE).
 *  2. The editor's `EditorApp` imports that bundle as a string
 *     via Vite's `?raw` query and passes it to `buildWeb`.
 *  3. `buildWeb` substitutes the project data + runtime JS
 *     into the template and returns a single self-contained
 *     `.html` the user can open in any browser.
 *
 * The exported HTML reads `window.__GAME_DATA__`, boots the
 * runtime, which creates a three.js scene, builds the world,
 * and starts the game loop. No external dependencies.
 */
import type { Asset } from './projectStore';
import type { SceneJSON } from '../engine';

const RUNTIME_TEMPLATE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>__PROJECT_NAME__</title>
  <style>
    html, body { margin: 0; padding: 0; background: #0f172a; overflow: hidden; height: 100%; }
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; color: #cbd5e1; }
    #root, #canvas-container { position: absolute; inset: 0; }
    canvas { display: block; width: 100% ; height: 100%; image-rendering: pixelated; }
    .badge { position: absolute; top: 8px; left: 8px; padding: 4px 8px; background: rgba(15,23,42,0.8); border: 1px solid #1e293b; border-radius: 4px; font: 11px ui-monospace, monospace; }
  </style>
</head>
<body>
  <div id="root">
    <div id="canvas-container"></div>
    <div class="badge">__PROJECT_NAME__ · Grove Engine</div>
  </div>
  <script>
    window.__GAME_DATA__ = __DATA_PLACEHOLDER__;
  </script>
  <script>
__RUNTIME_JS__
  </script>
</body>
</html>`;

/**
 * Build a single self-contained HTML for the project.
 *
 * `runtimeJs` is the bundled engine + GameRuntime code (output
 * of `npm run build:runtime`). It is inlined into the HTML.
 */
export function buildWeb(
  projectName: string,
  scene: SceneJSON,
  assets: Asset[],
  runtimeJs: string,
): { html: string; filename: string } {
  const gameData = { scene, assets, projectName };
  // Escape `<` so the data can sit inside a <script> block
  // without terminating the element early.
  const dataJson = JSON.stringify(gameData).replace(/</g, '\\u003c');
  const html = RUNTIME_TEMPLATE
    .replace(/__PROJECT_NAME__/g, projectName)
    .replace('__DATA_PLACEHOLDER__', dataJson)
    .replace('__RUNTIME_JS__', runtimeJs);
  return { html, filename: `${projectName}.html` };
}

/**
 * Convenience: build the HTML and trigger a browser download.
 * In a real desktop build this would write to a file via Tauri's
 * file system; for the dev editor we use the browser's download
 * mechanism.
 */
export function buildWebHtml(
  projectName: string,
  scene: SceneJSON,
  assets: Asset[],
  runtimeJs: string,
): void {
  if (typeof document === 'undefined') return; // SSR / node
  const { html, filename } = buildWeb(projectName, scene, assets, runtimeJs);
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
