import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2, Tag, Puzzle, Bot, FileCode2 } from 'lucide-react';
import type { Entity, EntityJSON } from '../engine';
import { Button } from '@grove/ui';
import { Input } from '@grove/ui';
import { SidebarSearchInput } from '../ui/SidebarSearchInput';
import { ContextMenu } from '@grove/ui';

function OriginBadge({ origin }: { origin: 'human' | 'agent' | 'template' }) {
  if (origin === 'human') return null;
  const isAgent = origin === 'agent';
  const Icon = isAgent ? Bot : FileCode2;
  return (
    <span
      className={[
        'inline-flex items-center gap-0.5 px-1 rounded text-[9px] font-mono',
        isAgent ? 'bg-amber-900/40 text-amber-300' : 'bg-emerald-900/40 text-emerald-300',
      ].join(' ')}
      title={isAgent ? 'Last edited by agent' : 'Last edited by template'}
    >
      <Icon size={8} />
      {origin}
    </span>
  );
}

interface SceneTreeProps {
  roots: Entity[];
  selectedId: string | null;
  onSelect: (entity: Entity | null) => void;
  readOnly?: boolean;
  onAddChild: (parent: Entity) => void;
  onAddRoot: () => void;
  onDelete: (entity: Entity) => void;
  onRename: (entity: Entity, newName: string) => void;
  onDuplicate: (entity: Entity) => void;
  prefabs: Record<string, EntityJSON>;
  onSaveAsPrefab: (entity: Entity) => void;
  onSpawnPrefab: (prefabKey: string) => void;
  onDeletePrefab: (prefabKey: string) => void;
  onOpenQuickSearch?: () => void;
}

type Tab = 'scene' | 'templates';

