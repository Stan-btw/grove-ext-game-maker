/**
 * Game runtime entry point. Reads `?project=<name>` from the URL
 * and runs that project from localStorage. Used by:
 *  - `game.html?project=<name>` in the dev server
 *  - the editor's "Play in new tab" button
 *  - the build target's exported HTML (after data is inlined)
 *
 * The export path replaces the `loadProjectByName` call with a
 * `__GAME_DATA__` global that contains the project payload.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { GamePlayView } from './GamePlayView';
import { loadProject } from '../editor/projectStore';
import type { Asset } from '../editor/projectStore';
import type { SceneJSON } from '../engine';
import { ErrorBoundary } from '../ui/ErrorBoundary';

interface GameData {
  scene: SceneJSON;
  assets: Asset[];
  projectName: string;
}

async function getGameData(): Promise<any> {
  // 1. Inlined data (build target).
  const w = window as unknown as { __GAME_DATA__?: any };
  if (w.__GAME_DATA__) return w.__GAME_DATA__;

  // 2. Dev: read from localStorage by name.
  const params = new URLSearchParams(window.location.search);
  const name = params.get('project');
  if (!name) return null;
  const loaded = await loadProject(name);
  if (!loaded) return null;
  return { scene: loaded.scene, assets: loaded.assets, projectName: loaded.meta.name };
}

getGameData().then((data) => {
  const root = document.getElementById('root');
  if (!root) throw new Error('No #root element');

  if (!data) {
    createRoot(root).render(
    <div className="h-screen w-screen flex items-center justify-center bg-slate-950 text-slate-300 text-sm font-mono">
      <div className="text-center">
        <p className="text-purple-300">Grove Engine — Game Runtime</p>
        <p className="mt-2 text-slate-500">
          No project loaded. Open <code>game.html?project=&lt;name&gt;</code> from the editor.
        </p>
      </div>
    </div>,
  );
} else {
  createRoot(root).render(
    <ErrorBoundary>
      <React.StrictMode>
        <div className="h-screen w-screen bg-slate-950">
          <GamePlayView scene={data.scene} assets={data.assets} projectName={data.projectName} />
        </div>
      </React.StrictMode>
    </ErrorBoundary>,
  );
}
});
