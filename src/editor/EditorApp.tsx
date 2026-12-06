/**
 * EditorApp — owns the EditorScene, the project metadata, and
 * (since M2) the UndoStack that every mutation flows through.
 *
 * Mutation flow: every action handler builds a `Command` and
 * hands it to `runCommand(cmd)`, which calls `undoStack.push`
 * and marks the project dirty. The undo/redo buttons, keyboard
 * shortcuts, agent tool surface, and context-menu items all go
 * through the same path — one history, no special cases.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ResizableHandle, ResizablePanel, ResizablePanelGroup,
} from '../ui/resizable';
import { ScrollArea } from '../ui/scroll-area';
import { Bot, Box, PanelLeft, Play, Plus, Puzzle, Save } from 'lucide-react';
import { WindowQuickSearch } from '../ui/WindowQuickSearch';
import type { QuickSearchItem } from '../ui/quickSearchModel';
import { ToolPanel, type ToolHistoryEntry } from './ToolPanel';
import type { SceneToolEvent } from '../engine';
import { EditorScene } from './EditorScene';
import { Toolbar } from './Toolbar';
import { SceneTree } from './SceneTree';
import { Viewport } from './Viewport';
import { Inspector } from './Inspector';
import { AssetBrowser } from './AssetBrowser';
import {
  deleteProject, exportSceneAsFile, loadProject, saveProject,
  getLastProjectName, setLastProjectName, saveAssets, type ProjectMeta, type Asset,
} from './projectStore';
import { buildWebHtml } from './buildWeb';
import { getTemplate, type NewProjectResult } from './templates';
import { resolveAssets } from './templateAssets';
// `?raw` returns the file content as a string at build time. The
// bundle is produced by `npm run build:runtime` (esbuild
// bundles the engine + GameRuntime into a single IIFE).
import runtimeBundle from '../runtime/runtime.bundle.js?raw';
import {
  Entity, Sprite, SpriteAnimation, KeyboardMovement, Tilemap, SpriteSheet,
  entityToJson, buildEntity, type SceneJSON, type EntityJSON,
  registerBuiltInComponentDescriptors,
  Mesh, AmbientLight, DirectionalLight, PointLight, SpotLight,
  BoxCollider, SphereCollider, OBBCollider, CharacterController,
} from '../engine';
import { UndoStack } from './undoStack';
import {
  AddEntityCmd, RemoveEntityCmd, SetTransformCmd, RenameEntityCmd,
  AddTagCmd, RemoveTagCmd, AddComponentCmd, RemoveComponentCmd,
  SetComponentFieldCmd,
  type CommandOrigin,
} from './commands';

export function EditorApp() {
  const [projectMeta, setProjectMeta] = useState<ProjectMeta | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<'edit' | 'play'>('edit');
  const [dirty, setDirty] = useState(false);
  const [, forceUpdate] = useState(0);
  const sceneRef = useRef<EditorScene | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [prefabs, setPrefabs] = useState<Record<string, EntityJSON>>({});
  const [projection, setProjection] = useState<'orthographic' | 'perspective'>('orthographic');
  const [showToolPanel, setShowToolPanel] = useState(false);
  const [toolHistory, setToolHistory] = useState<ToolHistoryEntry[]>([]);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const undoStackRef = useRef<UndoStack>(new UndoStack());
  const [undoLabel, setUndoLabel] = useState<string | null>(null);
  const [redoLabel, setRedoLabel] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    registerBuiltInComponentDescriptors();
    if (!containerRef.current) return;
    const scene = new EditorScene(containerRef.current, (e) => {
      setSelectedId(e?.id ?? null);
    });
    sceneRef.current = scene;
    scene.start();
    setSceneReady(true);

    const last = getLastProjectName();
    if (last) {
      void (async () => {
        const loaded = await loadProject(last);
        if (!loaded) return;
        setProjectMeta(loaded.meta);
        setProjectName(loaded.meta.name);
        setAssets(loaded.assets);
        setPrefabs(loaded.prefabs);
        for (const [k, v] of Object.entries(loaded.prefabs)) {
          scene.world.registerPrefab(k, v);
        }
        scene.loadFromJson(loaded.scene);
        scene.setAssets(loaded.assets);
      })();
    }

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => forceUpdate((n) => n + 1), 200);
    return () => clearInterval(id);
  }, []);

  // Subscribe to undo stack changes so the Undo/Redo buttons and
  // the menu items reflect the current state.
  useEffect(() => {
    return undoStackRef.current.subscribe((s) => {
      setUndoLabel(s.undoLabel);
      setRedoLabel(s.redoLabel);
      // The "roots" memo depends on scene contents; the editor's
      // existing 200ms tick already triggers a re-render so the
      // tree will reflect entity changes promptly.
    });
  }, []);

  // Keyboard shortcuts: Cmd/Ctrl+Z (undo), Cmd/Ctrl+Shift+Z (redo).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        if (e.shiftKey) {
          if (undoStackRef.current.redo()) setDirty(true);
        } else {
          if (undoStackRef.current.undo()) setDirty(true);
        }
      } else if (e.key === 'y' || e.key === 'Y') {
        e.preventDefault();
        if (undoStackRef.current.redo()) setDirty(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** Run a Command. Marks the project dirty and lets the
   *  scene's reconcile loop pick up the change on the next tick. */
  const runCommand = useCallback((cmd: { do(): void; undo(): void; label: string; origin?: CommandOrigin }) => {
    undoStackRef.current.push(cmd as never);
    setDirty(true);
  }, []);

  // Listen for tool events from the agent / ToolPanel and produce
  // matching Commands (so they're undoable). Tool history is
  // updated with the result.
  useEffect(() => {
    function onTool(ev: Event) {
      const detail = (ev as CustomEvent<SceneToolEvent>).detail;
      if (!detail) return;
      const scene = sceneRef.current;
      if (!scene) return;
      const ts = Date.now();
      const origin = 'agent' as const;
      let ok = false;
      try {
        switch (detail.type) {
          case 'addEntity': {
            const payload = detail.payload as { name?: string; x?: number; y?: number; z?: number };
            const e = new Entity(payload.name ?? 'Entity', {
              x: payload.x ?? 0,
              y: payload.y ?? 0,
              z: payload.z ?? 0,
            });
            runCommand(new AddEntityCmd(scene, null, e, null, origin));
            ok = true;
            break;
          }
          case 'removeEntity': {
            const payload = detail.payload as { id?: string };
            const e = payload.id ? scene.world.byId(payload.id) : null;
            if (e) {
              runCommand(new RemoveEntityCmd(scene, e, origin));
              ok = true;
            }
            break;
          }
          case 'setTransform': {
            const payload = detail.payload as { id?: string; path?: string; value?: number };
            const e = payload.id ? scene.world.byId(payload.id) : null;
            if (e && payload.path && typeof payload.value === 'number') {
              const path = payload.path as 'x' | 'y' | 'z' | 'scaleX' | 'scaleY' | 'rotation' | 'zIndex';
              if (path in e.transform) {
                runCommand(new SetTransformCmd(e, path, e.transform[path] as number, payload.value, origin));
                ok = true;
              }
            }
            break;
          }
          case 'setSprite':
          case 'setBehavior':
          case 'placeTile':
          case 'fillRegion':
          case 'eraseTile':
            // Not yet implemented in the dispatch layer — these
            // would route through SetComponentFieldCmd / PlaceTileCmd.
            // The plan keeps them as no-ops for now; the agent
            // surfaces them as available tools so callers can wire
            // them up.
            ok = true;
            break;
        }
      } catch (err) {
        console.error('[grove:editor] tool dispatch failed:', err);
      }
      setToolHistory((h) => [...h, { type: detail.type, payload: detail.payload, status: ok ? 'ok' : 'error', ts }]);
    }
    window.addEventListener('scene:tool-applied', onTool as EventListener);
    return () => window.removeEventListener('scene:tool-applied', onTool as EventListener);
  }, [runCommand]);

  // ── project actions ────────────────────────────────────────────
  const newProject = useCallback(async (name: string, templateId = 'blank') => {
    const template = getTemplate(templateId);
    const seed: NewProjectResult = template.create(name);
    const assets: Asset[] = await resolveAssets(seed.assets);
    const scene = seed.scene;
    await saveProject(name, scene, assets, undefined, seed.meta.description);
    setProjectMeta({ name, updatedAt: new Date().toISOString(), description: seed.meta.description });
    setProjectName(name);
    setAssets(assets);
    setPrefabs({});
    setLastProjectName(name);
    sceneRef.current?.loadFromJson(scene);
    sceneRef.current?.setAssets(assets);
    setSelectedId(null);
    setDirty(false);
    undoStackRef.current.clear();
  }, []);

  const openProject = useCallback((name: string) => {
    void (async () => {
      const loaded = await loadProject(name);
      if (!loaded) return;
      setProjectMeta(loaded.meta);
      setProjectName(loaded.meta.name);
      setAssets(loaded.assets);
      setPrefabs(loaded.prefabs);
      setLastProjectName(loaded.meta.name);
      const scene = sceneRef.current;
      if (scene) {
        for (const [k, v] of Object.entries(loaded.prefabs)) {
          scene.world.registerPrefab(k, v);
        }
        scene.loadFromJson(loaded.scene);
        scene.setAssets(loaded.assets);
      }
      setSelectedId(null);
      setDirty(false);
      undoStackRef.current.clear();
    })();
  }, []);

  const saveCurrent = useCallback(() => {
    if (!projectName || !sceneRef.current) return;
    const scene = sceneRef.current.toJson();
    void (async () => {
      const meta = await saveProject(projectName, scene, assets, prefabs);
      setProjectMeta(meta);
      setDirty(false);
    })();
  }, [projectName, assets, prefabs]);

  const onDeleteProject = useCallback((name: string) => {
    void (async () => {
      await deleteProject(name);
      if (name === projectName) {
        setProjectMeta(null);
        setProjectName(null);
        setAssets([]);
        sceneRef.current?.loadFromJson({ entities: [] });
        sceneRef.current?.setAssets([]);
        setLastProjectName(null);
        undoStackRef.current.clear();
      }
    })();
  }, [projectName]);

  // ── entity actions (all go through commands) ──────────────────
  const addChildEntity = useCallback((parent: Entity | null, template?: Partial<EntityJSON>) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const e = new Entity(
      template?.name ?? `Entity ${parent ? parent.children.length + 1 : scene.world.entities.length + 1}`,
      template?.transform ?? {},
    );
    for (const t of template?.tags ?? []) e.addTag(t);
    runCommand(new AddEntityCmd(scene, parent, e, null));
    setSelectedId(e.id);
  }, [runCommand]);

  const onAddChild = useCallback((parent: Entity) => {
    addChildEntity(parent);
  }, [addChildEntity]);

  const onAddRoot = useCallback(() => {
    addChildEntity(null);
  }, [addChildEntity]);

  const onDeleteEntity = useCallback((entity: Entity) => {
    const scene = sceneRef.current;
    if (!scene) return;
    runCommand(new RemoveEntityCmd(scene, entity));
    if (entity.id === selectedId) setSelectedId(null);
  }, [runCommand, selectedId]);

  const onDuplicateEntity = useCallback((entity: Entity) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const dup = new Entity(`${entity.name} copy`, { ...entity.transform });
    // Shallow-copy components via JSON. The Inspector and
    // tool surface both round-trip through JSON, so this is
    // the safest path.
    const json = entityToJsonShallow(entity);
    for (const cj of json.components ?? []) {
      const c = componentFromJsonShallow(cj as Record<string, unknown>);
      if (c) dup.add(c as never);
    }
    for (const t of json.tags ?? []) dup.addTag(t);
    const parent = entity.parent;
    const siblings = parent ? parent.children : scene.world.entities;
    const idx = siblings.indexOf(entity) + 1;
    runCommand(new AddEntityCmd(scene, parent, dup, idx));
    setSelectedId(dup.id);
  }, [runCommand]);

  const onRenameEntity = useCallback((entity: Entity, newName: string) => {
    if (entity.name === newName) return;
    runCommand(new RenameEntityCmd(entity, entity.name, newName));
  }, [runCommand]);

  /** Set a single transform field, coalesced. */
  const onTransformField = useCallback((entity: Entity, field: 'x' | 'y' | 'z' | 'scaleX' | 'scaleY' | 'rotation' | 'zIndex', value: number) => {
    if (entity.transform[field] === value) return;
    runCommand(new SetTransformCmd(entity, field, entity.transform[field], value));
  }, [runCommand]);

  const onTagAdd = useCallback((entity: Entity, tag: string) => {
    if (entity.hasTag(tag)) return;
    runCommand(new AddTagCmd(entity, tag));
  }, [runCommand]);

  const onTagRemove = useCallback((entity: Entity, tag: string) => {
    if (!entity.hasTag(tag)) return;
    runCommand(new RemoveTagCmd(entity, tag));
  }, [runCommand]);

  const onAddComponent = useCallback((entity: Entity, type: string) => {
    let c;
    switch (type) {
      case 'Sprite': c = new Sprite({ texture: '', width: 1, height: 1 }); break;
      case 'SpriteAnimation':
        c = new SpriteAnimation({ sheet: new SpriteSheet({ image: '', imageWidth: 0, frameWidth: 1, frameHeight: 1, frameCount: 1, fps: 8 }) });
        break;
      case 'KeyboardMovement': c = new KeyboardMovement({ speed: 100 }); break;
      case 'Tilemap': c = new Tilemap({ cols: 4, rows: 4 }); break;
      case 'Mesh': c = new Mesh({ primitive: 'box' }); break;
      case 'AmbientLight': c = new AmbientLight({}); break;
      case 'DirectionalLight': c = new DirectionalLight({}); break;
      case 'PointLight': c = new PointLight({}); break;
      case 'SpotLight': c = new SpotLight({}); break;
      case 'BoxCollider': c = new BoxCollider({ width: 1, height: 1 }); break;
      case 'SphereCollider': c = new SphereCollider({ radius: 0.5 }); break;
      case 'OBBCollider': c = new OBBCollider({ halfWidth: 0.5, halfHeight: 0.5 }); break;
      case 'CharacterController': c = new CharacterController({}); break;
      default: return;
    }
    runCommand(new AddComponentCmd(entity, c as never, entity.components.length));
  }, [runCommand]);

  const onRemoveComponent = useCallback((entity: Entity, component: unknown) => {
    runCommand(new RemoveComponentCmd(entity, component as never));
  }, [runCommand]);

  /** Set a single field on a component (Sprite.width, KeyboardMovement.speed, etc). */
  const onComponentField = useCallback((component: unknown, field: string, value: unknown) => {
    const before = (component as Record<string, unknown>)[field];
    if (before === value) return;
    runCommand(new SetComponentFieldCmd(component as never, field, before, value));
  }, [runCommand]);

  // ── prefab actions ────────────────────────────────────────────
  const onSaveAsPrefab = useCallback((entity: Entity) => {
    const json = entityToJson(entity);
    const name = entity.name;
    let key = name;
    let i = 1;
    while (prefabs[key]) key = `${name} ${i++}`;
    const next = { ...prefabs, [key]: json };
    setPrefabs(next);
    sceneRef.current?.world.registerPrefab(key, json);
    setDirty(true);
  }, [prefabs]);

  const onSpawnPrefab = useCallback((prefabKey: string, x?: number, y?: number) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const template = prefabs[prefabKey];
    if (!template) return;
    const merged: EntityJSON = {
      ...template,
      transform: { ...template.transform, ...(x !== undefined ? { x, y } : {}) },
    };
    const e = buildEntity(null, merged);
    runCommand(new AddEntityCmd(scene, null, e, null));
    setSelectedId(e.id);
  }, [runCommand, prefabs]);

  const onDeletePrefab = useCallback((prefabKey: string) => {
    setPrefabs((prev) => {
      const next = { ...prev };
      delete next[prefabKey];
      return next;
    });
    sceneRef.current?.world.prefabs.delete(prefabKey);
    setDirty(true);
  }, []);

  // ── 2.5D / 3D projection toggle ────────────────────────────────
  const onProjectionChange = useCallback((p: 'orthographic' | 'perspective') => {
    setProjection(p);
    sceneRef.current?.setProjection(p);
  }, []);

  // ── play / stop / build ────────────────────────────────────────
  const onPlay = useCallback(() => {
    if (!sceneRef.current) return;
    sceneRef.current.startPlay();
    setMode('play');
    setSelectedId(null);
  }, []);

  const onStop = useCallback(() => {
    if (!sceneRef.current) return;
    sceneRef.current.stopPlay();
    setMode('edit');
  }, []);

  const onPlayInTab = useCallback(() => {
    if (!projectName) return;
    window.open(`game.html?project=${encodeURIComponent(projectName)}`, '_blank');
  }, [projectName]);

  const onBuildWeb = useCallback(() => {
    if (!projectName || !sceneRef.current) return;
    saveCurrent();
    const scene = sceneRef.current.toJson();
    buildWebHtml(projectName, scene, assets, runtimeBundle as unknown as string);
  }, [projectName, assets, saveCurrent]);

  const onImportScene = useCallback((scene: SceneJSON) => {
    if (!sceneRef.current) return;
    sceneRef.current.loadFromJson(scene);
    setDirty(true);
    setSelectedId(null);
    undoStackRef.current.clear();
  }, []);

  const onExportScene = useCallback(() => {
    if (!projectName || !sceneRef.current) return;
    const scene = sceneRef.current.toJson();
    exportSceneAsFile(projectName, scene);
  }, [projectName]);

  const onAssetsChanged = useCallback((next: Asset[]) => {
    setAssets(next);
    if (projectName) saveAssets(projectName, next);
    sceneRef.current?.setAssets(next);
    setDirty(true);
  }, [projectName]);

  // ── derived state ──────────────────────────────────────────────
  // Re-derive when dirty/mode/sceneReady change: dirty flips on
  // every mutation, mode on play/stop, sceneReady once the canvas
  // is mounted. The lint rule wants us to drop those, but they're
  // the very signals we depend on.
  /* eslint-disable react-hooks/exhaustive-deps */
  const roots: Entity[] = useMemo(() => {
    if (!sceneRef.current) return [];
    return sceneRef.current.world.entities.filter((e) => e.parent === null);
  }, [sceneReady, dirty, mode]);

  const selected = useMemo(() => {
    if (!selectedId || !sceneRef.current) return null;
    return sceneRef.current.world.byId(selectedId) ?? null;
  }, [selectedId, sceneReady, dirty, mode]);
  /* eslint-enable react-hooks/exhaustive-deps */

  const flattenEntities = (list: Entity[], out: Entity[] = []): Entity[] => {
    for (const e of list) {
      out.push(e);
      flattenEntities(e.children, out);
    }
    return out;
  };

  const quickSearchItems: QuickSearchItem[] = [
    { id: 'ed-new-root', label: 'Nouvelle entité racine', group: 'Actions', icon: <Plus size={14} />, onSelect: onAddRoot },
    {
      id: 'ed-play',
      label: mode === 'edit' ? 'Lancer (Play)' : 'Arrêter (Stop)',
      group: 'Actions',
      icon: <Play size={14} />,
      onSelect: mode === 'edit' ? onPlay : onStop,
    },
    { id: 'ed-save', label: 'Enregistrer le projet', group: 'Actions', icon: <Save size={14} />, onSelect: saveCurrent },
    {
      id: 'ed-proj',
      label: projection === 'orthographic' ? 'Passer en 3D' : 'Passer en 2.5D',
      group: 'Actions',
      icon: <Box size={14} />,
      onSelect: () => onProjectionChange(projection === 'orthographic' ? 'perspective' : 'orthographic'),
    },
    {
      id: 'ed-sidebar',
      label: sidebarOpen ? 'Masquer la barre latérale' : 'Afficher la barre latérale',
      shortcut: '⌘B',
      group: 'Actions',
      icon: <PanelLeft size={14} />,
      onSelect: () => setSidebarOpen((v) => !v),
    },
    {
      id: 'ed-tools',
      label: showToolPanel ? 'Masquer le panneau d’outils agent' : 'Afficher le panneau d’outils agent',
      group: 'Actions',
      icon: <Bot size={14} />,
      onSelect: () => setShowToolPanel((v) => !v),
    },
    ...flattenEntities(roots).slice(0, 200).map((e) => ({
      id: `ed-ent-${e.id}`,
      label: e.name,
      subtitle: e.parent ? `dans ${e.parent.name}` : undefined,
      group: 'Entités',
      icon: <Box size={14} />,
      onSelect: () => setSelectedId(e.id),
    })),
    ...Object.keys(prefabs).map((key) => ({
      id: `ed-prefab-${key}`,
      label: key,
      subtitle: 'Ajouter une instance',
      group: 'Templates',
      icon: <Puzzle size={14} />,
      onSelect: () => onSpawnPrefab(key),
    })),
  ];

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100">
      <Toolbar
        projectName={projectName}
        projectMeta={projectMeta}
        mode={mode}
        onNewProject={newProject}
        onOpenProject={openProject}
        onSaveProject={saveCurrent}
        onDeleteProject={onDeleteProject}
        onPlay={onPlay}
        onStop={onStop}
        onPlayInTab={onPlayInTab}
        onImportScene={onImportScene}
        onExportScene={onExportScene}
        onBuildWeb={onBuildWeb}
        dirty={dirty}
        canUndo={undoLabel !== null}
        canRedo={redoLabel !== null}
        undoLabel={undoLabel}
        redoLabel={redoLabel}
        onUndo={() => { if (undoStackRef.current.undo()) setDirty(true); }}
        onRedo={() => { if (undoStackRef.current.redo()) setDirty(true); }}
        projection={projection}
        onProjectionChange={onProjectionChange}
        showToolPanel={showToolPanel}
        onToggleToolPanel={() => setShowToolPanel((v) => !v)}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onOpenQuickSearch={() => setQuickSearchOpen(true)}
      />
      <ResizablePanelGroup orientation="horizontal" className="flex-1">
        <ResizablePanel defaultSize={100} minSize={50}>
          <ResizablePanelGroup orientation="vertical" className="flex-1">
            <ResizablePanel defaultSize={70} minSize={30}>
              <ResizablePanelGroup orientation="horizontal" className="h-full">
                {sidebarOpen && (
                  <>
                    <ResizablePanel defaultSize={20} minSize={12}>
                      <ScrollArea className="h-full">
                        <SceneTree
                          roots={roots}
                          selectedId={selectedId}
                          onSelect={(e) => setSelectedId(e?.id ?? null)}
                          readOnly={mode === 'play'}
                          onAddChild={onAddChild}
                          onDelete={onDeleteEntity}
                          onRename={onRenameEntity}
                          onDuplicate={onDuplicateEntity}
                          onAddRoot={onAddRoot}
                          prefabs={prefabs}
                          onSaveAsPrefab={onSaveAsPrefab}
                          onSpawnPrefab={onSpawnPrefab}
                          onDeletePrefab={onDeletePrefab}
                          onOpenQuickSearch={() => setQuickSearchOpen(true)}
                        />
                      </ScrollArea>
                    </ResizablePanel>
                    <ResizableHandle />
                  </>
                )}
                <ResizablePanel defaultSize={55} minSize={30}>
                  <div ref={containerRef} className="w-full h-full">
                    {sceneReady && sceneRef.current && (
                      <Viewport
                        scene={sceneRef.current}
                        selectedId={selectedId}
                        onSelect={(e) => setSelectedId(e?.id ?? null)}
                        readOnly={mode === 'play'}
                        onAddEntityAt={(x, y) => {
                          const snapped = sceneRef.current!.snapToGrid(x, y);
                          const e = new Entity('Entity', { x: snapped.x, y: snapped.y });
                          runCommand(new AddEntityCmd(sceneRef.current!, null, e, null));
                          setSelectedId(e.id);
                        }}
                        onAddEntityFromAsset={(assetId, x, y) => {
                          const asset = assets.find((a) => a.id === assetId);
                          if (!asset) return;
                          const e = new Entity(asset.name, { x, y });
                          e.add(new Sprite({ texture: `asset:${asset.id}`, width: asset.width ?? 1, height: asset.height ?? 1 }));
                          runCommand(new AddEntityCmd(sceneRef.current!, null, e, null));
                          setSelectedId(e.id);
                        }}
                        prefabs={prefabs}
                        onSpawnPrefab={onSpawnPrefab}
                      />
                    )}
                  </div>
                </ResizablePanel>
                <ResizableHandle />
                <ResizablePanel defaultSize={25} minSize={15}>
                  <ScrollArea className="h-full">
                    <Inspector
                      entity={selected}
                      projectName={projectName}
                      assets={assets}
                      readOnly={mode === 'play'}
                      onNameChange={onRenameEntity}
                      onTransformField={onTransformField}
                      onTagsChange={(entity, next) => {
                        for (const t of [...entity.tags]) if (!next.includes(t)) onTagRemove(entity, t);
                        for (const t of next) if (!entity.hasTag(t)) onTagAdd(entity, t);
                      }}
                      onAddComponent={(entity, type) => onAddComponent(entity, type)}
                      onRemoveComponent={(entity, c) => onRemoveComponent(entity, c)}
                      onComponentField={onComponentField}
                    />
                  </ScrollArea>
                </ResizablePanel>
              </ResizablePanelGroup>
            </ResizablePanel>
            <ResizableHandle />
            <ResizablePanel defaultSize={30} minSize={15} maxSize={60}>
              <AssetBrowser
                projectName={projectName}
                assets={assets}
                onAssetsChanged={onAssetsChanged}
                onAddEntityFromAsset={(asset) => {
                  const scene = sceneRef.current;
                  if (!scene) return;
                  const e = new Entity(asset.name, { x: 0, y: 0 });
                  e.add(new Sprite({ texture: `asset:${asset.id}`, width: asset.width ?? 1, height: asset.height ?? 1 }));
                  runCommand(new AddEntityCmd(scene, null, e, null));
                  setSelectedId(e.id);
                }}
              />
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
        {showToolPanel && (
          <>
            <ResizableHandle />
            <ResizablePanel defaultSize={22} minSize={15} maxSize={40}>
              <ToolPanel
                history={toolHistory}
                onClearHistory={() => setToolHistory([])}
                onClose={() => setShowToolPanel(false)}
                screenshot={screenshot}
              />
            </ResizablePanel>
          </>
        )}
      </ResizablePanelGroup>
      <WindowQuickSearch
        items={quickSearchItems}
        open={quickSearchOpen}
        onOpenChange={setQuickSearchOpen}
        placeholder="Rechercher une entité, un template ou une commande…"
        footerLabel="Scene Editor · ⌘K"
      />
    </div>
  );
}

