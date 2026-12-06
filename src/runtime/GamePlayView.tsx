/**
 * GamePlayView — React wrapper for GameRuntime. Mounts the runtime
 * into a container and tears it down on unmount.
 *
 * Used by `?mode=game&project=<name>` (dev page) and by the build
 * target's exported HTML.
 */
import React, { useEffect, useRef, useState } from 'react';
import { GameRuntime } from './GameRuntime';
import type { Asset } from '../editor/projectStore';
import type { SceneJSON } from '../engine';

export interface GamePlayViewProps {
  scene: SceneJSON;
  assets: Asset[];
  projectName?: string;
}

export function GamePlayView({ scene, assets, projectName }: GamePlayViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    try {
      const rt = new GameRuntime({
        scene, assets, projectName,
        container: containerRef.current,
      });
      rt.load();
      rt.start();
      return () => { rt.dispose(); };
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  }, [scene, assets, projectName]);

  return (
    <div className="relative w-full h-full bg-slate-950 overflow-hidden">
      <div ref={containerRef} className="absolute inset-0" />
      {projectName && (
        <div className="absolute top-2 left-2 px-2 py-1 rounded bg-slate-900/80 text-[10px] text-slate-300 font-mono border border-slate-800">
          {projectName}
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center text-red-400 text-sm">
          {error}
        </div>
      )}
    </div>
  );
}
