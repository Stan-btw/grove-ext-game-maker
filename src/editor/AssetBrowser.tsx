/**
 * AssetBrowser — list, upload, delete, and drag assets in the
 * current project. Thumbs are `draggable`; a drop onto the
 * viewport creates a new entity with a Sprite component bound
 * to the asset. Used by the inspector's texture picker to
 * populate the list of available images.
 */
import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Plus, Trash2, Volume2, Music } from 'lucide-react';
import { Button } from '@grove/ui';
import { ContextMenu } from '@grove/ui';
import {
  addAsset, readFileAsDataUrl, removeAsset, probeImageDimensions,
  type Asset,
} from './projectStore';

interface AssetBrowserProps {
  projectName: string | null;
  assets: Asset[];
  onAssetsChanged: (next: Asset[]) => void;
  /** Optional: when set, clicking an asset picks it (closes picker). */
  onPick?: (asset: Asset) => void;
  /** Hide the upload/delete chrome when this is used inside a picker. */
  compact?: boolean;
  /** Drop on the asset itself or its right-click menu calls this. */
  onAddEntityFromAsset?: (asset: Asset) => void;
}

export function AssetBrowser({
  projectName, assets, onAssetsChanged, onPick, compact, onAddEntityFromAsset,
}: AssetBrowserProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: FileList | null) => {
    if (!projectName || !files) return;
    const added: Asset[] = [];
    for (const file of Array.from(files)) {
      const dataUrl = await readFileAsDataUrl(file);
      const id = `asset:${crypto.randomUUID()}`;
      const kind: Asset['kind'] = file.type.startsWith('audio/') ? 'audio' : 'image';
      const asset: Asset = { id, name: file.name, kind, dataUrl };
      if (kind === 'image') {
        try {
          const { width, height } = await probeImageDimensions(dataUrl);
          asset.width = width;
          asset.height = height;
        } catch { /* ignore */ }
      }
      addAsset(projectName, asset);
      added.push(asset);
    }
    if (added.length) onAssetsChanged([...assets, ...added]);
  };

  const onUploadClick = () => fileInputRef.current?.click();

  const onDelete = (id: string) => {
    if (!projectName) return;
    if (!confirm('Delete this asset?')) return;
    removeAsset(projectName, id);
    onAssetsChanged(assets.filter((a) => a.id !== id));
  };

  return (
    <div className="h-full flex flex-col bg-slate-950">
      {!compact && (
        <div className="flex-none flex items-center justify-between px-3 py-2 border-b border-slate-800">
          <h3 className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">
            Assets ({assets.length})
          </h3>
          <Button
            size="sm"
            variant="ghost"
            disabled={!projectName}
            onClick={onUploadClick}
            className="h-6 text-xs text-slate-300"
          >
            <Plus size={12} className="mr-1" />
            Import
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,audio/*"
            multiple
            className="hidden"
            onChange={(e) => {
              void addFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2">
        {assets.length === 0 ? (
          <div className="text-xs text-slate-500 italic px-2 py-1">
            No assets yet. Click <span className="text-slate-300">Import</span> to add images or audio.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {assets.map((a) => (
              <AssetThumb
                key={a.id}
                asset={a}
                onPick={onPick}
                onDelete={onDelete}
                compact={compact}
                draggable={Boolean(onAddEntityFromAsset) && !compact}
                onAddEntity={onAddEntityFromAsset ? () => onAddEntityFromAsset(a) : undefined}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AssetThumb({
  asset, onPick, onDelete, compact, draggable, onAddEntity,
}: {
  asset: Asset;
  onPick?: (asset: Asset) => void;
  onDelete: (id: string) => void;
  compact?: boolean;
  draggable?: boolean;
  onAddEntity?: () => void;
}) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  return (
    <div
      className={[
        'group relative rounded-md border border-slate-800 bg-slate-900 overflow-hidden',
        onPick ? 'cursor-pointer hover:border-purple-500' : '',
        draggable ? 'cursor-grab active:cursor-grabbing' : '',
      ].join(' ')}
      draggable={draggable}
      onDragStart={(e) => {
        if (!draggable) return;
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('application/x-grove-asset', asset.id);
      }}
      onClick={() => onPick?.(asset)}
      onContextMenu={(e) => {
        if (compact) return;
        e.preventDefault();
        e.stopPropagation();
        setMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <div className="aspect-square bg-slate-950 flex items-center justify-center overflow-hidden">
        {asset.kind === 'image' ? (
          <img
            src={asset.dataUrl}
            alt={asset.name}
            className="w-full h-full object-contain pointer-events-none"
            style={{ imageRendering: 'pixelated' }}
          />
        ) : (
          <Music size={20} className="text-slate-600 pointer-events-none" />
        )}
      </div>
      <div className="px-1.5 py-1 flex items-center justify-between text-[10px] text-slate-300">
        <span className="truncate" title={asset.name}>{asset.name}</span>
        <span className="text-slate-500 shrink-0 ml-1">
          {asset.width ? `${asset.width}×${asset.height}` : asset.kind === 'audio' ? <Volume2 size={9} /> : null}
        </span>
      </div>
      {!compact && (
        <Button
          size="icon"
          variant="ghost"
          className="absolute top-1 right-1 h-5 w-5 text-slate-400 hover:text-red-400 opacity-0 group-hover:opacity-100"
          onClick={(e) => { e.stopPropagation(); onDelete(asset.id); }}
          title="Delete asset"
        >
          <Trash2 size={11} />
        </Button>
      )}
      {asset.kind === 'image' && (
        <ImageIcon
          size={9}
          className="absolute top-1 left-1 text-slate-600 pointer-events-none"
        />
      )}
      {menu && !compact && (
        <AssetMenu
          x={menu.x}
          y={menu.y}
          onAddEntity={() => { onAddEntity?.(); setMenu(null); }}
          onDelete={() => { onDelete(asset.id); setMenu(null); }}
          onCopyId={() => { void navigator.clipboard?.writeText(asset.id); setMenu(null); }}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

function AssetMenu({
  x, y, onAddEntity, onDelete, onCopyId, onClose,
}: {
  x: number; y: number;
  onAddEntity: () => void;
  onDelete: () => void;
  onCopyId: () => void;
  onClose: () => void;
}) {
  return (
    <ContextMenu
      x={x}
      y={y}
      onClose={onClose}
      entries={[
        { type: 'item', label: 'Add as entity in scene', sfSymbol: 'plus', onSelect: onAddEntity },
        { type: 'item', label: 'Copy asset id', sfSymbol: 'doc.on.doc', onSelect: onCopyId },
        { type: 'separator' },
        { type: 'item', label: 'Delete asset', sfSymbol: 'trash', danger: true, onSelect: onDelete },
      ]}
    />
  );
}
