import React, { useEffect, useRef, useState } from 'react';
import {
  FolderOpen, Save, Play, Square, FilePlus2, Download, Upload,
  ExternalLink, Package, Undo2, Redo2, Box, Globe, Bot, PanelLeft, Search,
} from 'lucide-react';
import { Button } from '@grove/ui';
import { Input } from '@grove/ui';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from '../ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import type { EditorMode } from './EditorScene';
import type { ProjectMeta } from './projectStore';
import {
  listProjects, defaultProject, getLastProjectName, setLastProjectName,
  importSceneFromFile,
} from './projectStore';
import type { SceneJSON } from '../engine';
import { TEMPLATES } from './templates';

interface ToolbarProps {
  projectName: string | null;
  projectMeta: ProjectMeta | null;
  mode: EditorMode;
  /** Create a new project. `templateId` defaults to "blank" if omitted. */
  onNewProject: (name: string, templateId?: string) => void;
  onOpenProject: (name: string) => void;
  onSaveProject: () => void;
  onDeleteProject: (name: string) => void;
  onPlay: () => void;
  onStop: () => void;
  onPlayInTab: () => void;
  onImportScene: (scene: SceneJSON) => void;
  onExportScene: () => void;
  onBuildWeb: () => void;
  /** True when the current project has unsaved changes. */
  dirty: boolean;
  /** Undo/redo are wired to a UndoStack owned by EditorApp. */
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  onUndo: () => void;
  onRedo: () => void;
  /** 2.5D / 3D projection toggle (Phase 2.2). */
  projection?: 'orthographic' | 'perspective';
  onProjectionChange?: (p: 'orthographic' | 'perspective') => void;
  /** Phase 3: agent tool panel. */
  showToolPanel?: boolean;
  onToggleToolPanel?: () => void;
  /** Scene sidebar visibility toggle (⌘B). */
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onOpenQuickSearch?: () => void;
}