export function SceneTree({
  roots, selectedId, onSelect, readOnly,
  onAddChild, onAddRoot, onDelete, onRename, onDuplicate,
  prefabs, onSaveAsPrefab, onSpawnPrefab, onDeletePrefab,
  onOpenQuickSearch,
}: SceneTreeProps) {
  const [tab, setTab] = useState<Tab>('scene');
  const [filterQuery, setFilterQuery] = useState('');
  const q = filterQuery.trim().toLowerCase();
  const allPrefabKeys = Object.keys(prefabs);
  const prefabKeys = q ? allPrefabKeys.filter((k) => k.toLowerCase().includes(q)) : allPrefabKeys;
  const matches = (e: Entity): boolean =>
    e.name.toLowerCase().includes(q) || e.children.some(matches);
  const visibleRoots = q ? roots.filter(matches) : roots;

  return (
    <div className="h-full overflow-y-auto p-2 text-sm select-none">
      <div className="mb-2">
        <SidebarSearchInput
          value={filterQuery}
          onChange={setFilterQuery}
          placeholder="Filtrer scène & templates…"
          ariaLabel="Filtrer la scène et les templates"
          onOpenQuickSearch={onOpenQuickSearch}
        />
      </div>
      <div className="flex items-center gap-1 mb-1.5">
        <button
          type="button"
          className={[
            'text-[10px] uppercase tracking-widest font-semibold px-2 py-0.5 rounded',
            tab === 'scene'
              ? 'bg-purple-600/30 text-purple-200'
              : 'text-slate-500 hover:text-slate-300',
          ].join(' ')}
          onClick={() => setTab('scene')}
        >
          Scene ({roots.length})
        </button>
        <button
          type="button"
          className={[
            'text-[10px] uppercase tracking-widest font-semibold px-2 py-0.5 rounded flex items-center gap-1',
            tab === 'templates'
              ? 'bg-purple-600/30 text-purple-200'
              : 'text-slate-500 hover:text-slate-300',
          ].join(' ')}
          onClick={() => setTab('templates')}
        >
          <Puzzle size={10} />
          Templates ({allPrefabKeys.length})
        </button>
        {tab === 'scene' && !readOnly && (
          <Button
            size="icon"
            variant="ghost"
            className="h-5 w-5 text-slate-500 hover:text-purple-300 ml-auto"
            onClick={onAddRoot}
            title="Add root entity"
          >
            <Plus size={11} />
          </Button>
        )}
      </div>

      {tab === 'scene' ? (
        <>
          {visibleRoots.length === 0 && (
            <div className="text-slate-500 text-xs px-2 py-1 italic">
              {q ? 'Aucune entité correspondante.' : 'No entities. Right-click in the viewport to add one.'}
            </div>
          )}
          {visibleRoots.map((e) => (
            <TreeNode
              key={e.id}
              entity={e}
              depth={0}
              selectedId={selectedId}
              onSelect={onSelect}
              readOnly={readOnly}
              onAddChild={onAddChild}
              onDelete={onDelete}
              onRename={onRename}
              onDuplicate={onDuplicate}
              onSaveAsPrefab={onSaveAsPrefab}
            />
          ))}
        </>
      ) : (
        <div className="space-y-0.5">
          {prefabKeys.length === 0 && (
            <div className="text-slate-500 text-xs px-2 py-1 italic">
              No prefabs yet. Right-click an entity and choose "Save as prefab".
            </div>
          )}
          {prefabKeys.map((key) => (
            <div
              key={key}
              className="flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 hover:bg-slate-800 group"
            >
              <Puzzle size={11} className="text-slate-500 shrink-0" />
              <span className="truncate flex-1">{key}</span>
              {!readOnly && (
                <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-5 w-5 text-slate-500 hover:text-purple-300"
                    onClick={() => onSpawnPrefab(key)}
                    title="Add instance to scene"
                  >
                    <Plus size={11} />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-5 w-5 text-slate-500 hover:text-red-400"
                    onClick={() => onDeletePrefab(key)}
                    title="Delete prefab"
                  >
                    <Trash2 size={11} />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface TreeNodeProps {
  entity: Entity;
  depth: number;
  selectedId: string | null;
  onSelect: (entity: Entity | null) => void;
  readOnly?: boolean;
  onAddChild: (parent: Entity) => void;
  onDelete: (entity: Entity) => void;
  onRename: (entity: Entity, newName: string) => void;
  onDuplicate: (entity: Entity) => void;
  onSaveAsPrefab: (entity: Entity) => void;
}

function TreeNode({
  entity, depth, selectedId, onSelect, readOnly,
  onAddChild, onDelete, onRename, onDuplicate, onSaveAsPrefab,
}: TreeNodeProps) {
  const [expanded, setExpanded] = useState(true);
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const hasChildren = entity.children.length > 0;
  const isSelected = selectedId === entity.id;

  return (
    <div>
      <div
        className={[
          'flex items-center gap-1 px-1 py-0.5 rounded group cursor-pointer',
          isSelected ? 'bg-purple-600/30 text-white' : 'text-slate-300 hover:bg-slate-800',
        ].join(' ')}
        style={{ paddingLeft: depth * 12 + 4 }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(entity);
        }}
        onDoubleClick={() => !readOnly && setEditing(true)}
        onContextMenu={(e) => {
          if (readOnly) return;
          e.preventDefault();
          e.stopPropagation();
          onSelect(entity);
          setMenu({ x: e.clientX, y: e.clientY });
        }}
      >
        <button
          className="w-4 h-4 flex items-center justify-center text-slate-500 hover:text-slate-200"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
        >
          {hasChildren ? (
            expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />
          ) : (
            <span className="block w-1.5 h-1.5 rounded-full bg-slate-700" />
          )}
        </button>
        {editing ? (
          <Input
            autoFocus
            value={entity.name}
            onChange={(e) => onRename(entity, e.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setEditing(false);
              if (e.key === 'Escape') setEditing(false);
            }}
            className="h-6 text-xs"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="truncate flex-1 text-xs">{entity.name}</span>
        )}
        <OriginBadge origin={entity.lastModifiedBy} />
        {entity.tags.size > 0 && (
          <Tag size={10} className="text-slate-500 shrink-0" />
        )}
        {!readOnly && (
          <div className="opacity-0 group-hover:opacity-100 flex items-center shrink-0">
            <Button
              size="icon"
              variant="ghost"
              className="h-5 w-5 text-slate-500 hover:text-purple-300"
              onClick={(e) => { e.stopPropagation(); onAddChild(entity); }}
              title="Add child"
            >
              <Plus size={11} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-5 w-5 text-slate-500 hover:text-red-400"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(entity);
              }}
              title="Delete"
            >
              <Trash2 size={11} />
            </Button>
          </div>
        )}
      </div>
      {menu && (
        <EntityMenu
          x={menu.x}
          y={menu.y}
          entity={entity}
          onAddChild={() => { onAddChild(entity); setMenu(null); }}
          onDuplicate={() => { onDuplicate(entity); setMenu(null); }}
          onSaveAsPrefab={() => { onSaveAsPrefab(entity); setMenu(null); }}
          onDelete={() => { onDelete(entity); setMenu(null); }}
          onClose={() => setMenu(null)}
        />
      )}
      {expanded && hasChildren && (
        <div>
          {entity.children.map((c) => (
            <TreeNode
              key={c.id}
              entity={c}
              depth={depth + 1}
              selectedId={selectedId}
              onSelect={onSelect}
              readOnly={readOnly}
              onAddChild={onAddChild}
              onDelete={onDelete}
              onRename={onRename}
              onDuplicate={onDuplicate}
              onSaveAsPrefab={onSaveAsPrefab}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Right-click context menu for an entity tree node. */
function EntityMenu({
  x, y, entity, onAddChild, onDuplicate, onSaveAsPrefab, onDelete, onClose,
}: {
  x: number; y: number;
  entity: Entity;
  onAddChild: () => void;
  onDuplicate: () => void;
  onSaveAsPrefab: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <ContextMenu
      x={x}
      y={y}
      onClose={onClose}
      entries={[
        { type: 'item', label: 'Add child', sfSymbol: 'plus', onSelect: onAddChild },
        { type: 'item', label: 'Duplicate', sfSymbol: 'plus.square.on.square', shortcut: '⌘D', onSelect: onDuplicate },
        { type: 'separator' },
        { type: 'item', label: 'Save as prefab', sfSymbol: 'puzzlepiece', onSelect: onSaveAsPrefab },
        {
          type: 'item',
          label: 'Copy id',
          sfSymbol: 'doc.on.doc',
          onSelect: () => { void navigator.clipboard?.writeText(entity.id); },
        },
        { type: 'separator' },
        { type: 'item', label: 'Delete', sfSymbol: 'trash', shortcut: 'Del', danger: true, onSelect: onDelete },
      ]}
    />
  );
}
