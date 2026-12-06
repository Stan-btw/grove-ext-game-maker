/**
 * Runtime bundle entry — the single entry point esbuild uses to
 * produce a self-contained JS file that runs a Grove Engine game
 * without any external dependencies. The output of bundling this
 * file is inlined into the exported HTML by `buildWeb.ts`.
 *
 * The bundle reads `window.__GAME_DATA__` (set by the export
 * template) and starts the engine. It is *the* runtime that
 * makes the build target work.
 *
 * Imports here pull in the engine + the regicide components
 * (PlayerRender, PlayerPhysics) and register their factories
 * with the engine's component registry. The built HTML can
 * play regicide-style projects out of the box. Keep this lean:
 * every import ends up in the bundled HTML.
 */
import { GameRuntime } from './GameRuntime';
import { registerComponentFactory } from '../engine';
import { PlayerRender } from '../regicide/PlayerRender';
import { PlayerPhysics } from '../regicide/PlayerPhysics';
import { PlayerFsmComponent } from '../regicide/PlayerFsmComponent';
import { defaultPlayerState } from '../regicide/playerFsm';

export interface GameData {
  scene: any;
  assets?: any;
  projectName?: string;
}

// Register factories so loadScene can reconstruct the regicide
// components from JSON. Each factory returns a Component; the
// entity is wired up automatically.
registerComponentFactory('PlayerRender', () => new PlayerRender());
registerComponentFactory('PlayerPhysics', () => new PlayerPhysics());
registerComponentFactory('PlayerFsmComponent', () => new PlayerFsmComponent(
  // The actual state is mutated in-place by the engine's tick
  // (via the PlayerFsmComponent's onUpdate). The runtime needs
  // a state object that survives the component's lifecycle; we
  // create a fresh default here, the FSM will populate it.
  // (For full regicide behavior the project would carry a
  // pre-built PlayerKeys snapshot — for the MVP we rely on
  // keyboard input to drive the FSM.)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  // (the require is just to lazy-construct the default state;
  //  no fs is involved)
  (() => {
    return defaultPlayerState();
  })()
));

declare global {
  interface Window {
    __GAME_DATA__?: GameData;
  }
}

function boot(): void {
  const data = window.__GAME_DATA__;
  if (!data) {
    const badge = document.querySelector('.badge');
    if (badge) badge.textContent = 'No game data';
    return;
  }
  const root = document.getElementById('canvas-container');
  if (!root) return;
  const rt = new GameRuntime({
    scene: data.scene,
    assets: data.assets,
    projectName: data.projectName,
    container: root,
  });
  rt.load();
  rt.start();
  (window as unknown as { __RUNTIME__?: GameRuntime }).__RUNTIME__ = rt;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