export function Toolbar({
  projectName, projectMeta, mode,
  onNewProject, onOpenProject, onSaveProject, onDeleteProject,
  onPlay, onStop, onPlayInTab, onImportScene, onExportScene, onBuildWeb, dirty,
  canUndo, canRedo, undoLabel, redoLabel, onUndo, onRedo,
  projection, onProjectionChange,
  showToolPanel, onToggleToolPanel,
  sidebarOpen, onToggleSidebar, onOpenQuickSearch,
}: ToolbarProps) {
  const [newName, setNewName] = useState('');
  const [newTemplateId, setNewTemplateId] = useState<string>('platformer');
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [openDialogOpen, setOpenDialogOpen] = useState(false);
  const [allProjects, setAllProjects] = useState<ProjectMeta[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void listProjects().then(setAllProjects);
  }, [openDialogOpen]);

  const selectedTemplate = TEMPLATES.find((t) => t.id === newTemplateId) ?? TEMPLATES[0];

  return (
    <div className="h-12 px-3 flex items-center gap-2 border-b border-slate-800 bg-slate-950 text-slate-100 select-none">
      {onToggleSidebar && (
        <Button
          size="icon"
          variant="ghost"
          className={sidebarOpen ? 'h-7 w-7 text-slate-100' : 'h-7 w-7 text-slate-400 hover:text-white'}
          onClick={onToggleSidebar}
          title={sidebarOpen ? 'Masquer la barre latérale (⌘B)' : 'Afficher la barre latérale (⌘B)'}
          aria-label={sidebarOpen ? 'Masquer la barre latérale' : 'Afficher la barre latérale'}
        >
          <PanelLeft size={14} />
        </Button>
      )}
      <span className="font-bold text-sm tracking-wide text-purple-300 mr-2">
        Grove Engine
      </span>
      {onOpenQuickSearch && (
        <Button
          size="sm"
          variant="ghost"
          className="text-slate-400 hover:text-white"
          onClick={onOpenQuickSearch}
          title="Recherche rapide (⌘K)"
        >
          <Search size={13} className="mr-1" />
          <span className="font-mono text-[10px]">⌘K</span>
        </Button>
      )}

      {/* New */}
      <Dialog open={newDialogOpen} onOpenChange={setNewDialogOpen}>
        <DialogTrigger asChild>
          <Button size="sm" variant="ghost" className="text-slate-200 hover:text-white">
            <FilePlus2 size={14} className="mr-1" />
            New
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>Pick a template, then name your project.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setNewTemplateId(t.id)}
                className={[
                  'text-left rounded-md border p-3 transition-colors',
                  newTemplateId === t.id
                    ? 'border-purple-500 bg-purple-900/30'
                    : 'border-slate-800 bg-slate-900/40 hover:border-slate-600',
                ].join(' ')}
              >
                <div className="text-2xl mb-1">{t.emoji}</div>
                <div className="font-medium text-sm">{t.label}</div>
                <div className="text-[10px] text-slate-400 leading-snug mt-0.5">
                  {t.description}
                </div>
              </button>
            ))}
          </div>
          <Input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={selectedTemplate.id === 'blank' ? 'my-game' : `${selectedTemplate.id}-prototype`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newName.trim()) {
                onNewProject(newName.trim(), newTemplateId);
                setNewName('');
                setNewDialogOpen(false);
              }
            }}
          />
          <DialogFooter>
            <Button
              onClick={() => {
                if (newName.trim()) {
                  onNewProject(newName.trim(), newTemplateId);
                  setNewName('');
                  setNewDialogOpen(false);
                }
              }}
              disabled={!newName.trim()}
            >
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Open */}
      <Dialog open={openDialogOpen} onOpenChange={setOpenDialogOpen}>
        <DialogTrigger asChild>
          <Button size="sm" variant="ghost" className="text-slate-200 hover:text-white">
            <FolderOpen size={14} className="mr-1" />
            Open
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Open project</DialogTitle>
            <DialogDescription>
              {allProjects.length === 0
                ? 'No projects yet. Create one with the New button.'
                : 'Pick a project to load.'}
            </DialogDescription>
          </DialogHeader>
          {allProjects.length > 0 && (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-800 rounded-md border border-slate-800">
              {allProjects.map((p) => (
                <div
                  key={p.name}
                  className="flex items-center justify-between px-3 py-2 hover:bg-slate-900 cursor-pointer"
                  onClick={() => {
                    onOpenProject(p.name);
                    setOpenDialogOpen(false);
                  }}
                >
                  <div>
                    <div className="font-medium text-sm">{p.name}</div>
                    <div className="text-xs text-slate-500">
                      {new Date(p.updatedAt).toLocaleString()}
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Delete project "${p.name}"?`)) {
                        onDeleteProject(p.name);
                      }
                    }}
                    className="text-slate-500 hover:text-red-400"
                    title="Delete"
                  >
                    ×
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Save */}
      <Button
        size="sm"
        variant="ghost"
        className="text-slate-200 hover:text-white"
        onClick={onSaveProject}
        disabled={!projectName}
      >
        <Save size={14} className="mr-1" />
        Save
        {dirty && <span className="ml-1 text-amber-400">●</span>}
      </Button>

      {/* Export / Import scene / Build */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost" className="text-slate-200 hover:text-white">
            <Download size={14} className="mr-1" />
            File
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem
            disabled={!projectName}
            onClick={onExportScene}
          >
            <Download size={12} className="mr-2" /> Export scene as JSON
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
            <Upload size={12} className="mr-2" /> Import scene from JSON
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!projectName}
            onClick={onBuildWeb}
          >
            <Package size={12} className="mr-2" /> Build → Web (self-contained HTML)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            const scene = await importSceneFromFile(f);
            onImportScene(scene);
          } catch (err) {
            alert(`Failed to import: ${err}`);
          }
          e.target.value = '';
        }}
      />

      <div className="w-px h-6 bg-slate-800 mx-1" />

      {/* Undo / Redo */}
      <Button
        size="sm"
        variant="ghost"
        className="text-slate-200 hover:text-white"
        onClick={onUndo}
        disabled={!canUndo}
        title={undoLabel ? `Undo ${undoLabel}` : 'Nothing to undo'}
      >
        <Undo2 size={14} className="mr-1" />
        Undo
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="text-slate-200 hover:text-white"
        onClick={onRedo}
        disabled={!canRedo}
        title={redoLabel ? `Redo ${redoLabel}` : 'Nothing to redo'}
      >
        <Redo2 size={14} className="mr-1" />
        Redo
      </Button>

      <div className="w-px h-6 bg-slate-800 mx-1" />

      {/* 2.5D / 3D projection toggle */}
      {projection && onProjectionChange && (
        <div className="flex items-center rounded border border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => onProjectionChange('orthographic')}
            className={[
              'px-2 py-1 text-xs flex items-center gap-1',
              projection === 'orthographic'
                ? 'bg-purple-600/30 text-purple-200'
                : 'text-slate-400 hover:text-slate-200',
            ].join(' ')}
            title="2.5D (orthographic)"
          >
            <Box size={11} /> 2.5D
          </button>
          <button
            type="button"
            onClick={() => onProjectionChange('perspective')}
            className={[
              'px-2 py-1 text-xs flex items-center gap-1',
              projection === 'perspective'
                ? 'bg-purple-600/30 text-purple-200'
                : 'text-slate-400 hover:text-slate-200',
            ].join(' ')}
            title="3D (perspective)"
          >
            <Globe size={11} /> 3D
          </button>
        </div>
      )}

      {/* Agent tool panel toggle */}
      {onToggleToolPanel && (
        <Button
          size="sm"
          variant="ghost"
          className={[
            'text-slate-300',
            showToolPanel ? 'text-purple-300' : 'hover:text-white',
          ].join(' ')}
          onClick={onToggleToolPanel}
          title="Toggle agent tool panel"
        >
          <Bot size={14} className="mr-1" />
          Tools
        </Button>
      )}

      <div className="w-px h-6 bg-slate-800 mx-1" />

      {/* Play / Stop */}
      {mode === 'edit' ? (
        <>
          <Button
            size="sm"
            variant="ghost"
            className="text-emerald-300 hover:text-emerald-200"
            onClick={onPlay}
            disabled={!projectName}
          >
            <Play size={14} className="mr-1" />
            Play
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-slate-300 hover:text-white"
            onClick={onPlayInTab}
            disabled={!projectName}
            title="Open the game in a new tab"
          >
            <ExternalLink size={14} className="mr-1" />
            Play in tab
          </Button>
        </>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          className="text-amber-300 hover:text-amber-200"
          onClick={onStop}
        >
          <Square size={14} className="mr-1" />
          Stop
        </Button>
      )}

      <div className="flex-1" />

      {/* Project name (read-only indicator) */}
      {projectName && (
        <div className="text-xs text-slate-400 font-mono">
          {projectName}
          {projectMeta && (
            <span className="ml-2 text-slate-600">
              · saved {new Date(projectMeta.updatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// Re-export for convenience
export { getLastProjectName, setLastProjectName, defaultProject };
