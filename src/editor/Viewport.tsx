import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Eye, Hand } from 'lucide-react';
import { ContextMenu, type ContextMenuEntry } from '@grove/ui';
import type { EditorScene } from './EditorScene';
import type { Entity, EntityJSON } from '../engine';

interface ViewportProps {
  scene: EditorScene;
  selectedId: string | null;
  onSelect: (entity: Entity | null) => void;
  readOnly: boolean;
  /** Right-click in empty space — called with world coords. */
  onAddEntityAt?: (x: number, y: number) => void;
  /** Drop an asset (id) onto the canvas — EditorApp turns it into
   *  an entity with a Sprite component. */
  onAddEntityFromAsset?: (assetId: string, worldX: number, worldY: number) => void;
  prefabs?: Record<string, EntityJSON>;
  onSpawnPrefab?: (prefabKey: string, x: number, y: number) => void;
}

export function Viewport({ scene, selectedId, onSelect, readOnly, onAddEntityAt, onAddEntityFromAsset, prefabs, onSpawnPrefab }: ViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; world: { x: number; y: number; z: number } | null } | null>(null);
  const [coordReadout, setCoordReadout] = useState<{ x: number; y: number; z: number } | null>(null);
  const selectedNode = selectedId ? scene.graph.nodes.get(selectedId) : null;

  // Mount the editor's three.js canvas into the container.
  useEffect(() => {
    if (!containerRef.current) return;
  }, []);

  // Click handler: pick the entity under the pointer and select it.
  useEffect(() => {
    const canvas = scene.renderer.domElement;
    function onClick(ev: MouseEvent) {
      if (readOnly) return;
      const e = scene.pick(ev.clientX, ev.clientY);
      onSelect(e);
    }
    canvas.addEventListener('click', onClick);
    return () => canvas.removeEventListener('click', onClick);
  }, [scene, readOnly, onSelect]);

  // Highlight the selected entity with a wireframe outline.
  useEffect(() => {
    if (!selectedNode) return;
    const existing = selectedNode.getObjectByName('__editorOutline');
    if (existing) selectedNode.remove(existing);
    const geo = new THREE.BoxGeometry(1.2, 1.2, 0.1);
    const edges = new THREE.EdgesGeometry(geo);
    const mat = new THREE.LineBasicMaterial({ color: 0xa78bfa, depthTest: false });
    const outline = new THREE.LineSegments(edges, mat);
    outline.name = '__editorOutline';
    outline.userData['__editorOutline'] = true;
    outline.renderOrder = 999;
    selectedNode.add(outline);
    return () => {};
  }, [selectedNode]);

  // Pan with middle mouse / shift+drag. Zoom with wheel. Right-click
  // opens the viewport context menu with a world-space cursor.
  useEffect(() => {
    const canvas = scene.renderer.domElement;
    let panning = false;
    let lastX = 0, lastY = 0;
    function onPointerDown(ev: PointerEvent) {
      if (ev.button === 1 || (ev.button === 0 && ev.shiftKey)) {
        panning = true;
        lastX = ev.clientX;
        lastY = ev.clientY;
        canvas.setPointerCapture(ev.pointerId);
      }
    }
    function onPointerMove(ev: PointerEvent) {
      if (panning) {
        const dx = (ev.clientX - lastX) / canvas.clientWidth * 20;
        const dy = -(ev.clientY - lastY) / canvas.clientHeight * 20;
        scene.camera.position.x -= dx;
        scene.camera.position.y -= dy;
        lastX = ev.clientX;
        lastY = ev.clientY;
        setCoordReadout(null);
        return;
      }
      if (!readOnly) {
        const world = scene.unproject(ev.clientX, ev.clientY);
        if (world) {
          setCoordReadout(scene.snapToGrid(world.x, world.y));
        } else {
          setCoordReadout(null);
        }
      }
    }
    function onPointerUp(ev: PointerEvent) {
      panning = false;
      canvas.releasePointerCapture(ev.pointerId);
    }
    function onWheel(ev: WheelEvent) {
      ev.preventDefault();
      // Zoom only makes sense on the orthographic camera. In 3D
      // mode the wheel is unused (the perspective FOV is fixed).
      const cam = scene.camera as THREE.OrthographicCamera;
      if ('zoom' in cam) {
        const z = cam.zoom * (ev.deltaY > 0 ? 0.9 : 1.1);
        cam.zoom = Math.max(0.1, Math.min(10, z));
        cam.updateProjectionMatrix();
      }
    }
    function onContextMenu(ev: MouseEvent) {
      if (readOnly) return;
      ev.preventDefault();
      const world = scene.unproject(ev.clientX, ev.clientY);
      setMenu({ x: ev.clientX, y: ev.clientY, world });
    }
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
    };
  }, [scene, readOnly]);

  // Drag-and-drop from the AssetBrowser: show a ghost sprite
  // following the cursor, then on drop create the entity at the
  // snapped world position.
  useEffect(() => {
    const canvas = scene.renderer.domElement;
    function onDragOver(ev: DragEvent) {
      if (readOnly) return;
      if (!ev.dataTransfer?.types.includes('application/x-grove-asset')) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'copy';
      const id = ev.dataTransfer.getData('application/x-grove-asset');
      if (!id) return;
      const world = scene.unproject(ev.clientX, ev.clientY);
      if (!world) return;
      const snapped = scene.snapToGrid(world.x, world.y);
      scene.showAssetGhost(id, snapped.x, snapped.y);
    }
    function onDrop(ev: DragEvent) {
      if (readOnly) return;
      const id = ev.dataTransfer?.getData('application/x-grove-asset');
      scene.hideAssetGhost();
      if (!id) return;
      ev.preventDefault();
      const world = scene.unproject(ev.clientX, ev.clientY);
      if (!world) return;
      const snapped = scene.snapToGrid(world.x, world.y);
      onAddEntityFromAsset?.(id, snapped.x, snapped.y);
    }
    function onDragLeave() {
      scene.hideAssetGhost();
    }
    function onGlobalDragEnd() {
      scene.hideAssetGhost();
    }
    canvas.addEventListener('dragover', onDragOver);
    canvas.addEventListener('drop', onDrop);
    canvas.addEventListener('dragleave', onDragLeave);
    window.addEventListener('dragend', onGlobalDragEnd);
    return () => {
      canvas.removeEventListener('dragover', onDragOver);
      canvas.removeEventListener('drop', onDrop);
      canvas.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('dragend', onGlobalDragEnd);
      scene.hideAssetGhost();
    };
  }, [scene, readOnly, onAddEntityFromAsset]);

  const prefabKeys = prefabs ? Object.keys(prefabs) : [];

  return (
    <div className="relative w-full h-full bg-slate-950">
      <div
        ref={containerRef}
        className="absolute inset-0"
      />
      <div className="absolute top-2 right-2 flex items-center gap-1.5 text-xs text-slate-400 select-none">
        {coordReadout && (
          <span className="px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-800 font-mono text-emerald-300">
            cursor x:{coordReadout.x.toFixed(1)} y:{coordReadout.y.toFixed(1)}
          </span>
        )}
        <span className="px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-800 font-mono">
          <Eye size={10} className="inline mr-1" />
          x:{(scene.camera.position.x).toFixed(1)} y:{(scene.camera.position.y).toFixed(1)} z:{('zoom' in scene.camera ? scene.camera.zoom : 1).toFixed(2)}
        </span>
      </div>
      <div className="absolute bottom-2 left-2 text-[10px] text-slate-500 select-none">
        <Hand size={10} className="inline mr-1" />
        shift+drag to pan · wheel to zoom · click to select · right-click for menu
      </div>
      {menu && (
        <ViewportMenu
          x={menu.x}
          y={menu.y}
          worldX={menu.world?.x ?? null}
          worldY={menu.world?.y ?? null}
          prefabKeys={prefabKeys}
          onAddEntityHere={() => {
            if (menu.world && onAddEntityAt) onAddEntityAt(menu.world.x, menu.world.y);
            setMenu(null);
          }}
          onSpawnPrefab={(key) => {
            if (menu.world && onSpawnPrefab) onSpawnPrefab(key, menu.world.x, menu.world.y);
            setMenu(null);
          }}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

function ViewportMenu({
  x, y, worldX, worldY, prefabKeys, onAddEntityHere, onSpawnPrefab, onClose,
}: {
  x: number; y: number;
  worldX: number | null; worldY: number | null;
  prefabKeys: string[];
  onAddEntityHere: () => void;
  onSpawnPrefab: (prefabKey: string) => void;
  onClose: () => void;
}) {
  const canPlace = worldX !== null && worldY !== null;
  const entries: ContextMenuEntry[] = [
    {
      type: 'item',
      label: canPlace
        ? `Add entity here (${worldX!.toFixed(1)}, ${worldY!.toFixed(1)})`
        : 'Add entity here',
      sfSymbol: 'plus',
      disabled: !canPlace,
      onSelect: onAddEntityHere,
    },
  ];
  if (prefabKeys.length > 0) {
    entries.push({
      type: 'submenu',
      label: 'Add prefab instance',
      sfSymbol: 'puzzlepiece',
      entries: prefabKeys.map((key) => ({
        type: 'item',
        label: key,
        sfSymbol: 'puzzlepiece',
        disabled: !canPlace,
        onSelect: () => onSpawnPrefab(key),
      })),
    });
  }
  return <ContextMenu x={x} y={y} entries={entries} onClose={onClose} />;
}