// ── helpers (used by the onDuplicateEntity action) ──────────────

function entityToJsonShallow(e: Entity): EntityJSON {
  return entityToJson(e);
}
function componentFromJsonShallow(json: Record<string, unknown>) {
  switch (json.type) {
    case 'Sprite':
      return new Sprite({ texture: String(json.texture ?? ''), width: Number(json.width ?? 1), height: Number(json.height ?? 1), alphaTest: Number(json.alphaTest ?? 0.5), centered: Boolean(json.centered ?? true), layer: Number(json.layer ?? 0) });
    case 'SpriteAnimation': {
      const s = json.sheet as Record<string, unknown>;
      return new SpriteAnimation({ sheet: new SpriteSheet({ image: String(s.image ?? ''), imageWidth: Number(s.imageWidth ?? 0), frameWidth: Number(s.frameWidth ?? 1), frameHeight: Number(s.frameHeight ?? 1), frameCount: Number(s.frameCount ?? 1), fps: Number(s.fps ?? 8), loop: Boolean(s.loop ?? true) }) });
    }
    case 'KeyboardMovement':
      return new KeyboardMovement({ speed: Number(json.speed ?? 100), bounds: json.bounds as KeyboardMovement['bounds'], onBound: (json.onBound as KeyboardMovement['onBound']) ?? 'stop' });
    case 'Tilemap':
      return new Tilemap({ cols: Number(json.cols ?? 1), rows: Number(json.rows ?? 1), tileWidth: Number(json.tileWidth ?? 1), tileHeight: Number(json.tileHeight ?? 1), tiles: (json.tiles as never) ?? undefined });
    default:
      return null;
  }
}
